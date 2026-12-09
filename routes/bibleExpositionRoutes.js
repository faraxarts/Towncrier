const express = require("express");
const { isAuthenticated } = require("../middleware/authMiddleware");
const {
  getLibrary,
  getBook,
  getChapter,
  getExposition,
} = require("../controllers/bibleExpositionController");

const router = express.Router();

router.use(isAuthenticated);

router.get("/", getLibrary);
router.get("/books/:bookSlug", getBook);
router.get("/books/:bookSlug/chapters/:chapter", getChapter);
router.get("/:slug", getExposition);

module.exports = router;
