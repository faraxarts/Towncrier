const BibleExposition = require("../models/BibleExposition");
const bibleBooks = require("../data/bibleBooks");

function escapeRegex(value = "") {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getBookDefinition(bookSlug) {
  return bibleBooks.find((book) => book.slug === bookSlug) || null;
}

exports.getLibrary = async (req, res, next) => {
  try {
    const query = (req.query.q || "").trim();
    const publishedFilter = { status: "published" };

    const [latest, recent, counts] = await Promise.all([
      BibleExposition.findOne(publishedFilter)
        .sort({ teachingDate: -1, publishedAt: -1, createdAt: -1 })
        .lean(),

      BibleExposition.find(publishedFilter)
        .sort({ teachingDate: -1, publishedAt: -1, createdAt: -1 })
        .limit(8)
        .lean(),

      BibleExposition.aggregate([
        { $match: publishedFilter },
        {
          $group: {
            _id: "$bookSlug",
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const countMap = new Map(
      counts.map((item) => [item._id, item.count])
    );

    const books = bibleBooks
      .filter((book) => countMap.has(book.slug))
      .map((book) => ({
        ...book,
        expositionCount: countMap.get(book.slug),
      }));

    let searchResults = [];

    if (query) {
      const regex = new RegExp(escapeRegex(query), "i");

      searchResults = await BibleExposition.find({
        status: "published",
        $or: [
          { title: regex },
          { book: regex },
          { reference: regex },
          { summary: regex },
          { keywords: regex },
          { expositionText: regex },
        ],
      })
        .sort({ teachingDate: -1, chapter: 1, verseStart: 1 })
        .limit(50)
        .lean();
    }

    return res.render("bible-exposition/index", {
      latest,
      recent,
      books,
      query,
      searchResults,
      metaDescription:
        "Read reviewed Town Crier Evangelical Ministries Scripture expositions organised by Bible book, chapter, and passage.",
      noindex: true,
    });
  } catch (error) {
    return next(error);
  }
};

exports.getBook = async (req, res, next) => {
  try {
    const book = getBookDefinition(req.params.bookSlug);

    if (!book) {
      return res.status(404).render("404", {
        pageTitle: "Bible Book Not Found",
        message: "That Bible book could not be found.",
        noindex: true,
      });
    }

    const expositions = await BibleExposition.find({
      status: "published",
      bookSlug: book.slug,
    })
      .sort({ chapter: 1, verseStart: 1, verseEnd: 1, teachingDate: 1 })
      .lean();

    const chapters = new Map();

    for (const exposition of expositions) {
      if (!chapters.has(exposition.chapter)) {
        chapters.set(exposition.chapter, []);
      }
      chapters.get(exposition.chapter).push(exposition);
    }

    return res.render("bible-exposition/book", {
      book,
      chapters: Array.from(chapters.entries()).map(([chapter, items]) => ({
        chapter,
        items,
      })),
      expositionCount: expositions.length,
      metaDescription: `Read TCEM Scripture expositions from the book of ${book.name}.`,
      noindex: true,
    });
  } catch (error) {
    return next(error);
  }
};

exports.getChapter = async (req, res, next) => {
  try {
    const book = getBookDefinition(req.params.bookSlug);
    const chapter = Number(req.params.chapter);

    if (!book || !Number.isInteger(chapter) || chapter < 1) {
      return res.status(404).render("404", {
        pageTitle: "Bible Chapter Not Found",
        message: "That Bible chapter could not be found.",
        noindex: true,
      });
    }

    const expositions = await BibleExposition.find({
      status: "published",
      bookSlug: book.slug,
      chapter,
    })
      .sort({ verseStart: 1, verseEnd: 1, teachingDate: 1 })
      .lean();

    if (!expositions.length) {
      return res.status(404).render("404", {
        pageTitle: "No Exposition Found",
        message: "No published exposition is available for that chapter yet.",
        noindex: true,
      });
    }

    return res.render("bible-exposition/chapter", {
      book,
      chapter,
      expositions,
      metaDescription: `Read TCEM Scripture expositions for ${book.name} chapter ${chapter}.`,
      noindex: true,
    });
  } catch (error) {
    return next(error);
  }
};

exports.getExposition = async (req, res, next) => {
  try {
    const exposition = await BibleExposition.findOne({
      slug: req.params.slug,
      status: "published",
    }).lean();

    if (!exposition) {
      return res.status(404).render("404", {
        pageTitle: "Exposition Not Found",
        message: "The requested Scripture exposition could not be found.",
        noindex: true,
      });
    }

    const sameBook = await BibleExposition.find({
      status: "published",
      bookSlug: exposition.bookSlug,
    })
      .select("title slug reference chapter verseStart verseEnd")
      .sort({ chapter: 1, verseStart: 1, verseEnd: 1, teachingDate: 1 })
      .lean();

    const currentIndex = sameBook.findIndex(
      (item) => String(item._id) === String(exposition._id)
    );

    const previous = currentIndex > 0 ? sameBook[currentIndex - 1] : null;
    const nextItem =
      currentIndex >= 0 && currentIndex < sameBook.length - 1
        ? sameBook[currentIndex + 1]
        : null;

    return res.render("bible-exposition/show", {
      exposition,
      previous,
      nextItem,
      metaDescription:
        exposition.summary ||
        `Read the TCEM exposition of ${exposition.reference}: ${exposition.title}.`,
      noindex: true,
    });
  } catch (error) {
    return next(error);
  }
};
