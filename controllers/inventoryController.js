const mongoose = require("mongoose");
const Inventory = require("../models/Inventory");
const Product = require("../models/Product");

const DAY_IN_MS = 24 * 60 * 60 * 1000;

function parseQuantity(value, minimum) {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const quantity = Number(value);
  return Number.isSafeInteger(quantity) && quantity >= minimum ? quantity : null;
}

function validProductId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function movementNote(value) {
  return typeof value === "string" ? value.trim() : "";
}

async function listInventory(_req, res, next) {
  try {
    const now = new Date();
    const expiryCutoff = new Date(now.getTime() + 30 * DAY_IN_MS);
    const products = await Product.find()
      .populate("categoryId", "name")
      .sort({ productName: 1 })
      .lean();
    const inventory = products.map((product) => {
      const threshold = Number.isInteger(product.lowStockThreshold) ? product.lowStockThreshold : 5;
      const expirationDate = product.expirationDate ? new Date(product.expirationDate) : null;
      const isLowStock = product.quantity < threshold;
      const isExpiring = expirationDate && !Number.isNaN(expirationDate.getTime()) && expirationDate <= expiryCutoff;
      return {
        ...product,
        categoryName: product.categoryId?.name || "",
        lowStockThreshold: threshold,
        isLowStock,
        isExpiring: Boolean(isExpiring),
      };
    });
    return res.json({
      products: inventory,
      alerts: {
        lowStock: inventory.filter((product) => product.isLowStock).length,
        expiring: inventory.filter((product) => product.isExpiring).length,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function recordStockIn(req, res, next) {
  try {
    if (!validProductId(req.body.productId)) {
      return res.status(400).json({ message: "A valid product is required." });
    }
    const quantityChange = parseQuantity(req.body.quantity, 1);
    if (quantityChange === null) {
      return res.status(400).json({ message: "Received quantity must be a positive whole number." });
    }
    const product = await Product.findById(req.body.productId);
    if (!product) return res.status(404).json({ message: "Product not found." });
    const quantityBefore = product.quantity;
    const quantityAfter = quantityBefore + quantityChange;
    if (!Number.isSafeInteger(quantityAfter)) {
      return res.status(400).json({ message: "The resulting stock quantity is too large." });
    }
    product.quantity = quantityAfter;
    await product.save();
    const movement = await Inventory.create({
      productId: product._id,
      movementType: "stock_in",
      quantityChange,
      quantityBefore,
      quantityAfter,
      performedBy: req.user._id,
      note: movementNote(req.body.note),
    });
    return res.status(201).json({ product, movement, message: "Stock received." });
  } catch (error) {
    return next(error);
  }
}

async function updateQuantity(req, res, next) {
  try {
    if (!validProductId(req.params.productId)) {
      return res.status(400).json({ message: "Invalid product ID." });
    }
    const quantityAfter = parseQuantity(req.body.quantity, 0);
    if (quantityAfter === null) {
      return res.status(400).json({ message: "Quantity must be a non-negative whole number." });
    }
    const product = await Product.findById(req.params.productId);
    if (!product) return res.status(404).json({ message: "Product not found." });
    const quantityBefore = product.quantity;
    const quantityChange = quantityAfter - quantityBefore;
    if (quantityChange === 0) {
      return res.status(400).json({ message: "The new quantity matches the current stock." });
    }
    product.quantity = quantityAfter;
    await product.save();
    const movement = await Inventory.create({
      productId: product._id,
      movementType: "adjustment",
      quantityChange,
      quantityBefore,
      quantityAfter,
      performedBy: req.user._id,
      note: movementNote(req.body.note),
    });
    return res.json({ product, movement, message: "Quantity updated." });
  } catch (error) {
    return next(error);
  }
}

module.exports = { listInventory, recordStockIn, updateQuantity };