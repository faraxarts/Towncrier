const User = require("../models/user");

const restrictedAcademies = new Map([
  ["davidic-harp", "/academy#davidic-harp-coming-soon"],
  ["dbw-hub", "/academy#dbw-hub-coming-soon"],
]);

async function restrictDavidicHarpAccess(req, res, next, academySlug) {
  const normalizedSlug = String(academySlug || req.params.academySlug || "")
    .trim()
    .toLowerCase();

  const redirectPath = restrictedAcademies.get(normalizedSlug);
  if (!redirectPath) return next();

  try {
    const userId = req.session?.userId;
    if (!userId) return res.redirect(303, redirectPath);

    const user = await User.findById(userId).select("role").lean();
    if (user && user.role === "admin") {
      req.user = req.user || user;
      return next();
    }

    return res.redirect(303, redirectPath);
  } catch (error) {
    console.error("Academy access restriction error:", error);
    return next(error);
  }
}

module.exports = { restrictDavidicHarpAccess };
