const express = require("express");

const {
  requireAuthPage,
} = require("../middleware/authMiddleware");

const {
  getStorefront,
  getBookDetails,
  getLibrary,
} = require("../controllers/bookstoreController");

const {
  getReader,
  getProtectedPdf,
} = require("../controllers/bookReaderController");

const router = express.Router();

router.get("/", getStorefront);

router.get(
  "/library",
  requireAuthPage,
  getLibrary
);

router.get(
  "/read/:slug",
  requireAuthPage,
  getReader
);

router.get(
  "/read/:slug/pdf",
  requireAuthPage,
  getProtectedPdf
);

router.get(
  "/book/:slug",
  getBookDetails
);

module.exports = router;