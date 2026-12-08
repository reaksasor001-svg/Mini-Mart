function errorHandler(error, _req, res, _next) {
  if (error.name === "MulterError") {
    const isAvatar = error.field === "avatar";
    const message = error.code === "LIMIT_FILE_SIZE"
      ? `${isAvatar ? "Avatar" : "Image"} must be ${isAvatar ? "2 MB" : "5 MB"} or smaller.`
      : `Only one ${isAvatar ? "avatar" : "product image"} can be uploaded.`;
    return res.status(400).json({ message });
  }
  if (error.message === "Upload a PNG, JPG, or WebP image.") {
    return res.status(400).json({ message: error.message });
  }
  if (error.message === "Upload a JPG, PNG, or WebP avatar.") {
    return res.status(400).json({ message: error.message });
  }
  if (error.code === 11000) {
    return res.status(409).json({ message: "A record with that value already exists." });
  }
  if (error.name === "ValidationError" || error.name === "CastError") {
    return res.status(400).json({ message: error.message });
  }
  console.error("Request failed:", error.message);
  return res.status(500).json({ message: "An unexpected server error occurred." });
}

module.exports = errorHandler;