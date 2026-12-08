const mongoose = require("mongoose");

const saleSchema = new mongoose.Schema(
  {
    saleId: {
      type: String,
      unique: true,
      default: () => new mongoose.Types.ObjectId().toString(),
    },
    cashierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    amountReceived: {
      type: Number,
      min: 0,
      default: null,
    },
    changeDue: {
      type: Number,
      min: 0,
      default: null,
    },
    paymentMethod: {
      type: String,
      required: true,
      enum: ["cash", "qr"],
    },
    orderStatus: {
      type: String,
      required: true,
      enum: [
        "pending",
        "confirmed",
        "processing",
        "ready",
        "completed",
        "cancelled",
      ],
      default: "completed",
    },
    saleDate: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

saleSchema.virtual("items", {
  ref: "SaleItem",
  localField: "_id",
  foreignField: "saleId",
});

module.exports = mongoose.models.Sale || mongoose.model("Sale", saleSchema);