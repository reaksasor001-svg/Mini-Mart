const express = require("express");
const authenticateToken = require("../middleware/authMiddleware");
const requireOwner = require("../middleware/roleMiddleware").requireOwner;
const { getSalesReport } = require("../controllers/reportController");

const router = express.Router();

router.use(authenticateToken, requireOwner);
router.get("/", getSalesReport);

module.exports = router;