function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== "admin") {
    return res.status(403).json({ message: "Administrator access is required." });
  }
  return next();
}

function requireOwner(req, res, next) {
  if (!req.user || req.user.role !== "owner") {
    return res.status(403).json({ message: "Owner access is required." });
  }
  return next();
}

function canViewInventory(req, res, next) {
  if (!req.user || !["admin", "owner", "stock_staff"].includes(req.user.role)) {
    return res.status(403).json({ message: "Inventory access is required." });
  }
  return next();
}

function canManageInventory(req, res, next) {
  if (!req.user || !["admin", "stock_staff"].includes(req.user.role)) {
    return res.status(403).json({ message: "Administrator or stock staff access is required." });
  }
  return next();
}

function canUsePos(req, res, next) {
  if (!req.user || !["admin", "cashier"].includes(req.user.role)) {
    return res.status(403).json({ message: "Cashier or administrator access is required." });
  }
  return next();
}

function canViewSales(req, res, next) {
  if (!req.user || !["admin", "owner", "cashier"].includes(req.user.role)) {
    return res.status(403).json({ message: "Sales history access is required." });
  }
  return next();
}

module.exports = requireAdmin;
module.exports.requireOwner = requireOwner;
module.exports.canViewInventory = canViewInventory;
module.exports.canManageInventory = canManageInventory;
module.exports.canUsePos = canUsePos;
module.exports.canViewSales = canViewSales;