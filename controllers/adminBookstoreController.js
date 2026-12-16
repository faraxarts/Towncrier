const mongoose = require("mongoose");
const { randomUUID } = require("crypto");
const Book = require("../models/Book");

const {
  uploadBookCover,
  uploadBookPdf,
  deleteBookCover,
  deleteBookPdf,
} = require("../services/bookStorageService");

const BASE_URL = "/admin/bookstore";

function slugify(value) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function buildFormData(body = {}) {
  return {
    title: cleanText(body.title),
    author: cleanText(body.author),
    description: cleanText(body.description),
    category: cleanText(body.category) || "Christian Living",
    price: cleanText(body.price),
    pageCount: cleanText(body.pageCount),
    status: cleanText(body.status),
  };
}

function validateForm(data) {
  const errors = [];

  if (!data.title || data.title.length > 200) {
    errors.push("Enter a valid book title of up to 200 characters.");
  }

  if (!data.author || data.author.length > 200) {
    errors.push("Enter a valid author name.");
  }

  if (!data.description || data.description.length > 20000) {
    errors.push("Enter a valid book description.");
  }

  if (data.category.length > 100) {
    errors.push("Category must not exceed 100 characters.");
  }

  const validPrice = /^\d+(\.\d{1,2})?$/.test(data.price);
  const price = Math.round(Number(data.price) * 100);

  if (
    !validPrice ||
    !Number.isSafeInteger(price) ||
    price < 1
  ) {
    errors.push("Enter a valid selling price in naira.");
  }

  if (
    data.pageCount &&
    (
      !/^\d+$/.test(data.pageCount) ||
      !Number.isSafeInteger(Number(data.pageCount)) ||
      Number(data.pageCount) < 1
    )
  ) {
    errors.push("Enter a valid page count.");
  }

  if (!["draft", "published", "archived"].includes(data.status)) {
    errors.push("Choose a valid publication status.");
  }

  return errors;
}

async function buildUniqueSlug(title) {
  const base = slugify(title) || "book";

  if (!(await Book.exists({ slug: base }))) {
    return base;
  }

  return `${base}-${randomUUID().slice(0, 8)}`;
}

function renderForm(req, res, options = {}) {
  return res.status(options.statusCode || 200).render(
    "admin/bookstore/form",
    {
      mode: options.mode || "create",
      book: options.book || null,
      formData: options.formData || {
        title: "",
        author: "",
        description: "",
        category: "Christian Living",
        price: "3500",
        pageCount: "",
        status: "draft",
      },
      errors: options.errors || [],
      success: req.query.success || "",
    }
  );
}

async function getAdminIndex(req, res, next) {
  try {
    const status = cleanText(req.query.status);

    const filter = ["draft", "published", "archived"].includes(status)
      ? { status }
      : {};

    const [books, total, drafts, published, archived] =
      await Promise.all([
        Book.find(filter).sort({ createdAt: -1 }).lean(),
        Book.countDocuments(),
        Book.countDocuments({ status: "draft" }),
        Book.countDocuments({ status: "published" }),
        Book.countDocuments({ status: "archived" }),
      ]);

    return res.render("admin/bookstore/index", {
      books,
      counts: { total, drafts, published, archived },
      status,
      success: req.query.success || "",
    });
  } catch (error) {
    return next(error);
  }
}

function getNewForm(req, res) {
  return renderForm(req, res);
}

