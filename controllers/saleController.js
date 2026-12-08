const mongoose = require("mongoose");
const Inventory = require("../models/Inventory");
const Product = require("../models/Product");
const Sale = require("../models/Sale");
const SaleItem = require("../models/SaleItem");
const User = require("../public/User");

function toCents(value) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value).trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  const cents = Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
  return Number.isSafeInteger(cents) ? cents : null;
}

function errorWithStatus(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseDateQuery(value, isEndDate = false) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  if (isEndDate) date.setUTCDate(date.getUTCDate() + 1);
  return date;
}

async function listSales(req, res, next) {
  try {
    const page = req.query.page === undefined ? 1 : Number(req.query.page);
    const requestedLimit = req.query.limit === undefined ? 10 : Number(req.query.limit);
    if (!Number.isInteger(page) || page < 1) return res.status(400).json({ message: "Page must be a positive integer." });
    if (![10, 25, 50].includes(requestedLimit)) {
      return res.status(400).json({ message: "Page size must be 10, 25, or 50." });
    }

    const filter = {};
    if (req.query.paymentMethod) {
      if (!["cash", "qr"].includes(req.query.paymentMethod)) {
        return res.status(400).json({ message: "Payment method must be cash or qr." });
      }
      filter.paymentMethod = req.query.paymentMethod;
    }

    let startDate;
    let endDate;
    if (req.query.startDate !== undefined) {
      startDate = parseDateQuery(req.query.startDate);
      if (!startDate) return res.status(400).json({ message: "Start date is invalid." });
    }
    if (req.query.endDate !== undefined) {
      endDate = parseDateQuery(req.query.endDate, true);
      if (!endDate) return res.status(400).json({ message: "End date is invalid." });
    }
    if (startDate && endDate && startDate >= endDate) {
      return res.status(400).json({ message: "Start date must be on or before end date." });
    }
    if (startDate || endDate) {
      filter.saleDate = {};
      if (startDate) filter.saleDate.$gte = startDate;
      if (endDate) filter.saleDate.$lt = endDate;
    }

    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    if (search.length > 100) return res.status(400).json({ message: "Search text must be 100 characters or fewer." });
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      const matchingUsers = await User.find({ fullName: regex }).select("_id").lean();
      const matchingUserIds = matchingUsers.map((user) => user._id);
      filter.$or = [
        { saleId: regex },
        { cashierId: { $in: matchingUserIds } },
        { customerId: { $in: matchingUserIds } },
      ];
    }

    const total = await Sale.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(total / requestedLimit));
    const currentPage = Math.min(page, totalPages);
    const sales = await Sale.find(filter)
      .sort({ saleDate: -1, createdAt: -1 })
      .skip((currentPage - 1) * requestedLimit)
      .limit(requestedLimit)
      .populate("cashierId", "fullName")
      .populate("customerId", "fullName")
      .lean();

    return res.json({
      sales: sales.map((sale) => ({
        _id: sale._id,
        saleId: sale.saleId,
        date: sale.saleDate || sale.createdAt,
        cashier: sale.cashierId?.fullName || "",
        customer: sale.customerId?.fullName || "",
        paymentMethod: sale.paymentMethod,
        status: sale.orderStatus,
        totalAmount: sale.totalAmount,
      })),
      pagination: { page: currentPage, limit: requestedLimit, total, totalPages },
    });
  } catch (error) {
    return next(error);
  }
}

async function getSaleDetails(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid transaction ID." });
    }
    const sale = await Sale.findById(req.params.id)
      .populate("cashierId", "fullName")
      .populate("customerId", "fullName")
      .lean();
    if (!sale) return res.status(404).json({ message: "Transaction not found." });
    const items = await SaleItem.find({ saleId: sale._id })
      .select("productIdLabel productName quantity unitPrice lineTotal")
      .sort({ createdAt: 1 })
      .lean();
    return res.json({
      sale: {
        _id: sale._id,
        saleId: sale.saleId,
        date: sale.saleDate || sale.createdAt,
        cashier: sale.cashierId?.fullName || "",
        customer: sale.customerId?.fullName || "",
        paymentMethod: sale.paymentMethod,
        status: sale.orderStatus,
        totalAmount: sale.totalAmount,
        amountReceived: sale.amountReceived,
        changeDue: sale.changeDue,
      },
      items,
    });
  } catch (error) {
    return next(error);
  }
}

async function listSaleProducts(_req, res, next) {
  try {
    const products = await Product.find({ quantity: { $gt: 0 } })
      .select("productId productName categoryId sellingPrice quantity image")
      .populate("categoryId", "name")
      .sort({ productName: 1 })
      .lean();
    return res.json({
      products: products.map((product) => ({
        _id: product._id,
        productId: product.productId,
        productName: product.productName,
        categoryName: product.categoryId?.name || "",
        sellingPrice: product.sellingPrice,
        quantity: product.quantity,
        image: product.image,
      })),
    });
  } catch (error) {
    return next(error);
  }
}

