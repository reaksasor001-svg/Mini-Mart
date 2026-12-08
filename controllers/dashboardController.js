const Category = require("../models/Category");
const Product = require("../models/Product");
const Sale = require("../models/Sale");
const User = require("../public/User");

const employeeRoles = ["admin", "owner", "cashier", "stock_staff"];
const DAY_IN_MS = 24 * 60 * 60 * 1000;

async function getAdminDashboard(_req, res, next) {
  try {
    const now = new Date();
    const endOfTodayUtc = new Date(now);
    endOfTodayUtc.setUTCHours(24, 0, 0, 0);
    const startOfSevenDaysUtc = new Date(endOfTodayUtc.getTime() - 7 * DAY_IN_MS);
    const nearExpiryCutoff = new Date(now.getTime() + 30 * DAY_IN_MS);
    const lowStockCondition = {
      $expr: {
        $lte: ["$quantity", { $ifNull: ["$lowStockThreshold", 5] }],
      },
    };

    const [
      totalProducts,
      totalCategories,
      totalEmployees,
      lowStockProductsCount,
      expiringProducts,
      lowStockProducts,
      recentSales,
      dailySales,
    ] = await Promise.all([
      Product.countDocuments(),
      Category.countDocuments(),
      User.countDocuments({ role: { $in: employeeRoles } }),
      Product.countDocuments(lowStockCondition),
      Product.countDocuments({ expirationDate: { $ne: null, $lte: nearExpiryCutoff } }),
      Product.find(lowStockCondition)
        .populate("categoryId", "name")
        .sort({ quantity: 1, productName: 1 })
        .limit(5)
        .lean(),
      Sale.find()
        .sort({ saleDate: -1, createdAt: -1 })
        .limit(10)
        .populate("cashierId", "fullName")
        .populate("customerId", "fullName")
        .lean(),
      Sale.aggregate([
        {
          $match: {
            saleDate: { $gte: startOfSevenDaysUtc, $lt: endOfTodayUtc },
            orderStatus: { $ne: "cancelled" },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$saleDate", timezone: "UTC" } },
            total: { $sum: "$totalAmount" },
          },
        },
      ]),
    ]);

    const salesByDate = new Map(dailySales.map((day) => [day._id, day.total]));
    const salesPerDay = Array.from({ length: 7 }, (_value, index) => {
      const date = new Date(startOfSevenDaysUtc.getTime() + index * DAY_IN_MS);
      const dateKey = date.toISOString().slice(0, 10);
      return { date: dateKey, total: salesByDate.get(dateKey) || 0 };
    });

    return res.json({
      summary: {
        totalProducts,
        totalCategories,
        totalEmployees,
        lowStockProducts: lowStockProductsCount,
        expiringProducts,
      },
      recentTransactions: recentSales.map((sale) => ({
        saleId: sale.saleId,
        date: sale.saleDate || sale.createdAt,
        customer: sale.customerId?.fullName || "",
        cashier: sale.cashierId?.fullName || "",
        paymentMethod: sale.paymentMethod,
        status: sale.orderStatus,
        totalAmount: sale.totalAmount,
      })),
      lowStockProducts: lowStockProducts.map((product) => ({
        _id: product._id,
        productName: product.productName,
        categoryName: product.categoryId?.name || "",
        quantity: product.quantity,
        lowStockThreshold: product.lowStockThreshold,
      })),
      salesPerDay,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { getAdminDashboard };