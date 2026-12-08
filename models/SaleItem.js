const mongoose = require("mongoose");

const saleItemSchema = new mongoose.Schema(
  {
    saleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Sale",
      required: true,
      index: true,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    productIdLabel: {
      type: String,
      required: true,
      trim: true,
    },
    productName: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "Sale quantity must be a whole number.",
      },
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    purchasePrice: {
      type: Number,
      required: true,
      min: 0,
    },
    lineTotal: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { timestamps: true }
);

saleItemSchema.pre("validate", function calculateLineTotal() {
  if (Number.isInteger(this.quantity) && Number.isFinite(this.unitPrice)) {
    this.lineTotal = Math.round(this.quantity * this.unitPrice * 100) / 100;
  }
});

module.exports =
  mongoose.models.SaleItem || mongoose.model("SaleItem", saleItemSchema);