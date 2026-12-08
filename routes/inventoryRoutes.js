const express = require("express");
const authenticateToken = require("../middleware/authMiddleware");
const { canManageInventory, canViewInventory } = require("../middleware/roleMiddleware");
const {
  listInventory,
  recordStockIn,
  updateQuantity,
} = require("../controllers/inventoryController");

const router = express.Router();

router.get("/", authenticateToken, canViewInventory, listInventory);
router.post("/stock-in", authenticateToken, canManageInventory, recordStockIn);
router.patch("/:productId/quantity", authenticateToken, canManageInventory, updateQuantity);

module.exports = router;