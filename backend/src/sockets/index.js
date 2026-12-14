const { Server } = require("socket.io");
const { createCallSignaling } = require("./calls");
const { getAuth } = require("../config/firebase");
const env = require("../config/env");
const { syncUserFromFirebase } = require("../services/auth.service");
const Conversation = require("../models/Conversation");
const User = require("../models/User");
const {
  MESSAGE_NEW,
  MESSAGE_EDITED,
  MESSAGE_DELETED,
  MESSAGE_REACTION,
  MESSAGE_SEEN,
  PRESENCE_UPDATE,
  TYPING_START,
  TYPING_STOP
} = require("../constants/events");
const {
  ensureParticipant,
  getConversationParticipants
} = require("../services/conversation.service");
const {
  createMessage,
  editMessage,
  deleteMessage,
  toggleReaction,
  markConversationSeen
} = require("../services/message.service");
const {
  assertObjectId,
  clampString,
  isAllowedOrigin
} = require("../utils/security");

function roomForUser(userId) {
  return `user:${userId}`;
}

function roomForConversation(conversationId) {
  return `conversation:${conversationId}`;
}

async function emitToConversationParticipants(io, conversationId, eventName, payload) {
  if (!io || !conversationId || !eventName) return;

  const participantIds = await getConversationParticipants(conversationId);
  let target = io.to(roomForConversation(conversationId));
  participantIds.forEach((participantId) => {
    target = target.to(roomForUser(participantId));
  });
  target.emit(eventName, payload);
}

async function getUserConversationIds(userId) {
  const conversations = await Conversation.find({
    "participants.user": userId
  }).select("_id");
  return conversations.map((item) => String(item._id));
}

function buildSocketError(message) {
  return {
    success: false,
    message: message || "Request failed"
  };
}

function createSocketThrottle(maxEvents, windowMs) {
  const timestamps = [];
  return function allow() {
    const now = Date.now();
    while (timestamps.length && timestamps[0] <= now - windowMs) {
      timestamps.shift();
    }
    if (timestamps.length >= maxEvents) return false;
    timestamps.push(now);
    return true;
  };
}

