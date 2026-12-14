const mongoose = require("mongoose");
const HttpError = require("./httpError");

function isAllowedOrigin(origin, allowedOrigins = [], nodeEnv = "development") {
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;

  if (nodeEnv !== "production") {
    try {
      const parsed = new URL(origin);
      if (
        (parsed.protocol === "http:" || parsed.protocol === "https:") &&
        (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
      ) {
        return true;
      }
    } catch {
      return false;
    }
  }

  return false;
}

function assertObjectId(value, fieldName = "id") {
  if (typeof value !== "string" && !(value instanceof mongoose.Types.ObjectId)) {
    throw new HttpError(400, `Invalid ${fieldName}`);
  }
  const str = String(value).trim();
  if (!mongoose.isValidObjectId(str)) {
    throw new HttpError(400, `Invalid ${fieldName}`);
  }
  return str;
}

function validateSafeUrl(value, { allowEmpty = true, allowRelativeUploads = true } = {}) {
  const str = String(value || "").trim();
  if (!str) {
    if (allowEmpty) return "";
    throw new HttpError(400, "URL is required");
  }
  if (str.length > 2048) {
    throw new HttpError(400, "URL is too long");
  }
  if (allowRelativeUploads && /^\/uploads\/[a-zA-Z0-9._/-]+$/.test(str) && !str.includes("..")) {
    return str;
  }
  try {
    const parsed = new URL(str);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // fall through
  }
  throw new HttpError(400, "Invalid URL protocol; only http and https URLs are allowed");
}

function validateContinueUrl(value, allowedOrigins = [], nodeEnv = "development") {
  if (!value) return undefined;
  const safeUrl = validateSafeUrl(value, { allowEmpty: false, allowRelativeUploads: false });
  const origin = new URL(safeUrl).origin;
  if (!isAllowedOrigin(origin, allowedOrigins, nodeEnv)) {
    throw new HttpError(400, "Invalid redirect origin");
  }
  return safeUrl;
}

function clampString(value, maxLength, fieldName = "Field") {
  if (typeof value !== "string") {
    throw new HttpError(400, `${fieldName} must be a string`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new HttpError(400, `${fieldName} exceeds maximum length of ${maxLength} characters`);
  }
  return trimmed;
}

function createRateLimiter({
  windowMs = 60 * 1000,
  max = 100,
  keyGenerator = (req) => req.user?._id ? `user:${req.user._id}` : `ip:${req.ip || "unknown"}`,
  message = "Too many requests, please try again later."
} = {}) {
  const hits = new Map();

  // Periodic cleanup to avoid unbounded memory growth
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  }, Math.max(windowMs, 30_000));
  cleanupTimer.unref?.();

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const key = keyGenerator(req);
    let entry = hits.get(key);

    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;
    const remaining = Math.max(max - entry.count, 0);

    res.setHeader("X-RateLimit-Limit", String(max));
    res.setHeader("X-RateLimit-Remaining", String(remaining));
    res.setHeader("X-RateLimit-Reset", String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSeconds));
      return next(new HttpError(429, message));
    }

    return next();
  };
}

module.exports = {
  isAllowedOrigin,
  assertObjectId,
  validateSafeUrl,
  validateContinueUrl,
  clampString,
  createRateLimiter
};
