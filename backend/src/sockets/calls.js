// Call state belongs to the signaling server, not to the currently open chat room.
function createCallSignaling({ io, ensureParticipant, setTimer = setTimeout, clearTimer = clearTimeout }) {
  const calls = new Map();
  const busyUsers = new Map();
  const userRoom = (id) => `user:${id}`;

  function finish(call, reason, fromUserId) {
    clearTimer(call.timer);
    calls.delete(call.id);
    busyUsers.delete(call.callerId);
    busyUsers.delete(call.calleeId);
    for (const [recipient, peer] of [[call.callerId, call.calleeId], [call.calleeId, call.callerId]]) {
      io.to(userRoom(recipient)).emit("call:end", {
        callId: call.id, conversationId: call.conversationId, reason, fromUserId: peer, endedBy: fromUserId
      });
    }
  }

  return function registerCalls(socket) {
    const user = socket.data.user;
    const userId = String(user._id);
    // Socket.IO does not await async listeners. Serialize this socket's signals so
    // cancel cannot overtake an offer's database authorization check.
    let queue = Promise.resolve();
    function on(event, handler) {
      socket.on(event, (payload, ack) => {
        queue = queue.then(async () => {
          if (!socket.connected) throw new Error("Call connection closed");
          await handler(payload || {});
          if (typeof ack === "function") ack({ success: true });
        }).catch((error) => {
          if (typeof ack === "function") ack({ success: false, message: error.message });
        });
      });
    }

    function getCall(payload, allowUnansweredCallee = false) {
      const call = calls.get(payload.callId);
      if (!call || payload.conversationId !== call.conversationId) throw new Error("This call has already ended");
      const isCaller = userId === call.callerId;
      const isCallee = userId === call.calleeId;
      if ((!isCaller && !isCallee) || payload.targetUserId !== (isCaller ? call.calleeId : call.callerId)) {
        throw new Error("Invalid call participant");
      }
      if (isCaller ? socket.id !== call.callerSocketId :
        (call.calleeSocketId ? socket.id !== call.calleeSocketId : !allowUnansweredCallee)) {
        throw new Error("This call belongs to another device");
      }
      return call;
    }

    function relay(call, event, extra) {
      const target = userId === call.callerId
        ? call.calleeSocketId || userRoom(call.calleeId) : call.callerSocketId;
      io.to(target).emit(event, {
        callId: call.id, conversationId: call.conversationId, fromUserId: userId, ...extra
      });
    }

    on("call:offer", async (payload) => {
      const { callId, conversationId, targetUserId, callType, offer } = payload;
      if (typeof callId !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(callId) ||
        !["audio", "video"].includes(callType) || offer?.type !== "offer" || typeof offer.sdp !== "string") {
        throw new Error("Invalid call offer. Refresh the app and try again.");
      }
      const conversation = await ensureParticipant(conversationId, userId);
      if (conversation.type !== "direct" || targetUserId === userId ||
        !conversation.participants.some((entry) => String(entry.user) === targetUserId)) {
        throw new Error("Calls require another participant in a direct conversation");
      }
      if (!socket.connected) throw new Error("Call connection closed");
      if (busyUsers.has(userId) || busyUsers.has(targetUserId)) throw new Error("You or this person are already on a call.");
      if (calls.has(callId)) throw new Error("Call already exists");
      if (!io.sockets.adapter.rooms.get(userRoom(targetUserId))?.size) throw new Error("This person is offline. Try calling later.");
      const call = { id: callId, conversationId, callerId: userId, calleeId: targetUserId, callerSocketId: socket.id };
      calls.set(callId, call);
      busyUsers.set(userId, callId);
      busyUsers.set(targetUserId, callId);
      call.timer = setTimer(() => finish(call, "timeout", call.callerId), 60000);
      const from = { _id: userId, displayName: user.displayName, username: user.username, avatarUrl: user.avatarUrl };
      // A single complete offer removes the ring/offer ordering race.
      relay(call, "call:offer", { offer, callType, from });
    });

    on("call:answer", (payload) => {
      const call = getCall(payload, true);
      if (userId !== call.calleeId || call.calleeSocketId) throw new Error("Call already answered");
      if (payload.answer?.type !== "answer" || typeof payload.answer.sdp !== "string") throw new Error("Invalid call answer");
      call.calleeSocketId = socket.id;
      clearTimer(call.timer);
      relay(call, "call:answer", { answer: payload.answer });
      socket.to(userRoom(userId)).emit("call:end", {
        callId: call.id, conversationId: call.conversationId,
        fromUserId: call.callerId, reason: "answered_elsewhere"
      });
    });

    on("call:ice-candidate", (payload) => {
      const call = getCall(payload);
      if (!payload.candidate || typeof payload.candidate.candidate !== "string") throw new Error("Invalid ICE candidate");
      relay(call, "call:ice-candidate", { candidate: payload.candidate });
    });

    on("call:end", (payload) => {
      const call = getCall(payload, true);
      const reason = ["ended", "declined", "busy", "failed", "timeout"].includes(payload.reason) ? payload.reason : "ended";
      finish(call, reason, userId);
    });

    socket.on("disconnect", () => {
      const call = calls.get(busyUsers.get(userId));
      if (!call) return;
      const ownsCall = socket.id === call.callerSocketId || socket.id === call.calleeSocketId;
      const lastRingingDevice = userId === call.calleeId && !call.calleeSocketId &&
        !io.sockets.adapter.rooms.get(userRoom(userId))?.size;
      if (ownsCall || lastRingingDevice) finish(call, "disconnected", userId);
    });
  };
}

module.exports = { createCallSignaling };
