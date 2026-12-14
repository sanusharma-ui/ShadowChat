const multer = require("multer");

function notFound(req, res) {
  res.status(404).json({
    success: false,
    message: "Route not found"
  });
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof multer.MulterError) {
    return res.status(400).json({
      success: false,
      message: err.message
    });
  }

  if (err && err.message === "Not allowed by CORS") {
    return res.status(403).json({
      success: false,
      message: "Origin not allowed"
    });
  }

  const isProd = process.env.NODE_ENV === "production";
  const statusCode = err.statusCode || 500;

  if (statusCode >= 500) {
    console.error("[ServerError]", err);
  }

  const payload = {
    success: false,
    message:
      statusCode >= 500 && isProd
        ? "Internal server error"
        : err.message || "Internal server error"
  };

  if (!isProd && err.details) payload.details = err.details;
  if (!isProd && err.stack) payload.stack = err.stack;

  return res.status(statusCode).json(payload);
}

module.exports = {
  notFound,
  errorHandler
};
