import test from "node:test";
import assert from "node:assert/strict";
import { CallSession } from "../src/lib/callSession.js";

const flush = () => new Promise((resolve) => setImmediate(resolve));
function track(kind) { return { id: kind, kind, enabled: true, stop() { this.stopped = true; } }; }
function stream(tracks = []) { return { getTracks: () => [...tracks], addTrack: (item) => tracks.push(item) }; }
function fixture(options = {}) {
  const listeners = {};
  const emitted = [];
  const timers = new Map();
  const errors = [];
  const notices = [];
  const snapshots = [];
  const local = stream([track("audio"), track("video")]);
  const peer = {
    connectionState: "new", candidates: [],
    addTrack() {}, close() { this.closed = true; },
    async createOffer() { return { type: "offer", sdp: "offer" }; },
    async createAnswer() { return { type: "answer", sdp: "answer" }; },
    async setLocalDescription(value) { this.localDescription = value; },
    async setRemoteDescription(value) { this.remoteDescription = value; },
    async addIceCandidate(value) { this.candidates.push(value); }
  };
  const socket = {
    connected: true, on(event, fn) { listeners[event] = fn; }, off(event) { delete listeners[event]; },
    timeout() { return this; },
    emit(event, payload, ack) { emitted.push({ event, payload }); ack?.(null, { success: true }); }
  };
  const session = new CallSession({ socket, getConfiguration: async () => ({ iceServers: [] }),
    onChange: (value) => snapshots.push(value), onError: (value) => errors.push(value), onNotice: (value) => notices.push(value),
    mediaDevices: { getUserMedia: async () => local }, createPeer: () => peer, createStream: () => stream(),
    createId: () => "test-call-123456789", setTimer(fn, ms) { timers.set(fn, ms); return fn; },
    clearTimer: (id) => timers.delete(id), ...options });
  return { session, listeners, emitted, errors, notices, snapshots, peer, socket, local, timers };
}
const outgoing = { conversationId: "conversation", targetUserId: "bob", type: "video", label: "Bob" };
const signal = { callId: "test-call-123456789", conversationId: "conversation", fromUserId: "bob" };
const offer = { ...signal, callType: "video", offer: { type: "offer", sdp: "offer" }, from: { displayName: "Bob" } };

test("double start is locked before microphone permission resolves; cancelled media is stopped", async () => {
  let resolveMedia;
  let requests = 0;
  const f = fixture({ mediaDevices: { getUserMedia: () => { requests++; return new Promise((r) => { resolveMedia = r; }); } } });
  const pending = f.session.start(outgoing);
  await f.session.start(outgoing);
  assert.equal(requests, 1);
  f.session.end();
  resolveMedia(f.local);
  await pending;
  assert.ok(f.local.getTracks().every((item) => item.stopped));
  assert.equal(f.emitted.length, 0);
  assert.equal(f.session.current, null);
});

test("incoming ICE waits for remote description; stale and foreign signals cannot end or alter a call", async () => {
  const f = fixture();
  await f.session.start(outgoing);
  await f.listeners["call:ice-candidate"]({ ...signal, candidate: { candidate: "early" } });
  await f.listeners["call:ice-candidate"]({ ...signal, callId: "old", candidate: { candidate: "wrong" } });
  f.listeners["call:end"]({ ...signal, conversationId: "other" });
  assert.ok(f.session.current);
  assert.equal(f.peer.candidates.length, 0);
  await f.listeners["call:answer"]({ ...signal, answer: { type: "answer", sdp: "answer" } });
  assert.deepEqual(f.peer.candidates, [{ candidate: "early" }]);
  assert.equal(f.snapshots.at(-1).activeCall.status, "Connecting");
  f.session.dispose();
});

test("accept immediately closes the modal, prevents double accept, and never claims connected early", async () => {
  const f = fixture();
  f.listeners["call:offer"](offer);
  const pending = f.session.accept();
  await f.session.accept();
  await pending;
  assert.equal(f.emitted.filter((entry) => entry.event === "call:answer").length, 1);
  assert.equal(f.snapshots.at(-1).incomingCall, null);
  assert.equal(f.snapshots.at(-1).activeCall.status, "Connecting");
  f.peer.connectionState = "connected";
  f.peer.onconnectionstatechange();
  assert.equal(f.snapshots.at(-1).activeCall.status, "Connected");
  assert.equal(f.timers.size, 0);
  f.session.dispose();
});

test("cancel while accepting prevents late answer and releases newly granted media", async () => {
  let resolveMedia;
  const f = fixture({ mediaDevices: { getUserMedia: () => new Promise((r) => { resolveMedia = r; }) } });
  f.listeners["call:offer"](offer);
  const pending = f.session.accept();
  f.listeners["call:end"]({ ...signal });
  resolveMedia(f.local);
  await pending;
  assert.ok(f.local.getTracks().every((item) => item.stopped));
  assert.equal(f.emitted.filter((entry) => entry.event === "call:answer").length, 0);
});

