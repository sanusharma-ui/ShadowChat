const asyncHandler = require("../utils/asyncHandler");
const HttpError = require("../utils/httpError");
const env = require("../config/env");
const { getAuth } = require("../config/firebase");
const {
  sendMail,
  generateEmailVerificationLink,
  generatePasswordResetLink
} = require("../services/auth.service");
const { validateContinueUrl } = require("../utils/security");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const createSession = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    message: "Firebase token verified",
    data: {
      firebase: {
        uid: req.firebaseUser.uid,
        email: req.firebaseUser.email || "",
        emailVerified: Boolean(req.firebaseUser.email_verified),
        provider: req.firebaseUser.firebase?.sign_in_provider || "custom"
      },
      user: req.user
    }
  });
});

const me = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    data: req.user
  });
});

const logout = asyncHandler(async (req, res) => {
  await getAuth().revokeRefreshTokens(req.firebaseUser.uid);

  res.json({
    success: true,
    message: "All refresh tokens revoked. Client should sign out and refresh token state."
  });
});

const sendVerificationEmail = asyncHandler(async (req, res) => {
  if (!req.user.email) throw new HttpError(400, "Current user has no email");
  if (req.user.emailVerified) {
    return res.json({
      success: true,
      message: "Email is already verified"
    });
  }

  const continueUrl = validateContinueUrl(req.body?.continueUrl, env.clientOrigins, env.nodeEnv);
  const link = await generateEmailVerificationLink(req.user.email, continueUrl);

  const result = await sendMail({
    to: req.user.email,
    subject: "Verify your ShadowChat email",
    text: `Verify your ShadowChat account email: ${link}`,
    html: `<p>Verify your ShadowChat email by clicking the link below:</p><p><a href="${link}">Verify email</a></p>`
  });

  if (!result.sent) {
    console.warn("[Auth] SMTP not configured; verification email could not be delivered.");
  }

  res.json({
    success: true,
    message: result.sent
      ? "Verification email sent"
      : "Email delivery is not configured on this server.",
    data: { mailSent: Boolean(result.sent) }
  });
});

const forgotPassword = asyncHandler(async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  if (!email || !EMAIL_REGEX.test(email) || email.length > 254) {
    throw new HttpError(400, "A valid email address is required");
  }

  const continueUrl = validateContinueUrl(req.body?.continueUrl, env.clientOrigins, env.nodeEnv);

  // Never reveal whether an email exists and NEVER return resetLink in the HTTP response.
  try {
    const link = await generatePasswordResetLink(email, continueUrl);
    const result = await sendMail({
      to: email,
      subject: "Reset your ShadowChat password",
      text: `Reset your ShadowChat password: ${link}`,
      html: `<p>Reset your ShadowChat password using the link below:</p><p><a href="${link}">Reset password</a></p>`
    });

    if (!result.sent) {
      console.warn("[Auth] SMTP not configured; password reset email could not be delivered.");
    }
  } catch (error) {
    // Swallow user-not-found / lookup errors to prevent account enumeration
    if (error?.code !== "auth/user-not-found") {
      console.error("[Auth] Password reset error:", error?.message || error);
    }
  }

  res.json({
    success: true,
    message: "If an account exists for that email, a password reset link has been sent."
  });
});

module.exports = {
  createSession,
  me,
  logout,
  sendVerificationEmail,
  forgotPassword
};
