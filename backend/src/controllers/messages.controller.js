const asyncHandler = require("../utils/asyncHandler");
const HttpError = require("../utils/httpError");
const {
  createMessage,
  editMessage,
  deleteMessage,
  toggleReaction,
  markConversationSeen,
  searchMessages
} = require("../services/message.service");
const {
  MESSAGE_NEW,
  MESSAGE_EDITED,
  MESSAGE_DELETED,
  MESSAGE_REACTION,
  MESSAGE_SEEN
} = require("../constants/events");
const { emitToConversationParticipants } = require("../sockets");
const { assertObjectId, clampString } = require("../utils/security");

function getIo(req) {
  return req.app.get("io");
}

const sendMessage = asyncHandler(async (req, res) => {
  const payload = req.body || {};
  const conversationId = assertObjectId(payload.conversationId, "conversationId");
  const replyToId = payload.replyToId ? assertObjectId(payload.replyToId, "replyToId") : null;
  const text = clampString(String(payload.text || ""), 4000, "Message text");

  // Attachments must be uploaded via /api/uploads/*, never forged via JSON message body
  const message = await createMessage({
    conversationId,
    senderId: req.user._id,
    type: "text",
    text,
    attachments: [],
    replyToId,
    meta: {}
  });

  await emitToConversationParticipants(getIo(req), conversationId, MESSAGE_NEW, message);

  res.status(201).json({
    success: true,
    data: message
  });
});

const updateMessage = asyncHandler(async (req, res) => {
  const messageId = assertObjectId(req.params.messageId, "messageId");
  const text = clampString(req.body?.text, 4000, "Message text");

  const message = await editMessage({
    messageId,
    userId: req.user._id,
    text
  });

  await emitToConversationParticipants(getIo(req), String(message.conversation), MESSAGE_EDITED, message);

  res.json({
    success: true,
    data: message
  });
});

const removeMessage = asyncHandler(async (req, res) => {
  const messageId = assertObjectId(req.params.messageId, "messageId");
  const message = await deleteMessage({
    messageId,
    userId: req.user._id
  });

  await emitToConversationParticipants(getIo(req), String(message.conversation), MESSAGE_DELETED, message);

  res.json({
    success: true,
    data: message
  });
});

const reactToMessage = asyncHandler(async (req, res) => {
  const messageId = assertObjectId(req.params.messageId, "messageId");
  const emoji = clampString(String(req.body?.emoji || ""), 16, "Emoji");
  if (!emoji) throw new HttpError(400, "emoji is required");

  const message = await toggleReaction({
    messageId,
    userId: req.user._id,
    emoji
  });

  await emitToConversationParticipants(getIo(req), String(message.conversation), MESSAGE_REACTION, message);

  res.json({
    success: true,
    data: message
  });
});

const markSeen = asyncHandler(async (req, res) => {
  const conversationId = assertObjectId(req.body?.conversationId, "conversationId");
  const messageId = req.body?.messageId ? assertObjectId(req.body.messageId, "messageId") : null;

  const result = await markConversationSeen({
    conversationId,
    userId: req.user._id,
    messageId
  });

  await emitToConversationParticipants(getIo(req), conversationId, MESSAGE_SEEN, {
    conversationId,
    messageId,
    userId: String(req.user._id),
    modifiedCount: result.modifiedCount
  });

  res.json({
    success: true,
    data: result
  });
});

const search = asyncHandler(async (req, res) => {
  const conversationId = assertObjectId(req.query.conversationId, "conversationId");
  const q = clampString(String(req.query.q || ""), 100, "Search query");
  const messages = await searchMessages({
    conversationId,
    userId: req.user._id,
    query: q,
    limit: req.query.limit
  });

  res.json({
    success: true,
    data: messages
  });
});

module.exports = {
  sendMessage,
  updateMessage,
  removeMessage,
  reactToMessage,
  markSeen,
  search
};
