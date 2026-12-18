const express = require("express");
const multer = require("multer");

const {
  requireAuthPage,
} = require("../middleware/authMiddleware");

const {
  getCheckout,
  initiatePurchase,
  submitPayment,
} = require("../controllers/bookPurchaseController");

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 10,
    fieldSize: 10000,
  },
});

function verifyCsrf(req, res, next) {
  if (
    !req.session.bookstoreCsrf ||
    req.body?._csrf !== req.session.bookstoreCsrf
  ) {
    return res.status(403).send(
      "Invalid request. Refresh the page and try again."
    );
  }

  return next();
}

router.get(
  "/checkout/:slug",
  requireAuthPage,
  getCheckout
);

router.post(
  "/checkout/:slug/start",
  requireAuthPage,
  verifyCsrf,
  initiatePurchase
);

router.post(
  "/purchase/:id/submit",
  requireAuthPage,
  upload.single("proof"),
  verifyCsrf,
  submitPayment
);

module.exports = router;