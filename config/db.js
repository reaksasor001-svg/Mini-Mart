const mongoose = require("mongoose");

async function connectDB(uri = process.env.MONGO_URI) {
  if (!uri || !uri.trim()) {
    throw new Error("MONGO_URI is missing. Set it in your .env file.");
  }

  await mongoose.connect(uri);
  console.log("MongoDB connected");
  return mongoose.connection;
}

module.exports = connectDB;
