const express = require("express");

const {
  requireAuthPage,
} = require("../middleware/authMiddleware");

const {
  getStorefront,
  getBookDetails,
  getLibrary,
} = require("../controllers/bookstoreController");

const router = express.Router();

router.get("/", getStorefront);

router.get("/library", requireAuthPage, getLibrary);

router.get("/book/:slug", getBookDetails);

module.exports = router;