async function createSale(req, res, next) {
  let sale;
  const decrementedProducts = [];
  try {
    const { items, paymentMethod } = req.body;
    if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
      return res.status(400).json({ message: "Add between 1 and 100 cart items." });
    }
    if (!["cash", "qr"].includes(paymentMethod)) {
      return res.status(400).json({ message: "Choose cash or QR payment." });
    }

    const quantitiesByProduct = new Map();
    for (const item of items) {
      if (!item || !mongoose.Types.ObjectId.isValid(item.productId)) {
        return res.status(400).json({ message: "The cart contains an invalid product." });
      }
      const quantity = Number(item.quantity);
      if (!Number.isSafeInteger(quantity) || quantity <= 0) {
        return res.status(400).json({ message: "Product quantities must be positive whole numbers." });
      }
      const productId = String(item.productId);
      quantitiesByProduct.set(productId, (quantitiesByProduct.get(productId) || 0) + quantity);
    }

    const productIds = [...quantitiesByProduct.keys()];
    const products = await Product.find({ _id: { $in: productIds } });
    const productsById = new Map(products.map((product) => [String(product._id), product]));
    const lines = [];
    let totalCents = 0;

    for (const [productId, quantity] of quantitiesByProduct) {
      const product = productsById.get(productId);
      if (!product) return res.status(404).json({ message: "A product in the cart no longer exists." });
      if (product.quantity < quantity) {
        return res.status(409).json({ message: `Not enough stock for ${product.productName}. Available: ${product.quantity}.` });
      }
      const unitPriceCents = Math.round(Number(product.sellingPrice) * 100);
      if (!Number.isSafeInteger(unitPriceCents) || unitPriceCents < 0) {
        return res.status(400).json({ message: `Invalid selling price for ${product.productName}.` });
      }
      const lineTotalCents = unitPriceCents * quantity;
      if (!Number.isSafeInteger(lineTotalCents) || !Number.isSafeInteger(totalCents + lineTotalCents)) {
        return res.status(400).json({ message: "The sale total is too large." });
      }
      totalCents += lineTotalCents;
      lines.push({
        product,
        productId,
        quantity,
        unitPrice: unitPriceCents / 100,
        purchasePrice: Math.round(Number(product.purchasePrice) * 100) / 100,
        lineTotal: lineTotalCents / 100,
      });
    }

    let amountReceived = null;
    let changeDue = null;
    if (paymentMethod === "cash") {
      const receivedCents = toCents(req.body.amountReceived);
      if (receivedCents === null || receivedCents < totalCents) {
        return res.status(400).json({ message: "Cash received must be a valid amount at least equal to the total." });
      }
      amountReceived = receivedCents / 100;
      changeDue = (receivedCents - totalCents) / 100;
    }

    for (const line of lines) {
      const updatedProduct = await Product.findOneAndUpdate(
        { _id: line.product._id, quantity: { $gte: line.quantity } },
        { $inc: { quantity: -line.quantity } },
        { new: true, runValidators: true }
      );
      if (!updatedProduct) {
        throw errorWithStatus(409, `Stock changed for ${line.product.productName}. Refresh the cart and try again.`);
      }
      decrementedProducts.push({
        productId: line.product._id,
        quantity: line.quantity,
        quantityAfter: updatedProduct.quantity,
      });
      line.quantityBefore = updatedProduct.quantity + line.quantity;
    }

    sale = new Sale({
      cashierId: req.user._id,
      totalAmount: totalCents / 100,
      amountReceived,
      changeDue,
      paymentMethod,
      orderStatus: "completed",
    });
    await sale.save();

    const saleItems = lines.map((line) => ({
      saleId: sale._id,
      productId: line.product._id,
      productIdLabel: line.product.productId,
      productName: line.product.productName,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      purchasePrice: line.purchasePrice,
      lineTotal: line.lineTotal,
    }));
    await SaleItem.insertMany(saleItems);

    const inventoryMovements = lines.map((line) => ({
      productId: line.product._id,
      movementType: "sale",
      quantityChange: -line.quantity,
      quantityBefore: line.quantityBefore,
      quantityAfter: line.quantityBefore - line.quantity,
      performedBy: req.user._id,
      referenceSaleId: sale._id,
      note: `Sale ${sale.saleId}`,
    }));
    await Inventory.insertMany(inventoryMovements);

    return res.status(201).json({
      sale: {
        _id: sale._id,
        saleId: sale.saleId,
        saleDate: sale.saleDate,
        totalAmount: sale.totalAmount,
        paymentMethod: sale.paymentMethod,
        amountReceived: sale.amountReceived,
        changeDue: sale.changeDue,
      },
      items: saleItems,
    });
  } catch (error) {
    const rollbackErrors = [];
    if (sale?._id) {
      try {
        await SaleItem.deleteMany({ saleId: sale._id });
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError);
      }
      try {
        await Inventory.deleteMany({ referenceSaleId: sale._id });
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError);
      }
      try {
        await Sale.deleteOne({ _id: sale._id });
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError);
      }
    }
    for (const movement of decrementedProducts) {
      try {
        await Product.updateOne({ _id: movement.productId }, { $inc: { quantity: movement.quantity } });
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError);
      }
    }
    if (rollbackErrors.length) {
      console.error("Sale rollback was incomplete:", rollbackErrors.map((rollbackError) => rollbackError.message));
      return res.status(500).json({ message: "The sale could not be completed and stock rollback needs review." });
    }
    if (error.statusCode) return res.status(error.statusCode).json({ message: error.message });
    return next(error);
  }
}

module.exports = { listSaleProducts, createSale, listSales, getSaleDetails };