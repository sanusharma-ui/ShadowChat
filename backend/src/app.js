const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const path = require("path");
const routes = require("./routes");
const env = require("./config/env");
const { notFound, errorHandler } = require("./middlewares/errorHandler");
const { initializeFirebase } = require("./config/firebase");
const { ensureUploadsDir } = require("./services/storage.service");
const { createRateLimiter, isAllowedOrigin } = require("./utils/security");

const INLINE_SAFE_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".gif",
  ".webp",
  ".avif",
  ".mp4",
  ".webm",
  ".ogg",
  ".mp3",
  ".wav",
  ".m4a"
]);

function createApp() {
  initializeFirebase();
  ensureUploadsDir();

  const app = express();

  app.set("etag", false);
  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  app.use(
    cors({
      origin(origin, callback) {
        if (isAllowedOrigin(origin, env.clientOrigins, env.nodeEnv)) {
          return callback(null, true);
        }
        return callback(new Error("Not allowed by CORS"));
      },
      credentials: true
    })
  );

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" }
    })
  );

  app.use(morgan(env.nodeEnv === "production" ? "combined" : "dev"));
  app.use(express.json({ limit: "100kb" }));
  app.use(express.urlencoded({ extended: true, limit: "100kb" }));

  const globalApiLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 180,
    message: "Too many API requests. Please slow down."
  });

  app.use("/api", globalApiLimiter, (req, res, next) => {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
    res.set("Surrogate-Control", "no-store");
    next();
  });

  // Serve uploads with strict anti-XSS headers and forced download for non-media files
  app.use(
    "/uploads",
    express.static(path.join(process.cwd(), env.uploadsDir), {
      dotfiles: "deny",
      index: false,
      setHeaders(res, filePath) {
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
        const ext = path.extname(filePath).toLowerCase();
        if (!INLINE_SAFE_EXTENSIONS.has(ext)) {
          res.setHeader("Content-Disposition", "attachment");
        }
      }
    })
  );

  app.get("/api/health", (req, res) => {
    res.json({
      success: true,
      message: "ShadowChat backend is running",
      data: {
        uptimeSeconds: Math.floor(process.uptime())
      }
    });
  });

  app.use("/api", routes);

  app.get("/", (req, res) => {
    res.json({
      success: true,
      message: "Welcome to ShadowChat API",
      status: "Running"
    });
  });

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
