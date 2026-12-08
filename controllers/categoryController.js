const mongoose = require("mongoose");
const Category = require("../models/Category");
const Product = require("../models/Product");

async function listCategories(_req, res, next) {
  try {
    const categories = await Category.find().sort({ name: 1 });
    return res.json({ categories });
  } catch (error) {
    return next(error);
  }
}

async function createCategory(req, res, next) {
  try {
    const category = await Category.create({
      name: req.body.name,
      description: req.body.description || "",
    });
    return res.status(201).json({ category });
  } catch (error) {
    return next(error);
  }
}

async function updateCategory(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: "Invalid category ID." });
    const category = await Category.findByIdAndUpdate(
      req.params.id,
      { name: req.body.name, description: req.body.description || "" },
      { new: true, runValidators: true }
    );
    if (!category) return res.status(404).json({ message: "Category not found." });
    return res.json({ category });
  } catch (error) {
    return next(error);
  }
}

async function deleteCategory(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: "Invalid category ID." });
    const category = await Category.findById(req.params.id);
    if (!category) return res.status(404).json({ message: "Category not found." });
    const hasProducts = await Product.exists({ categoryId: category._id });
    if (hasProducts) {
      return res.status(409).json({ message: "This category is assigned to products and cannot be deleted." });
    }
    await category.deleteOne();
    return res.json({ message: "Category deleted." });
  } catch (error) {
    return next(error);
  }
}

module.exports = { listCategories, createCategory, updateCategory, deleteCategory };