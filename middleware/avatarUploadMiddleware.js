const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const multer = require("multer");

const avatarDirectory = path.join(__dirname, "..", "uploads", "avatars");
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const allowedExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);

const storage = multer.diskStorage({
  destination(_req, _file, callback) {
    fs.mkdir(avatarDirectory, { recursive: true }, (error) => callback(error, avatarDirectory));
  },
  filename(_req, file, callback) {
    callback(null, `${crypto.randomBytes(16).toString("hex")}${path.extname(file.originalname).toLowerCase()}`);
  },
});

module.exports = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    if (!allowedTypes.has(file.mimetype) || !allowedExtensions.has(extension)) {
      return callback(new Error("Upload a JPG, PNG, or WebP avatar."));
    }
    return callback(null, true);
  },
}).single("avatar");
