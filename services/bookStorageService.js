const {
  cloudinary,
  uploadBuffer,
  deleteAsset,
} = require("./cloudinaryService");

const MAX_COVER_SIZE = 5 * 1024 * 1024;
const MAX_PDF_SIZE = 10 * 1024 * 1024;

function validateCover(file) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw new Error("Please provide a book cover.");
  }

  if (file.buffer.length > MAX_COVER_SIZE) {
    throw new Error("Book covers must not exceed 5 MB.");
  }

  const buffer = file.buffer;

  const isJpeg =
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff;

  const isPng =
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(
      Buffer.from([
        0x89, 0x50, 0x4e, 0x47,
        0x0d, 0x0a, 0x1a, 0x0a,
      ])
    );

  const isWebp =
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP";

  if (!isJpeg && !isPng && !isWebp) {
    throw new Error(
      "Book covers must be valid JPG, PNG or WebP images."
    );
  }
}

function validatePdf(file) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw new Error("Please provide a PDF publication.");
  }

  if (file.buffer.length > MAX_PDF_SIZE) {
    throw new Error("PDF publications must not exceed 10 MB.");
  }

  const signature = file.buffer
    .subarray(0, 5)
    .toString("ascii");

  if (signature !== "%PDF-") {
    throw new Error("The uploaded file is not a valid PDF.");
  }
}

async function uploadBookCover(file) {
  validateCover(file);

  const result = await uploadBuffer(file.buffer, {
    folder: "tcem/bookstore/covers",
    resourceType: "image",
    deliveryType: "upload",
    originalFilename: file.originalname,
  });

  return {
    url: result.url,
    publicId: result.publicId,
  };
}

async function uploadBookPdf(file) {
  validatePdf(file);

  const result = await uploadBuffer(file.buffer, {
    folder: "tcem/bookstore/publications",
    resourceType: "image",
    deliveryType: "authenticated",
    originalFilename: file.originalname,
  });

  if (result.format !== "pdf") {
    await deleteAsset(
      result.publicId,
      result.resourceType,
      result.deliveryType
    );

    throw new Error("Cloudinary did not recognise the PDF.");
  }

  return {
    publicId: result.publicId,
    resourceType: result.resourceType,
    deliveryType: result.deliveryType,
    originalName: file.originalname,
    bytes: result.bytes,
  };
}

async function deleteBookCover(cover) {
  if (!cover?.publicId) {
    return null;
  }

  return deleteAsset(
    cover.publicId,
    "image",
    "upload"
  );
}

async function deleteBookPdf(pdf) {
  if (!pdf?.publicId) {
    return null;
  }

  return deleteAsset(
    pdf.publicId,
    pdf.resourceType,
    pdf.deliveryType
  );
}

function createPrivatePdfUrl(pdf) {
  if (
    !pdf?.publicId ||
    pdf.deliveryType !== "authenticated"
  ) {
    throw new Error("Protected PDF is unavailable.");
  }

  return cloudinary.utils.private_download_url(
    pdf.publicId,
    "pdf",
    {
      resource_type: pdf.resourceType,
      type: "authenticated",
      expires_at: Math.floor(Date.now() / 1000) + 120,
      attachment: false,
    }
  );
}

module.exports = {
  uploadBookCover,
  uploadBookPdf,
  deleteBookCover,
  deleteBookPdf,
  createPrivatePdfUrl,
};