async function setupSocket(io, socket, registerCalls) {
  const user = socket.data.user;
  const userRoom = roomForUser(user._id);
  const allowMessageEvent = createSocketThrottle(30, 10_000);
  const allowTypingEvent = createSocketThrottle(40, 10_000);

  socket.join(userRoom);
  registerCalls(socket);

  const conversationIds = await getUserConversationIds(user._id);
  conversationIds.forEach((conversationId) => socket.join(roomForConversation(conversationId)));

  await User.findByIdAndUpdate(user._id, {
    $set: {
      isOnline: true,
      lastSeenAt: null
    }
  });

  const presencePayload = {
    userId: String(user._id),
    isOnline: true,
    lastSeenAt: null
  };

  conversationIds.forEach((conversationId) => {
    socket.to(roomForConversation(conversationId)).emit(PRESENCE_UPDATE, presencePayload);
  });

  socket.emit(PRESENCE_UPDATE, presencePayload);

  socket.on("conversation:join", async (payload = {}, ack) => {
    try {
      const conversationId = assertObjectId(payload?.conversationId, "conversationId");
      await ensureParticipant(conversationId, user._id);
      socket.join(roomForConversation(conversationId));
      if (typeof ack === "function") ack({ success: true, conversationId });
    } catch (error) {
      if (typeof ack === "function") ack(buildSocketError(error.message));
    }
  });

  socket.on("conversation:leave", (payload = {}, ack) => {
    try {
      const conversationId = assertObjectId(payload?.conversationId, "conversationId");
      socket.leave(roomForConversation(conversationId));
      if (typeof ack === "function") ack({ success: true, conversationId });
    } catch (error) {
      if (typeof ack === "function") ack(buildSocketError(error.message));
    }
  });

  socket.on(TYPING_START, async (payload = {}, ack) => {
    try {
      if (!allowTypingEvent()) {
        if (typeof ack === "function") ack(buildSocketError("Rate limit exceeded"));
        return;
      }
      const conversationId = assertObjectId(payload?.conversationId, "conversationId");
      await ensureParticipant(conversationId, user._id);
      socket.to(roomForConversation(conversationId)).emit(TYPING_START, {
        conversationId,
        user: {
          _id: String(user._id),
          displayName: user.displayName,
          username: user.username,
          avatarUrl: user.avatarUrl
        }
      });
      if (typeof ack === "function") ack({ success: true });
    } catch (error) {
      if (typeof ack === "function") ack(buildSocketError(error.message));
    }
  });

  socket.on(TYPING_STOP, async (payload = {}, ack) => {
    try {
      if (!allowTypingEvent()) {
        if (typeof ack === "function") ack(buildSocketError("Rate limit exceeded"));
        return;
      }
      const conversationId = assertObjectId(payload?.conversationId, "conversationId");
      await ensureParticipant(conversationId, user._id);
      socket.to(roomForConversation(conversationId)).emit(TYPING_STOP, {
        conversationId,
        userId: String(user._id)
      });
      if (typeof ack === "function") ack({ success: true });
    } catch (error) {
      if (typeof ack === "function") ack(buildSocketError(error.message));
    }
  });

  socket.on("message:send", async (payload = {}, ack) => {
    try {
      if (!allowMessageEvent()) {
        if (typeof ack === "function") ack(buildSocketError("You are sending messages too fast"));
        return;
      }
      const conversationId = assertObjectId(payload?.conversationId, "conversationId");
      const replyToId = payload?.replyToId ? assertObjectId(payload.replyToId, "replyToId") : null;
      const text = clampString(String(payload?.text || ""), 4000, "Message text");

      const message = await createMessage({
        conversationId,
        senderId: user._id,
        type: "text",
        text,
        attachments: [],
        replyToId,
        meta: {}
      });

      await emitToConversationParticipants(io, conversationId, MESSAGE_NEW, message);
      if (typeof ack === "function") ack({ success: true, data: message });
    } catch (error) {
      if (typeof ack === "function") ack(buildSocketError(error.message));
    }
  });

  socket.on("message:edit", async (payload = {}, ack) => {
    try {
      if (!allowMessageEvent()) {
        if (typeof ack === "function") ack(buildSocketError("Rate limit exceeded"));
        return;
      }
      const messageId = assertObjectId(payload?.messageId, "messageId");
      const text = clampString(payload?.text, 4000, "Message text");

      const message = await editMessage({
        messageId,
        userId: user._id,
        text
      });
      await emitToConversationParticipants(io, String(message.conversation), MESSAGE_EDITED, message);
      if (typeof ack === "function") ack({ success: true, data: message });
    } catch (error) {
      if (typeof ack === "function") ack(buildSocketError(error.message));
    }
  });

  socket.on("message:delete", async (payload = {}, ack) => {
    try {
      if (!allowMessageEvent()) {
        if (typeof ack === "function") ack(buildSocketError("Rate limit exceeded"));
        return;
      }
      const messageId = assertObjectId(payload?.messageId, "messageId");
      const message = await deleteMessage({
        messageId,
        userId: user._id
      });
      await emitToConversationParticipants(io, String(message.conversation), MESSAGE_DELETED, message);
      if (typeof ack === "function") ack({ success: true, data: message });
    } catch (error) {
      if (typeof ack === "function") ack(buildSocketError(error.message));
    }
  });

  socket.on("message:react", async (payload = {}, ack) => {
    try {
      if (!allowMessageEvent()) {
        if (typeof ack === "function") ack(buildSocketError("Rate limit exceeded"));
        return;
      }
      const messageId = assertObjectId(payload?.messageId, "messageId");
      const emoji = clampString(String(payload?.emoji || ""), 16, "Emoji");

      const message = await toggleReaction({
        messageId,
        userId: user._id,
        emoji
      });
      await emitToConversationParticipants(io, String(message.conversation), MESSAGE_REACTION, message);
      if (typeof ack === "function") ack({ success: true, data: message });
    } catch (error) {
      if (typeof ack === "function") ack(buildSocketError(error.message));
    }
  });

  socket.on("message:seen", async (payload = {}, ack) => {
    try {
      const conversationId = assertObjectId(payload?.conversationId, "conversationId");
      const messageId = payload?.messageId ? assertObjectId(payload.messageId, "messageId") : null;

      const result = await markConversationSeen({
        conversationId,
        userId: user._id,
        messageId
      });
      await emitToConversationParticipants(io, conversationId, MESSAGE_SEEN, {
        conversationId,
        messageId,
        userId: String(user._id),
        modifiedCount: result.modifiedCount
      });
      if (typeof ack === "function") ack({ success: true, data: result });
    } catch (error) {
      if (typeof ack === "function") ack(buildSocketError(error.message));
    }
  });

  socket.on("disconnect", async () => {
    try {
      setTimeout(async () => {
        const stillConnectedCount = io.sockets.adapter.rooms.get(userRoom)?.size || 0;
        if (stillConnectedCount === 0) {
          const lastSeenAt = new Date();
          await User.findByIdAndUpdate(user._id, {
            $set: {
              isOnline: false,
              lastSeenAt
            }
          });

          const presencePayload = {
            userId: String(user._id),
            isOnline: false,
            lastSeenAt: lastSeenAt.toISOString()
          };

          conversationIds.forEach((conversationId) => {
            socket.to(roomForConversation(conversationId)).emit(PRESENCE_UPDATE, presencePayload);
          });
        }
      }, 0);
    } catch (error) {
      console.error("Socket disconnect cleanup failed:", error.message);
    }
  });
}

function initSocketServer(httpServer) {
  const io = new Server(httpServer, {
    maxHttpBufferSize: 100 * 1024,
    cors: {
      origin(origin, callback) {
        if (isAllowedOrigin(origin, env.clientOrigins, env.nodeEnv)) {
          return callback(null, true);
        }
        return callback(new Error("Not allowed by CORS"));
      },
      methods: ["GET", "POST"],
      credentials: true
    }
  });

  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, "") ||
        "";

      if (!token) return next(new Error("Missing authentication token"));

      const decoded = await getAuth().verifyIdToken(token, env.checkRevokedTokens);
      const user = await syncUserFromFirebase(decoded);

      socket.data.firebaseUser = decoded;
      socket.data.user = user;
      return next();
    } catch {
      return next(new Error("Socket authentication failed"));
    }
  });

  const registerCalls = createCallSignaling({ io, ensureParticipant });

  io.on("connection", async (socket) => {
    try {
      await setupSocket(io, socket, registerCalls);
    } catch (error) {
      console.error("Socket setup failed:", error);
      socket.disconnect(true);
    }
  });

  return io;
}

module.exports = {
  initSocketServer,
  roomForUser,
  roomForConversation,
  emitToConversationParticipants
};
