const mongoose = require("mongoose");

const bookAccessSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    book: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Book",
      required: true,
    },

    purchase: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BookPurchase",

      required: function () {
        return this.source === "purchase";
      },

      default: null,
    },

    source: {
      type: String,
      enum: ["purchase", "complimentary"],
      default: "purchase",
    },

    status: {
      type: String,
      enum: ["active", "revoked"],
      default: "active",
    },

    grantedAt: {
      type: Date,
      default: Date.now,
    },

    grantedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    revokedAt: {
      type: Date,
      default: null,
    },

    revokedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    revocationReason: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { timestamps: true }
);

bookAccessSchema.index(
  {
    user: 1,
    book: 1,
  },
  { unique: true }
);

bookAccessSchema.index({
  user: 1,
  status: 1,
});

module.exports = mongoose.model(
  "BookAccess",
  bookAccessSchema
);