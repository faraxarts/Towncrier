const mongoose = require("mongoose");
const { randomBytes } = require("crypto");

const BookPurchase = require("../models/BookPurchase");
const BookAccess = require("../models/BookAccess");

const {
  cloudinary,
} = require("../services/cloudinaryService");

async function getPurchases(req, res, next) {
  try {
    const allowed = [
      "initiated",
      "pending",
      "approved",
      "rejected",
    ];

    const status = allowed.includes(req.query.status)
      ? req.query.status
      : "pending";

    const purchases = await BookPurchase.find({
      status,
      paymentMethod: "manual",
    })
      .populate("book", "title slug")
      .populate("user", "name email")
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    if (!req.session.bookstoreCsrf) {
      req.session.bookstoreCsrf =
        randomBytes(32).toString("hex");
    }

    res.set("Cache-Control", "private, no-store");

    return res.render("admin/bookstore/purchases", {
      purchases,
      status,
      csrfToken: req.session.bookstoreCsrf,
      success: req.query.success || "",
    });
  } catch (error) {
    return next(error);
  }
}

async function getPaymentProof(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).send("Purchase not found.");
    }

    const purchase = await BookPurchase.findById(
      req.params.id
    );

    const proof = purchase?.manualPayment?.proof;

    if (!proof?.publicId) {
      return res.status(404).send("Receipt not found.");
    }

    const formats = {
      "application/pdf": "pdf",
      "image/jpeg": "jpg",
      "image/png": "png",
    };

    const format = formats[proof.mimeType];

    if (!format) {
      return res.status(400).send("Unsupported receipt.");
    }

    const url = cloudinary.utils.private_download_url(
      proof.publicId,
      format,
      {
        resource_type: proof.resourceType,
        type: "authenticated",
        expires_at: Math.floor(Date.now() / 1000) + 120,
        attachment: false,
      }
    );

    const response = await fetch(url, {
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) {
      return res.status(502).send(
        "Unable to retrieve payment receipt."
      );
    }

    const buffer = Buffer.from(
      await response.arrayBuffer()
    );

    if (buffer.length > 5 * 1024 * 1024) {
      return res.status(502).send(
        "Receipt exceeds size limit."
      );
    }

    res.set({
      "Content-Type": proof.mimeType,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'",
      "Content-Disposition": "inline",
    });

    return res.send(buffer);
  } catch (error) {
    return next(error);
  }
}

async function approvePurchase(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).send("Purchase not found.");
  }

  if (req.body.confirmPayment !== "yes") {
    return res.status(400).send(
      "Confirm that the bank transfer has been received."
    );
  }

  let session;

  try {
    session = await mongoose.startSession();

    await session.withTransaction(async () => {
      const purchase = await BookPurchase.findOne({
        _id: req.params.id,
        paymentMethod: "manual",
        status: "pending",
      }).session(session);

      if (!purchase) {
        throw new Error(
          "Purchase is not awaiting verification."
        );
      }

      const existing = await BookAccess.findOne({
        user: purchase.user,
        book: purchase.book,
        status: "active",
      }).session(session);

      if (existing) {
        throw new Error(
          "This customer already has active book access."
        );
      }

      const transactionNumber =
        purchase.manualPayment?.transactionNumber;

      if (!transactionNumber) {
        throw new Error(
          "Payment transaction reference is missing."
        );
      }

      const duplicate = await BookPurchase.exists({
        _id: { $ne: purchase._id },
        paymentMethod: "manual",
        status: "approved",
        "manualPayment.transactionNumber": transactionNumber,
      }).session(session);

      if (duplicate) {
        throw new Error(
          "This transaction reference has already been approved."
        );
      }

      const now = new Date();

      purchase.status = "approved";
      purchase.reviewedBy = req.session.userId;
      purchase.reviewedAt = now;
      purchase.paidAt = now;

      await purchase.save({ session });

      await BookAccess.findOneAndUpdate(
        {
          user: purchase.user,
          book: purchase.book,
        },
        {
          $set: {
            purchase: purchase._id,
            source: "purchase",
            status: "active",
            grantedAt: now,
            grantedBy: req.session.userId,
            revokedAt: null,
            revokedBy: null,
            revocationReason: "",
          },
        },
        {
          upsert: true,
          new: true,
          runValidators: true,
          session,
        }
      );
    });

    return res.redirect(
      "/admin/bookstore/purchases?status=approved&success=approved"
    );
  } catch (error) {
    console.error("Book purchase approval failed:", error);

    return res.status(409).send(
      "Unable to approve payment. Check the payment status and server logs."
    );
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}

async function rejectPurchase(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).send("Purchase not found.");
    }

    const reason = typeof req.body.reason === "string"
      ? req.body.reason.trim().slice(0, 1000)
      : "";

    if (!reason) {
      return res.status(400).send(
        "Provide a reason for rejecting the payment."
      );
    }

    const purchase = await BookPurchase.findOneAndUpdate(
      {
        _id: req.params.id,
        status: "pending",
        paymentMethod: "manual",
      },
      {
        $set: {
          status: "rejected",
          reviewNote: reason,
          reviewedBy: req.session.userId,
          reviewedAt: new Date(),
        },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!purchase) {
      return res.status(409).send(
        "Payment is no longer awaiting verification."
      );
    }

    return res.redirect(
      "/admin/bookstore/purchases?status=rejected&success=rejected"
    );
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getPurchases,
  getPaymentProof,
  approvePurchase,
  rejectPurchase,
};