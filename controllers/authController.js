const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../public/User");

async function login(req, res, next) {
  try {
    const identifierValue = req.body.identifier || req.body.email;
    const identifier = typeof identifierValue === "string" ? identifierValue.trim().toLowerCase() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";
    if (!identifier || !password) {
      return res.status(400).json({ message: "Username/email and password are required." });
    }
    if (!process.env.JWT_SECRET) {
      return next(new Error("JWT_SECRET is missing. Set it in your .env file."));
    }
    const user = await User.findOne({
      $or: [{ email: identifier }, { username: identifier }],
    }).select("+passwordHash");
    const passwordMatches = user ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!user || user.isActive === false || !passwordMatches) {
      return res.status(401).json({ message: "Username/email or password is incorrect." });
    }
    const token = jwt.sign({
      sub: user._id.toString(),
      tokenVersion: user.tokenVersion || 0,
    }, process.env.JWT_SECRET, { expiresIn: "8h" });
    return res.json({
      token,
      user: { id: user._id, fullName: user.fullName, email: user.email, role: user.role },
    });
  } catch (error) {
    return next(error);
  }
}

function currentUser(req, res) {
  return res.json({
    user: { id: req.user._id, fullName: req.user.fullName, email: req.user.email, role: req.user.role },
  });
}

module.exports = { login, currentUser };