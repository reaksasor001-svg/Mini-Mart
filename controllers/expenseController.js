const mongoose = require("mongoose");
const Expense = require("../models/Expense");

function parseDate(value, includeEndDate = false) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  if (includeEndDate) date.setUTCDate(date.getUTCDate() + 1);
  return date;
}

function validateExpense(body) {
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const expenseName = typeof input.expenseName === "string" ? input.expenseName.trim() : "";
  const category = typeof input.category === "string" ? input.category.trim() : "";
  const amountText = typeof input.amount === "number" ? String(input.amount) : input.amount;
  const amount = typeof amountText === "string" && /^\d+(?:\.\d{1,2})?$/.test(amountText)
    ? Number(amountText)
    : Number.NaN;
  const expenseDate = parseDate(input.expenseDate);

  if (!expenseName || expenseName.length > 160) {
    return { error: "Expense name is required and must be 160 characters or fewer." };
  }
  if (!category || category.length > 80) {
    return { error: "Category is required and must be 80 characters or fewer." };
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: "Amount must be greater than zero and have no more than two decimal places." };
  }
  if (!expenseDate) return { error: "A valid expense date is required." };
  return { values: { expenseName, category, amount, expenseDate } };
}

async function listExpenses(req, res, next) {
  try {
    const filter = {};
    let startDate;
    let endDate;
    if (req.query.startDate !== undefined) {
      startDate = parseDate(req.query.startDate);
      if (!startDate) return res.status(400).json({ message: "Start date is invalid." });
    }
    if (req.query.endDate !== undefined) {
      endDate = parseDate(req.query.endDate, true);
      if (!endDate) return res.status(400).json({ message: "End date is invalid." });
    }
    if (startDate && endDate && startDate >= endDate) {
      return res.status(400).json({ message: "Start date must be on or before end date." });
    }
    if (startDate || endDate) {
      filter.expenseDate = {};
      if (startDate) filter.expenseDate.$gte = startDate;
      if (endDate) filter.expenseDate.$lt = endDate;
    }

    const expenses = await Expense.find(filter)
      .select("expenseId expenseName category amount expenseDate")
      .sort({ expenseDate: -1, createdAt: -1 })
      .lean();
    const total = expenses.reduce((sum, expense) => sum + expense.amount, 0);
    return res.json({ expenses, total });
  } catch (error) {
    return next(error);
  }
}

async function createExpense(req, res, next) {
  try {
    const { values, error } = validateExpense(req.body);
    if (error) return res.status(400).json({ message: error });
    const expense = await Expense.create({ ...values, recordedBy: req.user._id });
    return res.status(201).json({ expense });
  } catch (error) {
    return next(error);
  }
}

async function updateExpense(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid expense ID." });
    }
    const { values, error } = validateExpense(req.body);
    if (error) return res.status(400).json({ message: error });
    const expense = await Expense.findByIdAndUpdate(req.params.id, values, {
      new: true,
      runValidators: true,
    });
    if (!expense) return res.status(404).json({ message: "Expense not found." });
    return res.json({ expense });
  } catch (error) {
    return next(error);
  }
}

async function deleteExpense(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid expense ID." });
    }
    const expense = await Expense.findByIdAndDelete(req.params.id);
    if (!expense) return res.status(404).json({ message: "Expense not found." });
    return res.json({ message: "Expense deleted." });
  } catch (error) {
    return next(error);
  }
}

module.exports = { listExpenses, createExpense, updateExpense, deleteExpense };