const asyncHandler = require("../utils/asyncHandler");
const HttpError = require("../utils/httpError");
const User = require("../models/User");
const { assertObjectId, clampString, validateSafeUrl } = require("../utils/security");

const USERNAME_REGEX = /^[a-z0-9._-]{3,30}$/;

const getMe = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    data: req.user
  });
});

const getUserById = asyncHandler(async (req, res) => {
  const userId = assertObjectId(req.params.userId, "userId");
  const user = await User.findById(userId).select(
    "displayName username avatarUrl bio statusMessage isOnline lastSeenAt emailVerified"
  );

  if (!user) throw new HttpError(404, "User not found");

  res.json({
    success: true,
    data: user
  });
});

const searchUsers = asyncHandler(async (req, res) => {
  const query = clampString(String(req.query.q || ""), 64, "Search query");
  if (!query) throw new HttpError(400, "Search query is required");

  const searchTerm = query.startsWith("@") ? query.slice(1) : query;
  if (!searchTerm) throw new HttpError(400, "Search query is required");
  const escaped = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(escaped, "i");

  const users = await User.find({
    _id: { $ne: req.user._id },
    "settings.discoverable": { $ne: false },
    $or: [
      { displayName: regex },
      { username: regex },
      { email: regex }
    ]
  })
    .limit(25)
    .select("displayName username avatarUrl isOnline lastSeenAt statusMessage");

  res.json({
    success: true,
    data: users
  });
});

const updateMe = asyncHandler(async (req, res) => {
  const payload = req.body || {};
  const updates = {};

  if (typeof payload.displayName === "string") {
    updates.displayName = clampString(payload.displayName, 60, "Display name");
  }
  if (typeof payload.avatarUrl === "string") {
    updates.avatarUrl = validateSafeUrl(payload.avatarUrl, { allowEmpty: true, allowRelativeUploads: true });
  }
  if (typeof payload.bio === "string") {
    updates.bio = clampString(payload.bio, 300, "Bio");
  }
  if (typeof payload.statusMessage === "string") {
    updates.statusMessage = clampString(payload.statusMessage, 120, "Status message");
  }

  // Strictly whitelist settings keys to prevent mass-assignment / prototype pollution
  if (typeof payload.settings === "object" && payload.settings !== null && !Array.isArray(payload.settings)) {
    const nextSettings = { ...(req.user.settings?.toObject?.() || req.user.settings || {}) };
    if (typeof payload.settings.readReceipts === "boolean") {
      nextSettings.readReceipts = payload.settings.readReceipts;
    }
    if (typeof payload.settings.typingIndicators === "boolean") {
      nextSettings.typingIndicators = payload.settings.typingIndicators;
    }
    if (typeof payload.settings.discoverable === "boolean") {
      nextSettings.discoverable = payload.settings.discoverable;
    }
    updates.settings = nextSettings;
  }

  if (payload.username !== undefined) {
    const normalized = clampString(payload.username, 30, "Username").toLowerCase();
    if (!USERNAME_REGEX.test(normalized)) {
      throw new HttpError(400, "Username must be 3-30 characters (letters, numbers, ., _, -)");
    }

    const taken = await User.findOne({
      username: normalized,
      _id: { $ne: req.user._id }
    }).select("_id");

    if (taken) {
      throw new HttpError(409, "This username is already taken. Please choose another.");
    }
    updates.username = normalized;
  }

  let user;
  try {
    user = await User.findByIdAndUpdate(req.user._id, { $set: updates }, {
      new: true,
      runValidators: true
    });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.username) {
      throw new HttpError(409, "This username is already taken. Please choose another.");
    }
    throw error;
  }

  res.json({
    success: true,
    message: "Profile updated",
    data: user
  });
});

module.exports = {
  getMe,
  getUserById,
  searchUsers,
  updateMe
};
