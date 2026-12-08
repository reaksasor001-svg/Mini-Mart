const fs = require("fs");
const mongoose = require("mongoose");
const path = require("path");
const Product = require("../models/Product");

const PRODUCT_IMAGE_DIRECTORY = path.join(__dirname, "..", "uploads", "products");
const PRODUCT_IMAGE_URL_PREFIX = "/uploads/products/";

function isValidId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function uploadedImagePath(imageUrl) {
  if (typeof imageUrl !== "string" || !imageUrl.startsWith(PRODUCT_IMAGE_URL_PREFIX)) return null;
  const filename = imageUrl.slice(PRODUCT_IMAGE_URL_PREFIX.length);
  const isMulterImage = /^[a-f0-9]{32}\.(?:jpg|jpeg|png|webp)$/.test(filename);
  const isImportedWebp = /^[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/.test(filename);
  if (!isMulterImage && !isImportedWebp) return null;
  return path.join(PRODUCT_IMAGE_DIRECTORY, filename);
}

async function removeImageFile(filePath) {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

function productInput(body, image) {
  const input = {
    productName: body.productName,
    categoryId: body.categoryId,
    purchasePrice: body.purchasePrice,
    sellingPrice: body.sellingPrice,
    quantity: body.quantity,
    expirationDate: body.expirationDate || null,
  };
  if (image) input.image = `/uploads/products/${image.filename}`;
  return input;
}

async function listProducts(req, res, next) {
  try {
    const filter = {};
    if (req.query.categoryId) {
      if (!isValidId(req.query.categoryId)) return res.status(400).json({ message: "Invalid category ID." });
      filter.categoryId = req.query.categoryId;
    }
    if (typeof req.query.search === "string" && req.query.search.trim()) {
      const escaped = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { productName: { $regex: escaped, $options: "i" } },
        { productId: { $regex: escaped, $options: "i" } },
      ];
    }
    const products = await Product.find(filter).populate("categoryId", "name").sort({ createdAt: -1 });
    return res.json({ products });
  } catch (error) {
    return next(error);
  }
}

async function getProduct(req, res, next) {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: "Invalid product ID." });
    const product = await Product.findById(req.params.id).populate("categoryId", "name");
    if (!product) return res.status(404).json({ message: "Product not found." });
    return res.json({ product });
  } catch (error) {
    return next(error);
  }
}

async function createProduct(req, res, next) {
  let saved = false;
  try {
    const product = await Product.create(productInput(req.body, req.file));
    saved = true;
    await product.populate("categoryId", "name");
    return res.status(201).json({ product });
  } catch (error) {
    if (req.file && !saved) {
      try {
        await removeImageFile(req.file.path);
      } catch (cleanupError) {
        return next(cleanupError);
      }
    }
    return next(error);
  }
}

async function updateProduct(req, res, next) {
  let saved = false;
  try {
    if (!isValidId(req.params.id)) {
      await removeImageFile(req.file && req.file.path);
      return res.status(400).json({ message: "Invalid product ID." });
    }
    const product = await Product.findById(req.params.id);
    if (!product) {
      await removeImageFile(req.file && req.file.path);
      return res.status(404).json({ message: "Product not found." });
    }
    const previousImage = product.image;
    Object.assign(product, productInput(req.body, req.file));
    await product.save();
    saved = true;
    let warning;
    const previousImagePath = req.file ? uploadedImagePath(previousImage) : null;
    if (previousImagePath) {
      try {
        await removeImageFile(previousImagePath);
      } catch (cleanupError) {
        warning = "Product saved, but the previous uploaded image could not be removed.";
      }
    }
    await product.populate("categoryId", "name");
    return res.json({ product, ...(warning ? { warning } : {}) });
  } catch (error) {
    if (req.file && !saved) {
      try {
        await removeImageFile(req.file.path);
      } catch (cleanupError) {
        return next(cleanupError);
      }
    }
    return next(error);
  }
}

async function deleteProduct(req, res, next) {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: "Invalid product ID." });
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found." });
    return res.json({ message: "Product deleted." });
  } catch (error) {
    return next(error);
  }
}

module.exports = { listProducts, getProduct, createProduct, updateProduct, deleteProduct };