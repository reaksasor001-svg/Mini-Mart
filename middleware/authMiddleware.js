const jwt = require("jsonwebtoken");
const User = require("../public/User");

async function authenticateToken(req, res, next) {
  const authorization = req.get("authorization") || "";
  const [scheme, token] = authorization.split(" ");
  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ message: "Authentication required." });
  }
  if (!process.env.JWT_SECRET) {
    return next(new Error("JWT_SECRET is missing. Set it in your .env file."));
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!payload.sub) return res.status(401).json({ message: "Invalid authentication token." });
    const user = await User.findById(payload.sub);
    if (!user) return res.status(401).json({ message: "User account is no longer available." });
    if (user.isActive === false) return res.status(401).json({ message: "User account is deactivated." });
    if ((payload.tokenVersion || 0) !== (user.tokenVersion || 0)) {
      return res.status(401).json({ message: "Authentication token has been revoked." });
    }
    req.user = user;
    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({ message: "Authentication token is invalid or expired." });
    }
    return next(error);
  }
}

module.exports = authenticateToken;