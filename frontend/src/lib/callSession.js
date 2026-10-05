const END_MESSAGES = {
  declined: "Call declined.", busy: "This person is already on a call.",
  timeout: "Call timed out. Please try again.", disconnected: "Call ended because the connection was lost.",
  failed: "The call could not connect. Please try again.", answered_elsewhere: "Call answered on another device."
};

function mediaError(error) {
  if (["NotAllowedError", "SecurityError"].includes(error.name)) return "Allow microphone/camera access in your browser, then try again.";
  if (error.name === "NotFoundError") return "No microphone or camera was found. Check your connected devices.";
  if (error.name === "NotReadableError") return "Your microphone or camera is unavailable. Close other apps using it and try again.";
  return error.message || "The call could not connect.";
}

// One instance per signaling socket. Session identity guards every async continuation.
export class CallSession {
  constructor({ socket, getConfiguration, onChange, onError, onNotice = () => {},
    mediaDevices = globalThis.navigator?.mediaDevices,
    createPeer = (config) => new RTCPeerConnection(config),
    createStream = () => new MediaStream(),
    createId = () => globalThis.crypto.randomUUID(),
    setTimer = (...args) => globalThis.setTimeout(...args), clearTimer = (id) => globalThis.clearTimeout(id) }) {
    Object.assign(this, { socket, getConfiguration, onChange, onError, onNotice, mediaDevices,
      createPeer, createStream, createId, setTimer, clearTimer });
    this.current = null;
    this.disposed = false;
    this.listeners = {
      "call:offer": (payload) => this.receiveOffer(payload),
      "call:answer": (payload) => this.receiveAnswer(payload),
      "call:ice-candidate": (payload) => this.receiveIce(payload),
      "call:end": (payload) => {
        if (!this.matches(payload)) return;
        this.cleanup();
        if (END_MESSAGES[payload.reason]) this.onNotice(END_MESSAGES[payload.reason]);
      },
      disconnect: () => {
        if (this.current) {
          this.cleanup();
          this.onError("Call ended: connection lost. Wait for chat to reconnect and try again.");
        }
      }
    };
    for (const [event, listener] of Object.entries(this.listeners)) socket.on(event, listener);
  }

  publish() {
    const call = this.current;
    this.onChange({
      activeCall: call && call.phase !== "incoming" ? {
        id: call.id, type: call.type, label: call.label, status: call.status,
        muted: Boolean(call.muted), videoOff: Boolean(call.videoOff), cameraUnavailable: Boolean(call.cameraUnavailable),
        mediaReady: Boolean(call.localStream)
      } : null,
      incomingCall: call?.phase === "incoming" ? { ...call.incoming, offerReady: true } : null,
      localStream: call?.localStream || null,
      remoteStream: call?.remoteStream || null
    });
  }

  isCurrent(call) { return !this.disposed && this.current === call; }
  matches(payload) {
    const call = this.current;
    return call && payload?.callId === call.id && payload.conversationId === call.conversationId &&
      (payload.fromUserId || payload.userId) === call.targetUserId;
  }

  payload(call, extra = {}) {
    return { callId: call.id, conversationId: call.conversationId, targetUserId: call.targetUserId, ...extra };
  }

  signal(event, payload) {
    if (!this.socket.connected) return Promise.reject(new Error("Chat is reconnecting. Please try again once connected."));
    return new Promise((resolve, reject) => {
      this.socket.timeout(10000).emit(event, payload, (error, result) => {
        if (error) reject(new Error("Call signaling timed out. Please try again."));
        else if (!result?.success) reject(new Error(result?.message || "Could not connect the call."));
        else resolve(result);
      });
    });
  }

  deadline(call, ms, message) {
    this.clearTimer(call.timer);
    call.timer = this.setTimer(() => {
      if (this.isCurrent(call)) this.fail(call, new Error(message), "timeout");
    }, ms);
  }

