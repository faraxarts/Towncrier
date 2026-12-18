const Book = require("../models/Book");
const BookAccess = require("../models/BookAccess");

const {
  createPrivatePdfUrl,
} = require("../services/bookStorageService");

const MAX_PDF_SIZE = 10 * 1024 * 1024;

async function findAccessibleBook(req) {
  const userId = req.session?.userId;

  if (!userId) {
    return null;
  }

  const book = await Book.findOne({
    slug: req.params.slug,
  })
    .select("+pdf")
    .lean();

  if (!book) {
    return null;
  }

  const access = await BookAccess.exists({
    user: userId,
    book: book._id,
    status: "active",
  });

  return access ? book : null;
}

async function getReader(req, res, next) {
  try {
    res.set("Cache-Control", "private, no-store");

    const book = await findAccessibleBook(req);

    if (!book) {
      return res.status(403).send(
        "You do not have reading access to this publication."
      );
    }

    if (!book.pdf?.publicId) {
      return res.status(404).send(
        "This publication is currently unavailable."
      );
    }

    return res.render("bookstore/reader", {
      book: {
        title: book.title,
        author: book.author,
        slug: book.slug,
        pageCount: book.pageCount,
      },
      noindex: true,
    });
  } catch (error) {
    return next(error);
  }
}

async function getProtectedPdf(req, res, next) {
  try {
    res.set("Cache-Control", "private, no-store");

    const book = await findAccessibleBook(req);

    if (!book) {
      return res.status(403).send(
        "Reading access denied."
      );
    }

    if (
      !book.pdf?.publicId ||
      book.pdf.deliveryType !== "authenticated"
    ) {
      return res.status(404).send(
        "Protected publication unavailable."
      );
    }

    if (book.pdf.bytes > MAX_PDF_SIZE) {
      return res.status(502).send(
        "Publication exceeds the permitted file size."
      );
    }

    const privateUrl = createPrivatePdfUrl(book.pdf);

    const response = await fetch(privateUrl, {
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok || !response.body) {
      console.error(
        "Bookstore PDF retrieval failed:",
        response.status
      );

      return res.status(502).send(
        "Unable to retrieve the publication."
      );
    }

    const reader = response.body.getReader();

    const chunks = [];
    let totalBytes = 0;

    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      totalBytes += value.byteLength;

      if (totalBytes > MAX_PDF_SIZE) {
        await reader.cancel();

        return res.status(502).send(
          "Publication exceeds the permitted file size."
        );
      }

      chunks.push(Buffer.from(value));
    }

    const buffer = Buffer.concat(chunks);

    if (
      buffer.subarray(0, 5).toString("ascii") !== "%PDF-"
    ) {
      return res.status(502).send(
        "Invalid publication received from storage."
      );
    }

    res.set({
      "Content-Type": "application/pdf",
      "Content-Length": String(buffer.length),
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, noarchive",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Content-Security-Policy": "sandbox; default-src 'none'",
    });

    return res.send(buffer);
  } catch (error) {
    console.error(
      "Protected PDF delivery failed:",
      error.name
    );

    return res.status(502).send(
      "The publication could not be loaded. Please try again."
    );
  }
}

module.exports = {
  getReader,
  getProtectedPdf,
};