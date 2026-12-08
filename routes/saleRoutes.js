const express = require("express");
const authenticateToken = require("../middleware/authMiddleware");
const { canUsePos, canViewSales } = require("../middleware/roleMiddleware");
const {
  listSaleProducts,
  createSale,
  listSales,
  getSaleDetails,
} = require("../controllers/saleController");

const router = express.Router();

router.get("/", authenticateToken, canViewSales, listSales);
router.get("/products", authenticateToken, canUsePos, listSaleProducts);
router.get("/:id", authenticateToken, canViewSales, getSaleDetails);
router.post("/", authenticateToken, canUsePos, createSale);

module.exports = router;