  async prepare(call) {
    if (!this.mediaDevices?.getUserMedia) throw new Error("Calling requires HTTPS (or localhost) and a browser with microphone support.");
    const stream = await this.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: call.type === "video" ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" } : false
    });
    if (!this.isCurrent(call)) {
      stream.getTracks().forEach((track) => track.stop());
      return null;
    }
    call.localStream = stream;
    this.publish();
    const config = await this.getConfiguration();
    if (!this.isCurrent(call)) return null;
    const peer = this.createPeer(config);
    call.peer = peer;
    call.remoteStream = this.createStream();
    stream.getTracks().forEach((track) => {
      peer.addTrack(track, stream);
      track.onended = () => {
        if (!this.isCurrent(call)) return;
        if (track.kind === "video") {
          call.videoOff = true;
          call.cameraUnavailable = true;
          this.publish();
          this.onNotice("Camera disconnected. The call can continue with audio.");
        } else {
          this.fail(call, new Error("Microphone disconnected. Reconnect it and call again."));
        }
      };
    });
    peer.ontrack = ({ track }) => {
      if (!this.isCurrent(call) || !track) return;
      const tracks = call.remoteStream.getTracks();
      if (!tracks.some((item) => item.id === track.id)) {
        call.remoteStream = this.createStream();
        [...tracks, track].forEach((item) => call.remoteStream.addTrack(item));
      }
      this.publish();
    };
    peer.onicecandidate = ({ candidate }) => {
      if (!this.isCurrent(call) || !candidate) return;
      if (!call.signaled) call.outgoingIce.push(candidate);
      else this.sendIce(call, candidate);
    };
    peer.onconnectionstatechange = () => {
      if (!this.isCurrent(call)) return;
      if (peer.connectionState === "connected") {
        this.clearTimer(call.timer);
        call.status = "Connected";
      } else if (peer.connectionState === "disconnected") {
        call.status = "Reconnecting";
        this.deadline(call, 15000, "Call connection lost. Please check your network and try again.");
      } else if (["failed", "closed"].includes(peer.connectionState)) {
        this.fail(call, new Error("Could not connect audio/video on this network. Try another network or check the call relay configuration."));
        return;
      }
      this.publish();
    };
    return peer;
  }

  sendIce(call, candidate) {
    this.signal("call:ice-candidate", this.payload(call, { candidate: candidate.toJSON?.() || candidate }))
      .catch((error) => this.fail(call, error));
  }

  flushOutgoing(call) {
    call.signaled = true;
    for (const candidate of call.outgoingIce.splice(0)) this.sendIce(call, candidate);
  }

  async flushIncoming(call) {
    // Serialize with candidates arriving while the remote description is being installed.
    call.iceChain = (call.iceChain || Promise.resolve()).then(async () => {
      while (this.isCurrent(call) && call.peer?.remoteDescription && call.incomingIce.length) {
        await call.peer.addIceCandidate(call.incomingIce.shift());
      }
    });
    return call.iceChain;
  }

  async start({ conversationId, targetUserId, type, label }) {
    if (this.current || this.disposed) return;
    if (!this.socket.connected) { this.onError("Wait for chat to reconnect before calling."); return; }
    if (!this.mediaDevices?.getUserMedia) {
      this.onError("Calling requires HTTPS (or localhost) and a browser with microphone support.");
      return;
    }
    const call = { id: this.createId(), conversationId, targetUserId, type, label,
      phase: "outgoing", status: "Requesting microphone/camera", incomingIce: [], outgoingIce: [] };
    this.current = call;
    this.publish();
    this.deadline(call, 60000, "Call setup timed out. Check microphone/camera permissions and try again.");
    try {
      const peer = await this.prepare(call);
      if (!peer || !this.isCurrent(call)) return;
      const offer = await peer.createOffer();
      if (!this.isCurrent(call)) return;
      await peer.setLocalDescription(offer);
      if (!this.isCurrent(call)) return;
      call.status = "Ringing";
      this.publish();
      call.offerSent = true;
      await this.signal("call:offer", this.payload(call, { offer: peer.localDescription, callType: type }));
      if (!this.isCurrent(call)) return;
      this.flushOutgoing(call);
      if (call.phase === "outgoing") this.deadline(call, 60000, "No answer. Please try again later.");
    } catch (error) { this.fail(call, error); }
  }

  receiveOffer(payload) {
    if (!payload?.callId || !payload.offer || this.disposed) return;
    if (this.current) {
      if (!this.matches(payload) && this.socket.connected) {
        this.socket.emit("call:end", { ...payload, targetUserId: payload.fromUserId, reason: "busy" });
      }
      return;
    }
    const call = { id: payload.callId, conversationId: payload.conversationId, targetUserId: payload.fromUserId,
      type: payload.callType, label: payload.from?.displayName || payload.from?.username || "Call",
      phase: "incoming", incoming: payload, incomingIce: [], outgoingIce: [] };
    this.current = call;
    this.publish();
    this.deadline(call, 60000, "Missed call.");
  }

  async accept() {
    const call = this.current;
    if (!call || call.phase !== "incoming") return;
    call.phase = "connecting";
    call.status = "Requesting microphone/camera";
    this.publish();
    this.deadline(call, 60000, "Call setup timed out. Please try again.");
    try {
      const peer = await this.prepare(call);
      if (!peer || !this.isCurrent(call)) return;
      await peer.setRemoteDescription(call.incoming.offer);
      if (!this.isCurrent(call)) return;
      await this.flushIncoming(call);
      if (!this.isCurrent(call)) return;
      const answer = await peer.createAnswer();
      if (!this.isCurrent(call)) return;
      await peer.setLocalDescription(answer);
      if (!this.isCurrent(call)) return;
      await this.signal("call:answer", this.payload(call, { answer: peer.localDescription }));
      if (!this.isCurrent(call)) return;
      this.flushOutgoing(call);
      if (peer.connectionState !== "connected") {
        call.status = "Connecting";
        this.deadline(call, 30000, "Audio/video connection timed out. Check your network and call relay configuration.");
      }
      this.publish();
    } catch (error) { this.fail(call, error); }
  }

  async receiveAnswer(payload) {
    if (!this.matches(payload)) return;
    const call = this.current;
    if (call.phase !== "outgoing" || !call.peer) return;
    call.phase = "connecting";
    call.status = "Connecting";
    this.publish();
    this.deadline(call, 30000, "Audio/video connection timed out. Check your network and call relay configuration.");
    try {
      await call.peer.setRemoteDescription(payload.answer);
      if (this.isCurrent(call)) await this.flushIncoming(call);
    } catch (error) { this.fail(call, error); }
  }

  async receiveIce(payload) {
    if (!this.matches(payload) || !payload.candidate) return;
    const call = this.current;
    if (call.incomingIce.length >= 256) return;
    call.incomingIce.push(payload.candidate);
    try { if (call.peer?.remoteDescription) await this.flushIncoming(call); }
    catch (error) { this.fail(call, error); }
  }

  toggle(kind) {
    const call = this.current;
    const tracks = call?.localStream?.getTracks().filter((track) => track.kind === kind && track.readyState !== "ended") || [];
    if (!tracks.length) return;
    const enabled = !tracks[0].enabled;
    tracks.forEach((track) => { track.enabled = enabled; });
    call[kind === "audio" ? "muted" : "videoOff"] = !enabled;
    this.publish();
  }

  fail(call, error, reason = "failed") {
    if (!this.isCurrent(call)) return;
    this.end(reason);
    this.onError(mediaError(error));
  }

  end(reason = "ended") {
    const call = this.current;
    if (!call) return;
    if (this.socket.connected && (call.offerSent || call.incoming)) {
      this.socket.emit("call:end", this.payload(call, { reason }));
    }
    this.cleanup();
  }

  cleanup() {
    const call = this.current;
    this.current = null;
    if (call) {
      this.clearTimer(call.timer);
      if (call.peer) {
        call.peer.ontrack = call.peer.onicecandidate = call.peer.onconnectionstatechange = null;
        call.peer.close();
      }
      for (const stream of [call.localStream, call.remoteStream]) {
        stream?.getTracks().forEach((track) => { track.onended = null; track.stop(); });
      }
    }
    if (!this.disposed) this.publish();
  }

  dispose() {
    this.end();
    this.disposed = true;
    for (const [event, listener] of Object.entries(this.listeners)) this.socket.off(event, listener);
  }
}
