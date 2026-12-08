const express = require("express");
const authenticateToken = require("../middleware/authMiddleware");
const requireAdmin = require("../middleware/roleMiddleware");
const {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} = require("../controllers/categoryController");

const router = express.Router();

router.use(authenticateToken, requireAdmin);
router.get("/", listCategories);
router.post("/", createCategory);
router.put("/:id", updateCategory);
router.delete("/:id", deleteCategory);

module.exports = router;