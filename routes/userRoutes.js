const express = require("express");
const authenticateToken = require("../middleware/authMiddleware");
const requireAdmin = require("../middleware/roleMiddleware");
const uploadAvatar = require("../middleware/avatarUploadMiddleware");
const {
  listEmployees,
  createEmployee,
  updateEmployee,
  setEmployeeStatus,
  resetEmployeePassword,
  deleteEmployee,
  getMyProfile,
  updateMyProfile,
  changeMyPassword,
} = require("../controllers/userController");

const router = express.Router();

router.get("/me", authenticateToken, getMyProfile);
router.put("/me", authenticateToken, uploadAvatar, updateMyProfile);
router.put("/me/password", authenticateToken, changeMyPassword);

router.use(authenticateToken, requireAdmin);
router.get("/", listEmployees);
router.post("/", createEmployee);
router.patch("/:id/status", setEmployeeStatus);
router.patch("/:id/password", resetEmployeePassword);
router.put("/:id", updateEmployee);
router.delete("/:id", deleteEmployee);

module.exports = router;