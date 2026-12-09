const mongoose = require("mongoose");
const bibleBooks = require("../data/bibleBooks");

const BOOK_NAMES = bibleBooks.map((book) => book.name);
const BOOK_SLUGS = bibleBooks.map((book) => book.slug);

const bibleExpositionSchema = new mongoose.Schema(
  {
    book: {
      type: String,
      required: true,
      enum: BOOK_NAMES,
      trim: true,
    },

    bookSlug: {
      type: String,
      required: true,
      enum: BOOK_SLUGS,
      trim: true,
      lowercase: true,
    },

    chapter: {
      type: Number,
      required: true,
      min: 1,
    },

    verseStart: {
      type: Number,
      required: true,
      min: 1,
    },

    verseEnd: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator(value) {
          return !this.verseStart || value >= this.verseStart;
        },
        message: "The ending verse cannot come before the starting verse.",
      },
    },

    reference: {
      type: String,
      required: true,
      trim: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180,
    },

    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },

    summary: {
      type: String,
      default: "",
      trim: true,
      maxlength: 600,
    },

    // Kept internally as an audit trail of what the transcription service produced.
    rawTranscript: {
      type: String,
      default: "",
    },

    // This is the reviewed text readers see.
    expositionText: {
      type: String,
      default: "",
    },

    teachingDate: {
      type: Date,
      required: true,
    },

    teacher: {
      type: String,
      default: "Livingstone Akinadewo",
      trim: true,
    },

    keywords: {
      type: [String],
      default: [],
    },

    status: {
      type: String,
      enum: ["draft", "published"],
      default: "draft",
      index: true,
    },

    isFeatured: {
      type: Boolean,
      default: false,
    },

    transcriptReviewed: {
      type: Boolean,
      default: false,
    },

    publishedAt: {
      type: Date,
      default: null,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

bibleExpositionSchema.index({ status: 1, teachingDate: -1 });
bibleExpositionSchema.index({ bookSlug: 1, chapter: 1, verseStart: 1, verseEnd: 1 });
bibleExpositionSchema.index(
  {
    title: "text",
    summary: "text",
    expositionText: "text",
    reference: "text",
    keywords: "text",
  },
  {
    weights: {
      title: 8,
      reference: 8,
      keywords: 5,
      summary: 4,
      expositionText: 1,
    },
    name: "bible_exposition_search",
  }
);

module.exports = mongoose.model("BibleExposition", bibleExpositionSchema);
