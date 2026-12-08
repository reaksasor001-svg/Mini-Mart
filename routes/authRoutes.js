const express = require("express");
const { login, currentUser } = require("../controllers/authController");
const authenticateToken = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/login", login);
router.get("/me", authenticateToken, currentUser);

module.exports = router;