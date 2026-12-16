const multer = require("multer");

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 2,
    fields: 15,
    fieldSize: 100 * 1024,
  },

  fileFilter(req, file, cb) {
    if (file.fieldname === "cover") {
      const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp",
      ];

      if (!allowedTypes.includes(file.mimetype)) {
        return cb(
          new Error("Cover must be a JPG, PNG or WebP image.")
        );
      }

      return cb(null, true);
    }

    if (file.fieldname === "pdf") {
      if (file.mimetype !== "application/pdf") {
        return cb(
          new Error("The publication must be a PDF file.")
        );
      }

      return cb(null, true);
    }

    return cb(new Error("Unexpected upload field."));
  },
});

const uploadFields = upload.fields([
  { name: "cover", maxCount: 1 },
  { name: "pdf", maxCount: 1 },
]);

function uploadBookFiles(req, res, next) {
  uploadFields(req, res, (error) => {
    if (!error) {
      return next();
    }

    const message =
      error.code === "LIMIT_FILE_SIZE"
        ? "Uploaded files must not exceed 10 MB."
        : error.message;

    return res.status(400).send(message);
  });
}

module.exports = {
  uploadBookFiles,
};