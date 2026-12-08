const express = require("express");
const authenticateToken = require("../middleware/authMiddleware");
const requireOwner = require("../middleware/roleMiddleware").requireOwner;
const {
  listExpenses,
  createExpense,
  updateExpense,
  deleteExpense,
} = require("../controllers/expenseController");

const router = express.Router();

router.use(authenticateToken, requireOwner);
router.get("/", listExpenses);
router.post("/", createExpense);
router.put("/:id", updateExpense);
router.delete("/:id", deleteExpense);

module.exports = router;