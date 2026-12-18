const express = require("express");

const {
  isAuthenticated,
} = require("../middleware/authMiddleware");

const {
  isAdmin,
} = require("../middleware/adminMiddleware");

const {
  getPurchases,
  getPaymentProof,
  approvePurchase,
  rejectPurchase,
} = require("../controllers/adminBookPurchaseController");

const router = express.Router();

router.use(isAuthenticated, isAdmin);

function verifyCsrf(req, res, next) {
  if (
    !req.session.bookstoreCsrf ||
    req.body?._csrf !== req.session.bookstoreCsrf
  ) {
    return res.status(403).send("Invalid request.");
  }

  return next();
}

router.get("/", getPurchases);

router.get("/:id/proof", getPaymentProof);

router.post(
  "/:id/approve",
  verifyCsrf,
  approvePurchase
);

router.post(
  "/:id/reject",
  verifyCsrf,
  rejectPurchase
);

module.exports = router;