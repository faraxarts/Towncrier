function isAuthenticated(req, res, next) {
  if (req.session && req.session.userId) {
    return next();
  }

  return res.status(401).json({
    message: "Unauthorized. Please login.",
  });
}

function requireAuthPage(req, res, next) {
  if (req.session && req.session.userId) {
    return next();
  }

  if (req.originalUrl.startsWith("/bookstore/")) {
    return res.redirect(303, "/bookstore");
  }

  return res.redirect(303, "/hub");
}

module.exports = {
  isAuthenticated,
  requireAuthPage,
};