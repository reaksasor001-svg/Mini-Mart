const express = require("express");
const authenticateToken = require("../middleware/authMiddleware");
const requireAdmin = require("../middleware/roleMiddleware");
const uploadProductImage = require("../middleware/uploadMiddleware");
const {
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
} = require("../controllers/productController");

const router = express.Router();

router.use(authenticateToken, requireAdmin);
router.get("/", listProducts);
router.get("/:id", getProduct);
router.post("/", uploadProductImage, createProduct);
router.put("/:id", uploadProductImage, updateProduct);
router.delete("/:id", deleteProduct);

module.exports = router;