test("remote audio arriving after video triggers a new stream snapshot", async () => {
  const f = fixture();
  await f.session.start(outgoing);
  f.peer.ontrack({ track: track("video") });
  const first = f.snapshots.at(-1).remoteStream;
  f.peer.ontrack({ track: track("audio") });
  const second = f.snapshots.at(-1).remoteStream;
  assert.notEqual(first, second);
  assert.deepEqual(second.getTracks().map((item) => item.kind), ["video", "audio"]);
  f.session.dispose();
});

test("mute and camera controls update every track and the displayed state", async () => {
  const f = fixture();
  await f.session.start(outgoing);
  f.session.toggle("audio");
  f.session.toggle("video");
  assert.equal(f.snapshots.at(-1).activeCall.muted, true);
  assert.equal(f.snapshots.at(-1).activeCall.videoOff, true);
  assert.ok(f.local.getTracks().every((item) => !item.enabled));
  f.session.dispose();
  assert.ok(f.local.getTracks().every((item) => item.stopped));
  assert.equal(f.peer.closed, true);
  assert.equal(Object.keys(f.listeners).length, 0);
});

test("permission denied notifies the caller and cleans the incoming call", async () => {
  const f = fixture({ mediaDevices: { async getUserMedia() { throw Object.assign(new Error("denied"), { name: "NotAllowedError" }); } } });
  f.listeners["call:offer"](offer);
  await f.session.accept();
  assert.match(f.errors[0], /Allow microphone/);
  assert.equal(f.emitted.at(-1).event, "call:end");
  assert.equal(f.session.current, null);
});

test("temporary disconnection recovers but failure and signaling disconnect release devices", async () => {
  const f = fixture();
  await f.session.start(outgoing);
  f.peer.connectionState = "disconnected";
  f.peer.onconnectionstatechange();
  assert.equal(f.snapshots.at(-1).activeCall.status, "Reconnecting");
  f.peer.connectionState = "connected";
  f.peer.onconnectionstatechange();
  assert.equal(f.timers.size, 0);
  f.listeners.disconnect();
  assert.equal(f.session.current, null);
  assert.ok(f.local.getTracks().every((item) => item.stopped));
  assert.match(f.errors[0], /connection lost/);
});

test("failed connection terminates instead of remaining stuck reconnecting", async () => {
  const f = fixture();
  await f.session.start(outgoing);
  f.peer.connectionState = "failed";
  f.peer.onconnectionstatechange();
  assert.equal(f.session.current, null);
  assert.equal(f.emitted.at(-1).payload.reason, "failed");
});

test("server rejection and no-answer timeout clean up media", async () => {
  const f = fixture();
  f.socket.emit = (event, payload, ack) => ack?.(null, { success: false, message: "This person is offline" });
  await f.session.start(outgoing);
  assert.match(f.errors[0], /offline/);
  assert.ok(f.local.getTracks().every((item) => item.stopped));
  const g = fixture();
  await g.session.start(outgoing);
  [...g.timers.keys()][0]();
  assert.equal(g.session.current, null);
  assert.match(g.errors[0], /No answer/);
});

test("ICE produced during offer creation is sent only after the offer is acknowledged", async () => {
  const f = fixture();
  f.peer.setLocalDescription = async (value) => {
    f.peer.localDescription = value;
    f.peer.onicecandidate({ candidate: { candidate: "early-local" } });
  };
  await f.session.start(outgoing);
  await flush();
  assert.deepEqual(f.emitted.map((entry) => entry.event), ["call:offer", "call:ice-candidate"]);
  f.session.dispose();
});

test("late async work from a cancelled call cannot fail a newer call", async () => {
  let rejectMedia;
  const f = fixture({ mediaDevices: { getUserMedia: () => new Promise((_, reject) => { rejectMedia = reject; }) } });
  const pending = f.session.start(outgoing);
  f.session.end();
  f.listeners["call:offer"](offer);
  rejectMedia(new Error("old call error"));
  await pending;
  assert.equal(f.session.current.phase, "incoming");
  assert.deepEqual(f.errors, []);
  f.session.dispose();
});

test("camera loss preserves audio; microphone loss ends the call with a specific error", async () => {
  const f = fixture();
  await f.session.start(outgoing);
  f.local.getTracks().find((item) => item.kind === "video").onended();
  assert.ok(f.session.current);
  assert.equal(f.snapshots.at(-1).activeCall.cameraUnavailable, true);
  assert.equal(f.snapshots.at(-1).activeCall.videoOff, true);
  assert.match(f.notices.at(-1), /continue with audio/);
  f.local.getTracks().find((item) => item.kind === "audio").onended();
  assert.equal(f.session.current, null);
  assert.match(f.errors.at(-1), /Microphone disconnected/);
});

test("unsupported or insecure browsers show an error before requesting a call id", async () => {
  const f = fixture({ mediaDevices: null, createId() { throw new Error("crypto unavailable"); } });
  await f.session.start(outgoing);
  assert.match(f.errors.at(-1), /HTTPS/);
  assert.equal(f.session.current, null);
});
