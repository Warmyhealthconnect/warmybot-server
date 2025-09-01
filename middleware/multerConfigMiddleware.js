const multer = require("multer");
const path = require("path");

// Storage config
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, "../uploads")); // safer than "./uploads"
  },
  filename: (req, file, cb) => {
    const uniqueName = "image_" + Date.now() + path.extname(file.originalname);
    cb(null, uniqueName);
  },
});

// File filter
const fileFilter = (req, file, cb) => {
  const allowed = ["image/jpeg", "image/jpg", "image/png", "image/svg+xml"];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    console.log("❌ Unsupported file:", file.mimetype);
    cb(null, false);
  }
};

// Middleware export
const multerMiddle = multer({ storage, fileFilter });

module.exports = multerMiddle;
