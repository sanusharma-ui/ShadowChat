const fs = require("fs");
const asyncHandler = require("../utils/asyncHandler");
const HttpError = require("../utils/httpError");
const { MESSAGE_NEW } = require("../constants/events");
const { createMessage } = require("../services/message.service");
const { toAttachment, detectMessageType } = require("../services/storage.service");
const { emitToConversationParticipants } = require("../sockets");
const { assertObjectId, clampString } = require("../utils/security");

function getIo(req) {
  return req.app.get("io");
}

async function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch {
    // ignore cleanup errors
  }
}

const uploadMedia = asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, "No file uploaded");

  try {
    const conversationId = assertObjectId(req.body?.conversationId, "conversationId");
    const caption = req.body?.caption ? clampString(String(req.body.caption), 1000, "Caption") : "";
    const replyToId = req.body?.replyToId ? assertObjectId(req.body.replyToId, "replyToId") : null;

    const attachment = toAttachment(req, req.file);
    const type = detectMessageType(req.file);

    const message = await createMessage({
      conversationId,
      senderId: req.user._id,
      type,
      text: caption,
      attachments: [attachment],
      replyToId
    });

    await emitToConversationParticipants(getIo(req), conversationId, MESSAGE_NEW, message);

    res.status(201).json({
      success: true,
      data: {
        message
      }
    });
  } catch (error) {
    await safeUnlink(req.file?.path);
    throw error;
  }
});

const uploadVoiceNote = asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, "No voice note uploaded");

  try {
    const conversationId = assertObjectId(req.body?.conversationId, "conversationId");
    const replyToId = req.body?.replyToId ? assertObjectId(req.body.replyToId, "replyToId") : null;

    const attachment = toAttachment(req, req.file);

    const message = await createMessage({
      conversationId,
      senderId: req.user._id,
      type: "voice",
      text: "",
      attachments: [attachment],
      replyToId
    });

    await emitToConversationParticipants(getIo(req), conversationId, MESSAGE_NEW, message);

    res.status(201).json({
      success: true,
      data: {
        message
      }
    });
  } catch (error) {
    await safeUnlink(req.file?.path);
    throw error;
  }
});

module.exports = {
  uploadMedia,
  uploadVoiceNote
};