async function getEditForm(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).send("Book not found.");
    }

    const book = await Book.findById(req.params.id)
      .select("+pdf");

    if (!book) {
      return res.status(404).send("Book not found.");
    }

    return renderForm(req, res, {
      mode: "edit",
      book,
      formData: {
        title: book.title,
        author: book.author,
        description: book.description,
        category: book.category,
        price: (book.price / 100).toFixed(2),
        pageCount: book.pageCount || "",
        status: book.status,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function saveBook(req, res, next, editing = false) {
  let book = null;
  let newCover = null;
  let newPdf = null;
  let oldCover = null;
  let oldPdf = null;
  let saved = false;

  const formData = buildFormData(req.body);
  const errors = validateForm(formData);

  try {
    if (editing) {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).send("Book not found.");
      }

      book = await Book.findById(req.params.id)
        .select("+pdf");

      if (!book) {
        return res.status(404).send("Book not found.");
      }

      oldCover = book.cover?.toObject
        ? book.cover.toObject()
        : book.cover;

      oldPdf = book.pdf?.toObject
        ? book.pdf.toObject()
        : book.pdf;
    }

    const coverFile = req.files?.cover?.[0];
    const pdfFile = req.files?.pdf?.[0];

    if (formData.status === "published") {
      if (!coverFile && !book?.cover?.publicId) {
        errors.push("A book cover is required before publishing.");
      }

      if (!pdfFile && !book?.pdf?.publicId) {
        errors.push("A PDF publication is required before publishing.");
      }
    }

    if (errors.length) {
      return renderForm(req, res, {
        mode: editing ? "edit" : "create",
        book,
        formData,
        errors,
        statusCode: 400,
      });
    }

    if (coverFile) {
      newCover = await uploadBookCover(coverFile);
    }

    if (pdfFile) {
      newPdf = await uploadBookPdf(pdfFile);
    }

    if (!book) {
      book = new Book({
        slug: await buildUniqueSlug(formData.title),
        createdBy: req.session.userId,
      });
    }

    book.title = formData.title;
    book.author = formData.author;
    book.description = formData.description;
    book.category = formData.category;
    book.price = Math.round(Number(formData.price) * 100);
    book.currency = "NGN";

    book.pageCount = formData.pageCount
      ? Number(formData.pageCount)
      : undefined;

    book.status = formData.status;

    if (newCover) {
      book.cover = newCover;
    }

    if (newPdf) {
      book.pdf = newPdf;
    }

    if (book.status === "published" && !book.publishedAt) {
      book.publishedAt = new Date();
    }

    await book.save();
    saved = true;

    const cleanup = [];

    if (newCover && oldCover?.publicId) {
      cleanup.push(deleteBookCover(oldCover));
    }

    if (newPdf && oldPdf?.publicId) {
      cleanup.push(deleteBookPdf(oldPdf));
    }

    const results = await Promise.allSettled(cleanup);

    results.forEach((result) => {
      if (result.status === "rejected") {
        console.error("Old book asset cleanup failed:", result.reason);
      }
    });

    return res.redirect(
      `${BASE_URL}/${book._id}/edit?success=${editing ? "updated" : "created"}`
    );
  } catch (error) {
    if (!saved) {
      const cleanup = [];

      if (newCover) {
        cleanup.push(deleteBookCover(newCover));
      }

      if (newPdf) {
        cleanup.push(deleteBookPdf(newPdf));
      }

      await Promise.allSettled(cleanup);
    }

    console.error("Book save failed:", error);

    if (saved) {
      return next(error);
    }

    return renderForm(req, res, {
      mode: editing ? "edit" : "create",
      book: editing ? {
        _id: req.params.id,
        cover: oldCover,
        pdf: oldPdf,
      } : null,
      formData,
      errors: [
        "Unable to save the book. Check the supplied files and server logs, then try again.",
      ],
      statusCode: 400,
    });
  }
}

function createBook(req, res, next) {
  return saveBook(req, res, next);
}

function updateBook(req, res, next) {
  return saveBook(req, res, next, true);
}

async function archiveBook(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).send("Book not found.");
    }

    const book = await Book.findByIdAndUpdate(
      req.params.id,
      { status: "archived" }
    );

    if (!book) {
      return res.status(404).send("Book not found.");
    }

    return res.redirect(`${BASE_URL}?success=archived`);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getAdminIndex,
  getNewForm,
  getEditForm,
  createBook,
  updateBook,
  archiveBook,
};