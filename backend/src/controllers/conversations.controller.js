const asyncHandler = require("../utils/asyncHandler");
const HttpError = require("../utils/httpError");
const Conversation = require("../models/Conversation");
const {
  createOrGetDirectConversation,
  createGroupConversation,
  ensureParticipant,
  ensureAdmin,
  getConversationMessages
} = require("../services/conversation.service");
const { assertObjectId, clampString, validateSafeUrl } = require("../utils/security");

const PUBLIC_PARTICIPANT_FIELDS = "displayName username avatarUrl isOnline lastSeenAt statusMessage";

const listConversations = asyncHandler(async (req, res) => {
  const conversations = await Conversation.find({
    "participants.user": req.user._id
  })
    .sort({ updatedAt: -1 })
    .populate("participants.user", PUBLIC_PARTICIPANT_FIELDS)
    .populate("createdBy", "displayName username avatarUrl");

  res.json({
    success: true,
    data: conversations
  });
});

const createDirectConversation = asyncHandler(async (req, res) => {
  const targetUserId = assertObjectId(req.body?.targetUserId, "targetUserId");
  const conversation = await createOrGetDirectConversation(req.user._id, targetUserId);

  res.status(201).json({
    success: true,
    data: conversation
  });
});

const createGroup = asyncHandler(async (req, res) => {
  const { title, participantIds = [], description = "" } = req.body || {};
  const cleanTitle = clampString(String(title || ""), 80, "Group title");
  const cleanDescription = clampString(String(description || ""), 300, "Group description");

  if (!Array.isArray(participantIds)) {
    throw new HttpError(400, "participantIds must be an array");
  }
  const validatedIds = participantIds.slice(0, 100).map((id) => assertObjectId(id, "participantId"));

  const conversation = await createGroupConversation(req.user._id, cleanTitle, validatedIds, cleanDescription);

  res.status(201).json({
    success: true,
    data: conversation
  });
});

const getConversation = asyncHandler(async (req, res) => {
  const conversationId = assertObjectId(req.params.conversationId, "conversationId");
  const conversation = await ensureParticipant(conversationId, req.user._id);

  const populated = await Conversation.findById(conversation._id)
    .populate("participants.user", PUBLIC_PARTICIPANT_FIELDS)
    .populate("createdBy", "displayName username avatarUrl");

  res.json({
    success: true,
    data: populated
  });
});

const updateConversation = asyncHandler(async (req, res) => {
  const conversationId = assertObjectId(req.params.conversationId, "conversationId");
  const conversation = await ensureAdmin(conversationId, req.user._id);

  if (conversation.type !== "group") {
    throw new HttpError(400, "Only group conversations can be updated");
  }

  const payload = req.body || {};
  if (typeof payload.title === "string") {
    const cleanTitle = clampString(payload.title, 80, "Group title");
    if (!cleanTitle) throw new HttpError(400, "Group title cannot be empty");
    conversation.title = cleanTitle;
  }
  if (typeof payload.description === "string") {
    conversation.description = clampString(payload.description, 300, "Group description");
  }
  if (typeof payload.avatarUrl === "string") {
    conversation.avatarUrl = validateSafeUrl(payload.avatarUrl, { allowEmpty: true, allowRelativeUploads: true });
  }

  await conversation.save();
  await conversation.populate("participants.user", PUBLIC_PARTICIPANT_FIELDS);

  res.json({
    success: true,
    message: "Conversation updated",
    data: conversation
  });
});

const addParticipants = asyncHandler(async (req, res) => {
  const conversationId = assertObjectId(req.params.conversationId, "conversationId");
  const conversation = await ensureAdmin(conversationId, req.user._id);
  if (conversation.type !== "group") throw new HttpError(400, "Only group conversations support adding participants");

  const rawIds = Array.isArray(req.body?.userIds) ? req.body.userIds : [];
  if (!rawIds.length) throw new HttpError(400, "userIds are required");

  const userIds = rawIds.slice(0, 50).map((id) => assertObjectId(id, "userId"));
  const existingIds = new Set(conversation.participants.map((item) => String(item.user)));
  userIds.forEach((userId) => {
    if (!existingIds.has(userId)) {
      conversation.participants.push({ user: userId, role: "member" });
    }
  });

  await conversation.save();
  await conversation.populate("participants.user", PUBLIC_PARTICIPANT_FIELDS);

  res.json({
    success: true,
    data: conversation
  });
});

const removeParticipant = asyncHandler(async (req, res) => {
  const conversationId = assertObjectId(req.params.conversationId, "conversationId");
  const userId = assertObjectId(req.params.userId, "userId");
  const conversation = await ensureAdmin(conversationId, req.user._id);
  if (conversation.type !== "group") throw new HttpError(400, "Only group conversations support removing participants");

  conversation.participants = conversation.participants.filter((item) => String(item.user) !== userId);

  if (conversation.participants.length < 2) {
    throw new HttpError(400, "Conversation must keep at least 2 participants");
  }

  await conversation.save();
  await conversation.populate("participants.user", PUBLIC_PARTICIPANT_FIELDS);

  res.json({
    success: true,
    data: conversation
  });
});

const setAdminRole = asyncHandler(async (req, res) => {
  const conversationId = assertObjectId(req.params.conversationId, "conversationId");
  const conversation = await ensureAdmin(conversationId, req.user._id);
  if (conversation.type !== "group") throw new HttpError(400, "Only group conversations support admin roles");

  const userId = assertObjectId(req.body?.userId, "userId");
  const makeAdmin = Boolean(req.body?.makeAdmin);

  const participant = conversation.participants.find((item) => String(item.user) === userId);
  if (!participant) throw new HttpError(404, "Participant not found");

  participant.role = makeAdmin ? "admin" : "member";
  await conversation.save();
  await conversation.populate("participants.user", PUBLIC_PARTICIPANT_FIELDS);

  res.json({
    success: true,
    data: conversation
  });
});

const getMessages = asyncHandler(async (req, res) => {
  const conversationId = assertObjectId(req.params.conversationId, "conversationId");
  const messages = await getConversationMessages(conversationId, req.user._id, {
    limit: req.query.limit,
    before: req.query.before
  });

  res.json({
    success: true,
    data: messages
  });
});

module.exports = {
  listConversations,
  createDirectConversation,
  createGroup,
  getConversation,
  updateConversation,
  addParticipants,
  removeParticipant,
  setAdminRole,
  getMessages
};
