// Routes/routes.js
const express = require("express");
const router = express.Router();
const initialController = require("../Controllers/initialController");
const multerMiddle = require('../middleware/multerConfigMiddleware'); // your multer config

// ✅ Meta Webhook verification
router.get("/webhook", initialController.verifyWebhook);

// ✅ Main message receiver
router.post("/webhook", initialController.receiveMessage);

// ==========================
// Test Upload Route (for frontend testing)
// ==========================
router.post("/upload", multerMiddle.single("file"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: "No file uploaded or unsupported type" });
  }

  res.json({
    message: "✅ File uploaded successfully",
    filename: req.file.filename,
    path: req.file.path
  });
});

module.exports = router;
