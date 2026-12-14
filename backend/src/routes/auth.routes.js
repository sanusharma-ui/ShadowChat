const express = require("express");
const { protect } = require("../middlewares/auth");
const authController = require("../controllers/auth.controller");
const { createRateLimiter } = require("../utils/security");

const router = express.Router();

const strictAuthLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyGenerator: (req) => `auth:${req.ip || "unknown"}`,
  message: "Too many authentication requests. Please try again in 15 minutes."
});

router.post("/session", protect, authController.createSession);
router.get("/me", protect, authController.me);
router.post("/logout", protect, authController.logout);
router.post("/send-verification-email", strictAuthLimiter, protect, authController.sendVerificationEmail);
router.post("/forgot-password", strictAuthLimiter, authController.forgotPassword);

module.exports = router;
