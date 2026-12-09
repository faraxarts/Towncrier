const BibleExposition = require("../models/BibleExposition");
const bibleBooks = require("../data/bibleBooks");

function slugify(value = "") {
  return value
    .toString()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function escapeRegex(value = "") {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseKeywords(value = "") {
  return value
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .filter((item, index, arr) => arr.indexOf(item) === index);
}

function getBookDefinition(bookName) {
  return bibleBooks.find((book) => book.name === bookName) || null;
}

function getReference(book, chapter, verseStart, verseEnd) {
  return verseStart === verseEnd
    ? `${book} ${chapter}:${verseStart}`
    : `${book} ${chapter}:${verseStart}-${verseEnd}`;
}

async function buildUniqueSlug(baseValue, excludeId = null) {
  const base = slugify(baseValue) || `exposition-${Date.now()}`;
  let candidate = base;
  let suffix = 2;

  while (true) {
    const filter = { slug: candidate };

    if (excludeId) {
      filter._id = { $ne: excludeId };
    }

    const existing = await BibleExposition.exists(filter);

    if (!existing) {
      return candidate;
    }

    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}

function buildFormData(body = {}) {
  return {
    book: (body.book || "").trim(),
    chapter: body.chapter || "",
    verseStart: body.verseStart || "",
    verseEnd: body.verseEnd || "",
    title: (body.title || "").trim(),
    summary: (body.summary || "").trim(),
    rawTranscript: body.rawTranscript || "",
    expositionText: body.expositionText || "",
    teachingDate: body.teachingDate || "",
    teacher: (body.teacher || "Livingstone Akinadewo").trim(),
    keywords: body.keywords || "",
    status: body.status === "published" ? "published" : "draft",
    isFeatured: body.isFeatured === "on",
    transcriptReviewed: body.transcriptReviewed === "on",
  };
}

function validateForm(formData) {
  const errors = [];
  const book = getBookDefinition(formData.book);
  const chapter = Number(formData.chapter);
  const verseStart = Number(formData.verseStart);
  const verseEnd = Number(formData.verseEnd);

  if (!book) {
    errors.push("Please choose a valid Bible book.");
  }

  if (!Number.isInteger(chapter) || chapter < 1) {
    errors.push("Please enter a valid chapter number.");
  }

  if (!Number.isInteger(verseStart) || verseStart < 1) {
    errors.push("Please enter a valid starting verse.");
  }

  if (!Number.isInteger(verseEnd) || verseEnd < verseStart) {
    errors.push("The ending verse must be the same as or greater than the starting verse.");
  }

  if (!formData.title) {
    errors.push("Please enter an exposition title.");
  }

  if (!formData.teachingDate || Number.isNaN(new Date(formData.teachingDate).getTime())) {
    errors.push("Please enter a valid teaching date.");
  }

  if (formData.status === "published") {
    if (!formData.expositionText.trim()) {
      errors.push("A published exposition must contain reviewed exposition text.");
    }

    if (!formData.transcriptReviewed) {
      errors.push(
        "Confirm that the transcript/exposition has been reviewed against the source recording before publishing."
      );
    }
  }

  return { errors, book, chapter, verseStart, verseEnd };
}

function renderForm(res, {
  mode,
  exposition = null,
  formData = null,
  errors = [],
  success = "",
  statusCode = 200,
}) {
  return res.status(statusCode).render("admin/bible-exposition/form", {
    mode,
    exposition,
    formData,
    bibleBooks,
    errors,
    success,
  });
}

exports.getAdminIndex = async (req, res, next) => {
  try {
    const status = (req.query.status || "").trim();
    const bookSlug = (req.query.book || "").trim();
    const query = (req.query.q || "").trim();

    const filter = {};

    if (["draft", "published"].includes(status)) {
      filter.status = status;
    }

    if (bookSlug) {
      filter.bookSlug = bookSlug;
    }

    if (query) {
      const regex = new RegExp(escapeRegex(query), "i");
      filter.$or = [
        { title: regex },
        { reference: regex },
        { book: regex },
        { keywords: regex },
      ];
    }

    const [expositions, total, drafts, published] = await Promise.all([
      BibleExposition.find(filter)
        .sort({ teachingDate: -1, createdAt: -1 })
        .lean(),

      BibleExposition.countDocuments(),

      BibleExposition.countDocuments({ status: "draft" }),

      BibleExposition.countDocuments({ status: "published" }),
    ]);

    return res.render("admin/bible-exposition/index", {
      expositions,
      bibleBooks,
      filters: {
        status,
        book: bookSlug,
        q: query,
      },
      counts: {
        total,
        drafts,
        published,
      },
      success: req.query.success || "",
      error: req.query.error || "",
    });
  } catch (error) {
    return next(error);
  }
};

exports.getNewForm = async (req, res) => {
  return renderForm(res, {
    mode: "create",
    formData: {
      book: "Romans",
      chapter: "",
      verseStart: "",
      verseEnd: "",
      title: "",
      summary: "",
      rawTranscript: "",
      expositionText: "",
      teachingDate: new Date().toISOString().slice(0, 10),
      teacher: "Livingstone Akinadewo",
      keywords: "",
      status: "draft",
      isFeatured: false,
      transcriptReviewed: false,
    },
  });
};

exports.createExposition = async (req, res, next) => {
  try {
    const formData = buildFormData(req.body);
    const { errors, book, chapter, verseStart, verseEnd } = validateForm(formData);

    if (errors.length) {
      return renderForm(res, {
        mode: "create",
        formData,
        errors,
        statusCode: 400,
      });
    }

    const reference = getReference(
      book.name,
      chapter,
      verseStart,
      verseEnd
    );

    const slug = await buildUniqueSlug(
      `${reference}-${formData.title}`
    );

    const exposition = await BibleExposition.create({
      book: book.name,
      bookSlug: book.slug,
      chapter,
      verseStart,
      verseEnd,
      reference,
      title: formData.title,
      slug,
      summary: formData.summary,
      rawTranscript: formData.rawTranscript,
      expositionText: formData.expositionText.trim(),
      teachingDate: new Date(formData.teachingDate),
      teacher: formData.teacher || "Livingstone Akinadewo",
      keywords: parseKeywords(formData.keywords),
      status: formData.status,
      isFeatured: formData.isFeatured,
      transcriptReviewed: formData.transcriptReviewed,
      publishedAt: formData.status === "published" ? new Date() : null,
      createdBy: req.session.userId || null,
      updatedBy: req.session.userId || null,
    });

    return res.redirect(
      `/admin/bible-exposition/${exposition._id}/edit?success=created`
    );
  } catch (error) {
    return next(error);
  }
};

exports.getEditForm = async (req, res, next) => {
  try {
    const exposition = await BibleExposition.findById(req.params.id).lean();

    if (!exposition) {
      return res.redirect(
        "/admin/bible-exposition?error=" +
          encodeURIComponent("Exposition not found.")
      );
    }

    return renderForm(res, {
      mode: "edit",
      exposition,
      success: req.query.success || "",
      formData: {
        book: exposition.book,
        chapter: exposition.chapter,
        verseStart: exposition.verseStart,
        verseEnd: exposition.verseEnd,
        title: exposition.title,
        summary: exposition.summary || "",
        rawTranscript: exposition.rawTranscript || "",
        expositionText: exposition.expositionText || "",
        teachingDate: exposition.teachingDate
          ? new Date(exposition.teachingDate).toISOString().slice(0, 10)
          : "",
        teacher: exposition.teacher || "Livingstone Akinadewo",
        keywords: Array.isArray(exposition.keywords)
          ? exposition.keywords.join(", ")
          : "",
        status: exposition.status,
        isFeatured: Boolean(exposition.isFeatured),
        transcriptReviewed: Boolean(exposition.transcriptReviewed),
      },
    });
  } catch (error) {
    return next(error);
  }
};

exports.updateExposition = async (req, res, next) => {
  try {
    const exposition = await BibleExposition.findById(req.params.id);

    if (!exposition) {
      return res.redirect(
        "/admin/bible-exposition?error=" +
          encodeURIComponent("Exposition not found.")
      );
    }

    const formData = buildFormData(req.body);
    const { errors, book, chapter, verseStart, verseEnd } = validateForm(formData);

    if (errors.length) {
      return renderForm(res, {
        mode: "edit",
        exposition: exposition.toObject(),
        formData,
        errors,
        statusCode: 400,
      });
    }

    const wasPublished = exposition.status === "published";

    exposition.book = book.name;
    exposition.bookSlug = book.slug;
    exposition.chapter = chapter;
    exposition.verseStart = verseStart;
    exposition.verseEnd = verseEnd;
    exposition.reference = getReference(
      book.name,
      chapter,
      verseStart,
      verseEnd
    );
    exposition.title = formData.title;
    exposition.summary = formData.summary;
    exposition.rawTranscript = formData.rawTranscript;
    exposition.expositionText = formData.expositionText.trim();
    exposition.teachingDate = new Date(formData.teachingDate);
    exposition.teacher = formData.teacher || "Livingstone Akinadewo";
    exposition.keywords = parseKeywords(formData.keywords);
    exposition.status = formData.status;
    exposition.isFeatured = formData.isFeatured;
    exposition.transcriptReviewed = formData.transcriptReviewed;
    exposition.updatedBy = req.session.userId || null;

    if (formData.status === "published" && !wasPublished) {
      exposition.publishedAt = new Date();
    }

    if (formData.status === "draft") {
      exposition.publishedAt = null;
    }

    await exposition.save();

    return res.redirect(
      `/admin/bible-exposition/${exposition._id}/edit?success=updated`
    );
  } catch (error) {
    return next(error);
  }
};

exports.deleteExposition = async (req, res, next) => {
  try {
    const exposition = await BibleExposition.findById(req.params.id);

    if (!exposition) {
      return res.redirect(
        "/admin/bible-exposition?error=" +
          encodeURIComponent("Exposition not found.")
      );
    }

    await exposition.deleteOne();

    return res.redirect("/admin/bible-exposition?success=deleted");
  } catch (error) {
    return next(error);
  }
};
