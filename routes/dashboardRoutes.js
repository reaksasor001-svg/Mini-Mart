const express = require("express");
const authenticateToken = require("../middleware/authMiddleware");
const requireAdmin = require("../middleware/roleMiddleware");
const requireOwner = require("../middleware/roleMiddleware").requireOwner;
const { getAdminDashboard } = require("../controllers/dashboardController");
const { getOwnerDashboard } = require("../controllers/ownerDashboardController");

const router = express.Router();

router.get("/admin", authenticateToken, requireAdmin, getAdminDashboard);
router.get("/owner", authenticateToken, requireOwner, getOwnerDashboard);

module.exports = router;