const express = require("express");

const {
  isAuthenticated,
} = require("../middleware/authMiddleware");

const {
  isAdmin,
} = require("../middleware/adminMiddleware");

const {
  uploadBookFiles,
} = require("../middleware/bookUploadMiddleware");

const {
  getAdminIndex,
  getNewForm,
  getEditForm,
  createBook,
  updateBook,
  archiveBook,
} = require("../controllers/adminBookstoreController");

const router = express.Router();

router.use(isAuthenticated, isAdmin);

router.get("/", getAdminIndex);

router.get("/new", getNewForm);

router.post("/new", uploadBookFiles, createBook);

router.get("/:id/edit", getEditForm);

router.post("/:id/edit", uploadBookFiles, updateBook);

router.post("/:id/archive", archiveBook);

module.exports = router;