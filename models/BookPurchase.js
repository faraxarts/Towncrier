const mongoose = require("mongoose");
const { randomUUID } = require("crypto");

const bookPurchaseSchema = new mongoose.Schema(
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

    reference: {
      type: String,
      required: true,
      unique: true,
      default: () => `TCEM-BK-${randomUUID()}`,
    },

    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },

    currency: {
      type: String,
      enum: ["NGN", "USD"],
      default: "NGN",
    },

    paymentMethod: {
      type: String,
      enum: ["manual", "paystack"],
      required: true,
    },

    status: {
      type: String,
      enum: [
        "initiated",
        "pending",
        "approved",
        "rejected",
        "failed",
        "refunded",
      ],
      default: "initiated",
    },

    manualPayment: {
      payerName: {
        type: String,
        trim: true,
        default: "",
      },

      transferDate: {
        type: Date,
        default: null,
      },

      transactionNumber: {
        type: String,
        trim: true,
        default: "",
      },

      note: {
        type: String,
        trim: true,
        default: "",
      },

      proof: {
        publicId: {
          type: String,
          default: "",
        },

        resourceType: {
          type: String,
          default: "",
        },

        deliveryType: {
          type: String,
          enum: ["authenticated"],
          default: "authenticated",
        },

        originalName: {
          type: String,
          default: "",
        },

        mimeType: {
          type: String,
          default: "",
        },

        bytes: {
          type: Number,
          min: 0,
          default: 0,
        },
      },
    },

    paystack: {
      transactionId: {
        type: String,
        default: undefined,
      },

      channel: {
        type: String,
        default: "",
      },

      verifiedAt: {
        type: Date,
        default: null,
      },
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    reviewedAt: {
      type: Date,
      default: null,
    },

    reviewNote: {
      type: String,
      trim: true,
      default: "",
    },

    paidAt: {
      type: Date,
      default: null,
    },

    refundedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

bookPurchaseSchema.index({
  user: 1,
  book: 1,
  createdAt: -1,
});

bookPurchaseSchema.index({
  status: 1,
  createdAt: -1,
});

bookPurchaseSchema.index(
  { "paystack.transactionId": 1 },
  { unique: true, sparse: true }
);

bookPurchaseSchema.index(
  {
    user: 1,
    book: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      status: {
        $in: ["initiated", "pending", "approved"],
      },
    },
  }
);

bookPurchaseSchema.index(
  { "manualPayment.transactionNumber": 1 },
  {
    unique: true,
    partialFilterExpression: {
      paymentMethod: "manual",
      status: "approved",
    },
  }
);
module.exports = mongoose.model(
  "BookPurchase",
  bookPurchaseSchema
);