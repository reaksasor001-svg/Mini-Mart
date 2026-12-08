const Expense = require("../models/Expense");
const Sale = require("../models/Sale");
const SaleItem = require("../models/SaleItem");

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const PERIODS = ["daily", "weekly", "monthly"];

function dateKey(date) {
  return date.toISOString().slice(0, 10);
}

function startOfUtcDay(date) {
  const start = new Date(date);
  start.setUTCHours(0, 0, 0, 0);
  return start;
}

function startOfUtcWeek(date) {
  const start = startOfUtcDay(date);
  const daysSinceMonday = (start.getUTCDay() + 6) % 7;
  start.setUTCDate(start.getUTCDate() - daysSinceMonday);
  return start;
}

function getReportRange(period, now) {
  if (period === "daily") {
    const end = startOfUtcDay(now);
    end.setUTCDate(end.getUTCDate() + 1);
    const start = new Date(end.getTime() - 30 * DAY_IN_MS);
    return {
      start,
      end,
      buckets: Array.from({ length: 30 }, (_value, index) => {
        const bucketStart = new Date(start.getTime() + index * DAY_IN_MS);
        return { key: dateKey(bucketStart), start: bucketStart };
      }),
    };
  }
  if (period === "weekly") {
    const currentWeek = startOfUtcWeek(now);
    const start = new Date(currentWeek.getTime() - 11 * 7 * DAY_IN_MS);
    const end = new Date(currentWeek.getTime() + 7 * DAY_IN_MS);
    return {
      start,
      end,
      buckets: Array.from({ length: 12 }, (_value, index) => {
        const bucketStart = new Date(start.getTime() + index * 7 * DAY_IN_MS);
        return { key: dateKey(bucketStart), start: bucketStart };
      }),
    };
  }

  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return {
    start,
    end,
    buckets: Array.from({ length: 12 }, (_value, index) => {
      const bucketStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + index, 1));
      return { key: bucketStart.toISOString().slice(0, 7), start: bucketStart };
    }),
  };
}

function periodKeyForDay(day, period) {
  if (period === "daily") return day;
  if (period === "monthly") return day.slice(0, 7);
  return dateKey(startOfUtcWeek(new Date(`${day}T00:00:00.000Z`)));
}

function sumByPeriod(rows, period) {
  const totals = new Map();
  for (const row of rows) {
    const key = periodKeyForDay(row._id, period);
    totals.set(key, (totals.get(key) || 0) + row.total);
  }
  return totals;
}

function dailyGroup(dateField, totalExpression) {
  return {
    $group: {
      _id: { $dateToString: { format: "%Y-%m-%d", date: `$${dateField}`, timezone: "UTC" } },
      total: { $sum: totalExpression },
    },
  };
}

async function getSalesReport(req, res, next) {
  try {
    const period = req.query.period === undefined ? "daily" : req.query.period;
    if (!PERIODS.includes(period)) {
      return res.status(400).json({ message: "Period must be daily, weekly, or monthly." });
    }

    const range = getReportRange(period, new Date());
    const saleFilter = {
      orderStatus: { $ne: "cancelled" },
      saleDate: { $gte: range.start, $lt: range.end },
    };
    const saleCollection = Sale.collection.name;
    const [salesByDay, expensesByDay, costResult] = await Promise.all([
      Sale.aggregate([
        { $match: saleFilter },
        dailyGroup("saleDate", "$totalAmount"),
      ]),
      Expense.aggregate([
        { $match: { expenseDate: { $gte: range.start, $lt: range.end } } },
        dailyGroup("expenseDate", "$amount"),
      ]),
      SaleItem.aggregate([
        { $lookup: { from: saleCollection, localField: "saleId", foreignField: "_id", as: "sale" } },
        { $unwind: "$sale" },
        {
          $match: {
            "sale.orderStatus": { $ne: "cancelled" },
            "sale.saleDate": { $gte: range.start, $lt: range.end },
          },
        },
        {
          $facet: {
            daily: [dailyGroup("sale.saleDate", { $multiply: ["$purchasePrice", "$quantity"] })],
            bestSellers: [
              {
                $group: {
                  _id: { productId: "$productIdLabel", productName: "$productName" },
                  quantitySold: { $sum: "$quantity" },
                  revenue: { $sum: "$lineTotal" },
                },
              },
              { $sort: { quantitySold: -1, revenue: -1, "_id.productName": 1 } },
              { $limit: 10 },
            ],
          },
        },
      ]),
    ]);

    const revenueByPeriod = sumByPeriod(salesByDay, period);
    const expenseByPeriod = sumByPeriod(expensesByDay, period);
    const costData = costResult[0] || { daily: [], bestSellers: [] };
    const costByPeriod = sumByPeriod(costData.daily, period);
    const trend = range.buckets.map((bucket) => {
      const revenue = revenueByPeriod.get(bucket.key) || 0;
      const purchaseCost = costByPeriod.get(bucket.key) || 0;
      const expenses = expenseByPeriod.get(bucket.key) || 0;
      return {
        period: bucket.key,
        revenue,
        purchaseCost,
        expenses,
        estimatedProfit: revenue - purchaseCost - expenses,
      };
    });
    const totals = trend.reduce((summary, row) => ({
      totalRevenue: summary.totalRevenue + row.revenue,
      totalPurchaseCost: summary.totalPurchaseCost + row.purchaseCost,
      totalExpenses: summary.totalExpenses + row.expenses,
    }), {
      totalRevenue: 0,
      totalPurchaseCost: 0,
      totalExpenses: 0,
    });

    return res.json({
      period,
      range: {
        startDate: dateKey(range.start),
        endDate: dateKey(new Date(range.end.getTime() - DAY_IN_MS)),
      },
      summary: {
        ...totals,
        estimatedProfit: totals.totalRevenue - totals.totalPurchaseCost - totals.totalExpenses,
      },
      trend,
      bestSellers: (costData.bestSellers || []).map((product) => ({
        productId: product._id.productId,
        productName: product._id.productName,
        quantitySold: product.quantitySold,
        revenue: product.revenue,
      })),
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { getSalesReport };