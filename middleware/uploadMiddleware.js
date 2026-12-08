const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const multer = require("multer");

const imageDirectory = path.join(__dirname, "..", "uploads", "products");
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const allowedExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);

const storage = multer.diskStorage({
  destination(_req, _file, callback) {
    fs.mkdir(imageDirectory, { recursive: true }, (error) => callback(error, imageDirectory));
  },
  filename(_req, file, callback) {
    callback(null, `${crypto.randomBytes(16).toString("hex")}${path.extname(file.originalname).toLowerCase()}`);
  },
});

const productImageUpload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    if (!allowedTypes.has(file.mimetype) || !allowedExtensions.has(extension)) {
      return callback(new Error("Upload a PNG, JPG, or WebP image."));
    }
    return callback(null, true);
  },
}).single("image");

module.exports = productImageUpload;