const mongoose = require("mongoose");
const { randomBytes } = require("crypto");

const Book = require("../models/Book");
const BookPurchase = require("../models/BookPurchase");
const BookAccess = require("../models/BookAccess");

const {
  uploadBuffer,
  deleteAsset,
} = require("../services/cloudinaryService");

function getBankDetails() {
  return {
    bankName: process.env.BOOKSTORE_BANK_NAME?.trim(),
    accountName: process.env.BOOKSTORE_ACCOUNT_NAME?.trim(),
    accountNumber: process.env.BOOKSTORE_ACCOUNT_NUMBER?.trim(),
  };
}

function bankConfigured(bank) {
  return Boolean(
    bank.bankName &&
    bank.accountName &&
    bank.accountNumber
  );
}

function formatPrice(amount) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
  }).format(amount / 100);
}

function clean(value, max = 200) {
  return typeof value === "string"
    ? value.trim().slice(0, max)
    : "";
}

async function getCheckout(req, res, next) {
  try {
    const book = await Book.findOne({
      slug: req.params.slug,
      status: "published",
    }).lean();

    if (!book) {
      return res.status(404).send("Book not found.");
    }

    const userId = req.session.userId;

    const owned = await BookAccess.exists({
      user: userId,
      book: book._id,
      status: "active",
    });

    if (owned) {
      return res.redirect("/bookstore/library");
    }

    const purchase = await BookPurchase.findOne({
      user: userId,
      book: book._id,
      paymentMethod: "manual",
    }).sort({ createdAt: -1 }).lean();

    const bank = getBankDetails();

    if (!req.session.bookstoreCsrf) {
      req.session.bookstoreCsrf =
        randomBytes(32).toString("hex");
    }

    res.set("Cache-Control", "private, no-store");

    return res.render("bookstore/checkout", {
      book,
      purchase,
      bank,
      bankReady:
  bankConfigured(bank) &&
  process.env.BOOKSTORE_PURCHASES_ENABLED === "true",
      formattedPrice: formatPrice(
        purchase &&
        ["initiated", "pending", "approved"].includes(
          purchase.status
        )
          ? purchase.amount
          : book.price
      ),
      csrfToken: req.session.bookstoreCsrf,
      error: "",
    });
  } catch (error) {
    return next(error);
  }
}

async function initiatePurchase(req, res, next) {
  try {
    if (
      process.env.BOOKSTORE_PURCHASES_ENABLED !== "true"
    ) {
      return res.status(503).send(
        "Bookstore purchases are not yet available."
      );
    }

    const bank = getBankDetails();

    if (!bankConfigured(bank)) {
      return res.status(503).send(
        "Bookstore payments are temporarily unavailable."
      );
    }

    const book = await Book.findOne({
      slug: req.params.slug,
      status: "published",
    });

    if (!book) {
      return res.status(404).send("Book not found.");
    }

    const userId = req.session.userId;

    const owned = await BookAccess.exists({
      user: userId,
      book: book._id,
      status: "active",
    });

    if (owned) {
      return res.redirect("/bookstore/library");
    }

    const existing = await BookPurchase.findOne({
      user: userId,
      book: book._id,
      status: {
        $in: ["initiated", "pending", "approved"],
      },
    });

    if (!existing) {
      try {
        await BookPurchase.create({
          user: userId,
          book: book._id,
          amount: book.price,
          currency: "NGN",
          paymentMethod: "manual",
          status: "initiated",
        });
      } catch (error) {
        if (error.code !== 11000) {
          throw error;
        }

        const concurrentPurchase =
          await BookPurchase.exists({
            user: userId,
            book: book._id,
            status: {
              $in: ["initiated", "pending", "approved"],
            },
          });

        if (!concurrentPurchase) {
          throw error;
        }
      }
    }

    return res.redirect(
      `/bookstore/checkout/${book.slug}`
    );
  } catch (error) {
    return next(error);
  }
}

async function submitPayment(req, res, next) {
  let uploadedProof = null;
  let saved = false;

  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).send("Purchase not found.");
    }

    const purchase = await BookPurchase.findOne({
      _id: req.params.id,
      user: req.session.userId,
      paymentMethod: "manual",
      status: "initiated",
    });

    if (!purchase) {
      return res.status(409).send(
        "This payment request is no longer available."
      );
    }

    const payerName = clean(req.body.payerName);

    const transactionNumber = clean(
      req.body.transactionNumber
    );

    const transferDate = new Date(
      req.body.transferDate
    );

    const note = clean(req.body.note, 1000);

    if (
      !payerName ||
      !transactionNumber ||
      Number.isNaN(transferDate.getTime()) ||
      transferDate.getTime() > Date.now()
    ) {
      return res.status(400).send(
        "Provide valid payment details and transfer date."
      );
    }

    if (!req.file?.buffer) {
      return res.status(400).send(
        "Please upload your payment receipt."
      );
    }

    const buffer = req.file.buffer;

    const isPdf =
      buffer.subarray(0, 5).toString() === "%PDF-";

    const isJpeg =
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff;

    const isPng =
      buffer.subarray(0, 8).equals(
        Buffer.from([
          0x89, 0x50, 0x4e, 0x47,
          0x0d, 0x0a, 0x1a, 0x0a,
        ])
      );

    if (!isPdf && !isJpeg && !isPng) {
      return res.status(400).send(
        "Receipt must be a valid PDF, JPG or PNG."
      );
    }

    uploadedProof = await uploadBuffer(buffer, {
      folder: "tcem/bookstore/payment-proofs",
      resourceType: "image",
      deliveryType: "authenticated",
      originalFilename: req.file.originalname,
    });

    const updated = await BookPurchase.findOneAndUpdate(
      {
        _id: purchase._id,
        user: req.session.userId,
        status: "initiated",
      },
      {
        $set: {
          status: "pending",
          manualPayment: {
            payerName,
            transactionNumber,
            transferDate,
            note,
            proof: {
              publicId: uploadedProof.publicId,
              resourceType: uploadedProof.resourceType,
              deliveryType: uploadedProof.deliveryType,
              originalName: req.file.originalname,
              mimeType: isPdf
                ? "application/pdf"
                : isJpeg
                  ? "image/jpeg"
                  : "image/png",
              bytes: uploadedProof.bytes,
            },
          },
        },
      },
      { new: true, runValidators: true }
    );

    if (!updated) {
      await deleteAsset(
        uploadedProof.publicId,
        uploadedProof.resourceType,
        uploadedProof.deliveryType
      );

      uploadedProof = null;

      return res.status(409).send(
        "Payment has already been submitted."
      );
    }

    saved = true;

    const book = await Book.findById(purchase.book);

    return res.redirect(
      book
        ? `/bookstore/checkout/${book.slug}`
        : "/bookstore/library"
    );
  } catch (error) {
    if (uploadedProof && !saved) {
      await deleteAsset(
        uploadedProof.publicId,
        uploadedProof.resourceType,
        uploadedProof.deliveryType
      ).catch(console.error);
    }

    return next(error);
  }
}

module.exports = {
  getCheckout,
  initiatePurchase,
  submitPayment,
};