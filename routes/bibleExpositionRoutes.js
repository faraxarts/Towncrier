const express = require("express");

const { isAdmin } = require("../middleware/adminMiddleware");

const {
  getLibrary,
  getBook,
  getChapter,
  getExposition,
} = require("../controllers/bibleExpositionController");

const router = express.Router();

// Bible Exposition is available to administrators only.
router.use(isAdmin);

router.get("/", getLibrary);

router.get("/books/:bookSlug", getBook);

router.get(
  "/books/:bookSlug/chapters/:chapter",
  getChapter
);

router.get("/:slug", getExposition);

module.exports = router;