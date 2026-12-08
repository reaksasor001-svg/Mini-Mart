const Expense = require("../models/Expense");
const Sale = require("../models/Sale");
const SaleItem = require("../models/SaleItem");

const DAY_IN_MS = 24 * 60 * 60 * 1000;

function dateKey(date) {
  return date.toISOString().slice(0, 10);
}

function monthKey(date) {
  return date.toISOString().slice(0, 7);
}

function makeDailyPipeline(start, end) {
  return [
    { $match: { saleDate: { $gte: start, $lt: end } } },
    { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$saleDate", timezone: "UTC" } }, revenue: { $sum: "$totalAmount" } } },
  ];
}

function makeSalesFacets(startOfThirtyDays, startOfTwelveMonths, endOfToday) {
  return [
    { $match: { orderStatus: { $ne: "cancelled" } } },
    {
      $facet: {
        allTime: [{ $group: { _id: null, total: { $sum: "$totalAmount" } } }],
        daily: makeDailyPipeline(startOfThirtyDays, endOfToday),
        monthly: [
          { $match: { saleDate: { $gte: startOfTwelveMonths, $lt: endOfToday } } },
          { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$saleDate", timezone: "UTC" } }, revenue: { $sum: "$totalAmount" } } },
        ],
      },
    },
  ];
}

function makeExpensesFacets(startOfThirtyDays, startOfTwelveMonths, endOfToday) {
  const monthlyMatch = { $match: { expenseDate: { $gte: startOfTwelveMonths, $lt: endOfToday } } };
  return [
    {
      $facet: {
        allTime: [{ $group: { _id: null, total: { $sum: "$amount" } } }],
        daily: [
          { $match: { expenseDate: { $gte: startOfThirtyDays, $lt: endOfToday } } },
          { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$expenseDate", timezone: "UTC" } }, total: { $sum: "$amount" } } },
        ],
        monthly: [
          monthlyMatch,
          { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$expenseDate", timezone: "UTC" } }, total: { $sum: "$amount" } } },
        ],
      },
    },
  ];
}

function makeCostFacets(startOfThirtyDays, startOfTwelveMonths, endOfToday, saleCollection) {
  return [
    { $lookup: { from: saleCollection, localField: "saleId", foreignField: "_id", as: "sale" } },
    { $unwind: "$sale" },
    { $match: { "sale.orderStatus": { $ne: "cancelled" } } },
    {
      $facet: {
        allTime: [{ $group: { _id: null, total: { $sum: { $multiply: ["$purchasePrice", "$quantity"] } } } }],
        daily: [
          { $match: { "sale.saleDate": { $gte: startOfThirtyDays, $lt: endOfToday } } },
          { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$sale.saleDate", timezone: "UTC" } }, total: { $sum: { $multiply: ["$purchasePrice", "$quantity"] } } } },
        ],
        monthly: [
          { $match: { "sale.saleDate": { $gte: startOfTwelveMonths, $lt: endOfToday } } },
          { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$sale.saleDate", timezone: "UTC" } }, total: { $sum: { $multiply: ["$purchasePrice", "$quantity"] } } } },
        ],
        bestSellers: [
          { $group: { _id: { productIdLabel: "$productIdLabel", productName: "$productName" }, quantitySold: { $sum: "$quantity" }, revenue: { $sum: "$lineTotal" } } },
          { $sort: { quantitySold: -1, "_id.productName": 1 } },
          { $limit: 5 },
        ],
      },
    },
  ];
}

async function getOwnerDashboard(_req, res, next) {
  try {
    const now = new Date();
    const endOfTodayUtc = new Date(now);
    endOfTodayUtc.setUTCHours(24, 0, 0, 0);
    const startOfThirtyDaysUtc = new Date(endOfTodayUtc.getTime() - 30 * DAY_IN_MS);
    const startOfCurrentMonthUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const startOfTwelveMonthsUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
    const startOfSixMonthsUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));

    const [salesResult, expensesResult, costsResult] = await Promise.all([
      Sale.aggregate(makeSalesFacets(startOfThirtyDaysUtc, startOfTwelveMonthsUtc, endOfTodayUtc)),
      Expense.aggregate(makeExpensesFacets(startOfThirtyDaysUtc, startOfTwelveMonthsUtc, endOfTodayUtc)),
      SaleItem.aggregate(makeCostFacets(startOfThirtyDaysUtc, startOfTwelveMonthsUtc, endOfTodayUtc, Sale.collection.name)),
    ]);

    const sales = salesResult[0] || { allTime: [], daily: [], monthly: [] };
    const expenses = expensesResult[0] || { allTime: [], daily: [], monthly: [] };
    const costs = costsResult[0] || { allTime: [], daily: [], monthly: [], bestSellers: [] };
    const totalRevenue = sales.allTime[0]?.total || 0;
    const totalExpenses = expenses.allTime[0]?.total || 0;
    const totalPurchaseCost = costs.allTime[0]?.total || 0;
    const revenueByDay = new Map(sales.daily.map((row) => [row._id, row.revenue]));
    const costByDay = new Map(costs.daily.map((row) => [row._id, row.total]));
    const expensesByDay = new Map(expenses.daily.map((row) => [row._id, row.total]));
    const revenueByMonth = new Map(sales.monthly.map((row) => [row._id, row.revenue]));
    const costByMonth = new Map(costs.monthly.map((row) => [row._id, row.total]));
    const expensesByMonth = new Map(expenses.monthly.map((row) => [row._id, row.total]));

    const dailySummary = Array.from({ length: 7 }, (_value, index) => {
      const date = new Date(endOfTodayUtc.getTime() - (7 - index) * DAY_IN_MS);
      const period = dateKey(date);
      const revenue = revenueByDay.get(period) || 0;
      const purchaseCost = costByDay.get(period) || 0;
      const periodExpenses = expensesByDay.get(period) || 0;
      return { period, revenue, purchaseCost, expenses: periodExpenses, estimatedProfit: revenue - purchaseCost - periodExpenses };
    });

    const dailySales = Array.from({ length: 30 }, (_value, index) => {
      const date = new Date(startOfThirtyDaysUtc.getTime() + index * DAY_IN_MS);
      const period = dateKey(date);
      return { date: period, revenue: revenueByDay.get(period) || 0 };
    });

    const monthlyTrend = Array.from({ length: 12 }, (_value, index) => {
      const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + index, 1));
      const period = monthKey(date);
      return {
        month: period,
        revenue: revenueByMonth.get(period) || 0,
        expenses: expensesByMonth.get(period) || 0,
      };
    });

    const monthlySummary = monthlyTrend.slice(-6).map((month) => {
      const purchaseCost = costByMonth.get(month.month) || 0;
      return {
        period: month.month,
        revenue: month.revenue,
        purchaseCost,
        expenses: month.expenses,
        estimatedProfit: month.revenue - purchaseCost - month.expenses,
      };
    });
    const todayKey = dateKey(new Date(endOfTodayUtc.getTime() - DAY_IN_MS));
    const currentMonthKey = monthKey(startOfCurrentMonthUtc);

    return res.json({
      summary: {
        todaySales: revenueByDay.get(todayKey) || 0,
        monthlySales: revenueByMonth.get(currentMonthKey) || 0,
        totalRevenue,
        totalExpenses,
        estimatedProfit: totalRevenue - totalPurchaseCost - totalExpenses,
      },
      monthlyTrend,
      dailySales,
      bestSellers: (costs.bestSellers || []).map((product) => ({
        productId: product._id.productIdLabel,
        productName: product._id.productName,
        quantitySold: product.quantitySold,
        revenue: product.revenue,
      })),
      dailySummary,
      monthlySummary,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { getOwnerDashboard };
