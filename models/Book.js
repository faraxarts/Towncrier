const mongoose = require("mongoose");

const bookSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },

    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },

    author: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
    },

    category: {
      type: String,
      default: "Christian Living",
      trim: true,
    },

    price: {
      type: Number,
      required: true,
      default: 350000,
      min: 1,
      validate: Number.isSafeInteger,
    },

    currency: {
      type: String,
      enum: ["NGN"],
      default: "NGN",
    },

    cover: {
      url: {
        type: String,
        default: "",
      },

      publicId: {
        type: String,
        default: "",
      },
    },

    pdf: {
      type: new mongoose.Schema(
        {
          publicId: {
            type: String,
            required: true,
          },

          resourceType: {
            type: String,
            enum: ["raw", "image"],
            required: true,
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

          bytes: {
            type: Number,
            min: 0,
            default: 0,
          },
        },
        { _id: false }
      ),

      default: undefined,
      select: false,
    },

    pageCount: {
      type: Number,
      min: 1,
      validate: Number.isSafeInteger,
    },

    status: {
      type: String,
      enum: ["draft", "published", "archived"],
      default: "draft",
    },

    publishedAt: {
      type: Date,
      default: null,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

bookSchema.index({
  status: 1,
  publishedAt: -1,
});

module.exports = mongoose.model("Book", bookSchema);