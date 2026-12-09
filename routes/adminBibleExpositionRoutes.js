const express = require("express");
const { isAuthenticated } = require("../middleware/authMiddleware");
const { isAdmin } = require("../middleware/adminMiddleware");
const {
  getAdminIndex,
  getNewForm,
  createExposition,
  getEditForm,
  updateExposition,
  deleteExposition,
} = require("../controllers/adminBibleExpositionController");

const router = express.Router();

router.use(isAuthenticated, isAdmin);

router.get("/", getAdminIndex);
router.get("/new", getNewForm);
router.post("/new", createExposition);
router.get("/:id/edit", getEditForm);
router.post("/:id/edit", updateExposition);
router.post("/:id/delete", deleteExposition);

module.exports = router;
