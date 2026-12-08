const mongoose = require("mongoose");

const inventorySchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },
    movementType: {
      type: String,
      required: true,
      enum: ["stock_in", "adjustment", "sale", "return"],
    },
    quantityChange: {
      type: Number,
      required: true,
      validate: {
        validator: Number.isInteger,
        message: "Quantity change must be a whole number.",
      },
    },
    quantityBefore: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "Previous quantity must be a whole number.",
      },
    },
    quantityAfter: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "New quantity must be a whole number.",
      },
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    referenceSaleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Sale",
      default: null,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
  },
  { timestamps: true }
);

inventorySchema.pre("validate", function validateQuantityMovement() {
  if (
    Number.isInteger(this.quantityBefore) &&
    Number.isInteger(this.quantityChange) &&
    Number.isInteger(this.quantityAfter) &&
    this.quantityAfter !== this.quantityBefore + this.quantityChange
  ) {
    this.invalidate(
      "quantityAfter",
      "New quantity must equal previous quantity plus quantity change."
    );
  }
});

module.exports =
  mongoose.models.Inventory || mongoose.model("Inventory", inventorySchema);