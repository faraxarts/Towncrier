const Book = require("../models/Book");
const BookAccess = require("../models/BookAccess");

function formatPrice(amount) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
  }).format(amount / 100);
}

function formatDollarEquivalent(amount) {
  const rate = Number(process.env.BOOKSTORE_NGN_PER_USD);

  if (!Number.isFinite(rate) || rate <= 0) {
    return null;
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount / 100 / rate);
}

async function getOwnedBookIds(userId) {
  if (!userId) {
    return new Set();
  }

  const records = await BookAccess.find({
    user: userId,
    status: "active",
  }).select("book").lean();

  return new Set(
    records.map(record => String(record.book))
  );
}

function prepareBook(book, ownedIds) {
  return {
    ...book,
    formattedPrice: formatPrice(book.price),
    dollarEquivalent: formatDollarEquivalent(book.price),
    owned: ownedIds.has(String(book._id)),
  };
}

async function getStorefront(req, res, next) {
  try {
    const query = typeof req.query.q === "string"
      ? req.query.q.trim().slice(0, 100)
      : "";

    const filter = {
      status: "published",
    };

    if (query) {
      const escaped = query.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      const regex = new RegExp(escaped, "i");

      filter.$or = [
        { title: regex },
        { author: regex },
        { category: regex },
      ];
    }

    const [books, ownedIds] = await Promise.all([
      Book.find(filter)
        .sort({ publishedAt: -1, createdAt: -1 })
        .lean(),

      getOwnedBookIds(req.session.userId),
    ]);

    return res.render("bookstore/index", {
      books: books.map(book => prepareBook(book, ownedIds)),
      query,
      metaDescription:
        "Explore digital publications from Town Crier Evangelical Ministries.",
    });
  } catch (error) {
    return next(error);
  }
}

async function getBookDetails(req, res, next) {
  try {
    const book = await Book.findOne({
      slug: req.params.slug,
      status: "published",
    }).lean();

    if (!book) {
      return res.status(404).send("Book not found.");
    }

    const ownedIds = await getOwnedBookIds(
      req.session.userId
    );

    return res.render("bookstore/show", {
  book: prepareBook(book, ownedIds),
  metaDescription: book.description.slice(0, 160),
  purchasesEnabled:
    process.env.BOOKSTORE_PURCHASES_ENABLED === "true",
});
  } catch (error) {
    return next(error);
  }
}

async function getLibrary(req, res, next) {
  try {
    const accessRecords = await BookAccess.find({
      user: req.session.userId,
      status: "active",
    })
      .populate("book")
      .sort({ grantedAt: -1 })
      .lean();

      console.log("[Bookstore Library Debug]", {
  sessionUserId: String(req.session.userId),
  database: BookAccess.db.name,
  collection: BookAccess.collection.name,
  accessRecordsFound: accessRecords.length,
  records: accessRecords.map(record => ({
    accessId: String(record._id),
    bookId: record.book
      ? String(record.book._id)
      : null,
    source: record.source,
    status: record.status,
  })),
});

    const books = accessRecords
      .filter(record => record.book)
      .map(record => ({
        ...record.book,
        grantedAt: record.grantedAt,
      }));

    return res.render("bookstore/library", {
      books,
      noindex: true,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getStorefront,
  getBookDetails,
  getLibrary,
};