const express = require("express");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const { protect } = require("../middlewares/auth");
const controller = require("../controllers/uploads.controller");
const env = require("../config/env");
const HttpError = require("../utils/httpError");
const { createRateLimiter } = require("../utils/security");

const router = express.Router();

// Explicit allowlist: blocks image/svg+xml, text/html, and active script types to prevent stored XSS
const ALLOWED_MEDIA_MIME_TO_EXT = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/gif", ".gif"],
  ["image/webp", ".webp"],
  ["image/avif", ".avif"],
  ["video/mp4", ".mp4"],
  ["video/webm", ".webm"],
  ["video/quicktime", ".mov"],
  ["audio/mpeg", ".mp3"],
  ["audio/wav", ".wav"],
  ["audio/webm", ".webm"],
  ["audio/ogg", ".ogg"],
  ["audio/mp4", ".m4a"],
  ["application/pdf", ".pdf"],
  ["application/msword", ".doc"],
  ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".docx"],
  ["application/vnd.ms-excel", ".xls"],
  ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".xlsx"],
  ["text/plain", ".txt"],
  ["application/zip", ".zip"]
]);

const ALLOWED_VOICE_MIME_TO_EXT = new Map([
  ["audio/webm", ".webm"],
  ["audio/ogg", ".ogg"],
  ["audio/mpeg", ".mp3"],
  ["audio/wav", ".wav"],
  ["audio/mp4", ".m4a"]
]);

const BLOCKED_EXTENSIONS = new Set([
  ".svg",
  ".html",
  ".htm",
  ".xhtml",
  ".js",
  ".mjs",
  ".cjs",
  ".php",
  ".exe",
  ".bat",
  ".cmd",
  ".sh",
  ".ps1"
]);

function normalizeMime(mime = "") {
  return String(mime).split(";")[0].trim().toLowerCase();
}

function ensureDir(subDir) {
  const fullPath = path.join(env.absoluteUploadsDir, subDir);
  fs.mkdirSync(fullPath, { recursive: true });
  return fullPath;
}

function createStorage(subDir, mimeMap) {
  return multer.diskStorage({
    destination(req, file, cb) {
      cb(null, ensureDir(subDir));
    },
    filename(req, file, cb) {
      const mime = normalizeMime(file.mimetype);
      const ext = mimeMap.get(mime) || "";
      cb(null, `${crypto.randomUUID()}${ext}`);
    }
  });
}

function createFileFilter(mimeMap, errorMessage) {
  return function fileFilter(req, file, cb) {
    const mime = normalizeMime(file.mimetype);
    const originalExt = path.extname(file.originalname || "").toLowerCase();

    if (BLOCKED_EXTENSIONS.has(originalExt)) {
      return cb(new HttpError(400, "This file extension is not allowed for security reasons"));
    }

    if (mimeMap.has(mime)) {
      return cb(null, true);
    }

    return cb(new HttpError(400, errorMessage));
  };
}

const mediaUpload = multer({
  storage: createStorage("media", ALLOWED_MEDIA_MIME_TO_EXT),
  fileFilter: createFileFilter(ALLOWED_MEDIA_MIME_TO_EXT, "Unsupported file type"),
  limits: { fileSize: env.maxUploadBytes, files: 1 }
});

const voiceUpload = multer({
  storage: createStorage("voice_notes", ALLOWED_VOICE_MIME_TO_EXT),
  fileFilter: createFileFilter(ALLOWED_VOICE_MIME_TO_EXT, "Voice note must be a supported audio file"),
  limits: { fileSize: env.maxVoiceNoteBytes, files: 1 }
});

const uploadLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 25,
  message: "Too many uploads. Please wait a few minutes."
});

router.use(protect, uploadLimiter);

router.post("/media", mediaUpload.single("media"), controller.uploadMedia);
router.post("/voice-note", voiceUpload.single("voiceNote"), controller.uploadVoiceNote);

module.exports = router;
