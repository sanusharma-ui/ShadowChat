const test = require("node:test");
const assert = require("node:assert/strict");
const { createCallSignaling } = require("../src/sockets/calls");
const { getIceConfiguration } = require("../src/services/call.service");

function fixture(ensureParticipant = async () => ({ type: "direct", participants: [{ user: "alice" }, { user: "bob" }] })) {
  const emitted = [];
  const rooms = new Map([["user:alice", new Set(["a"])], ["user:bob", new Set(["b", "b2"])]]);
  const timers = new Set();
  const io = { sockets: { adapter: { rooms } }, to(target) {
    return { emit(event, payload) { emitted.push({ target, event, payload }); } };
  } };
  const register = createCallSignaling({ io, ensureParticipant, setTimer(fn) { timers.add(fn); return fn; }, clearTimer(fn) { timers.delete(fn); } });
  function socket(id, userId) {
    const handlers = {};
    const value = { id, connected: true, data: { user: { _id: userId } },
      on(event, handler) { handlers[event] = handler; }, to: io.to,
      send(event, payload) { return new Promise((resolve) => handlers[event](payload, resolve)); },
      disconnect() { value.connected = false; rooms.get(`user:${userId}`)?.delete(id); handlers.disconnect(); }
    };
    register(value);
    return value;
  }
  return { alice: socket("a", "alice"), bob: socket("b", "bob"), bob2: socket("b2", "bob"),
    outsider: socket("x", "outsider"), emitted, timers, rooms };
}
const offer = { callId: "test-call-123456789", conversationId: "chat", targetUserId: "bob", callType: "audio", offer: { type: "offer", sdp: "sdp" } };
const reply = { ...offer, targetUserId: "alice", answer: { type: "answer", sdp: "answer" } };

test("offer, answer and ICE reach the owning devices; other tabs close their ringing panel", async () => {
  const f = fixture();
  assert.equal((await f.alice.send("call:offer", offer)).success, true);
  assert.equal(f.emitted[0].target, "user:bob");
  assert.equal(f.emitted[0].payload.fromUserId, "alice");
  assert.equal((await f.bob.send("call:answer", reply)).success, true);
  assert.ok(f.emitted.some((item) => item.target === "a" && item.event === "call:answer"));
  assert.ok(f.emitted.some((item) => item.payload.reason === "answered_elsewhere"));
  assert.equal((await f.bob2.send("call:answer", reply)).success, false);
  assert.equal((await f.bob2.send("call:end", reply)).success, false);
  await f.alice.send("call:ice-candidate", { ...offer, candidate: { candidate: "ice" } });
  assert.equal(f.emitted.at(-1).target, "b");
});

test("stale calls and unrelated users cannot terminate an active call", async () => {
  const f = fixture();
  await f.alice.send("call:offer", offer);
  assert.equal((await f.outsider.send("call:end", reply)).success, false);
  assert.equal((await f.bob.send("call:end", { ...reply, callId: "previous-call-id" })).success, false);
  assert.equal((await f.bob.send("call:end", { ...reply, reason: "declined" })).success, true);
  const ends = f.emitted.filter((item) => item.event === "call:end");
  assert.deepEqual(ends.map((item) => item.target), ["user:alice", "user:bob"]);
  assert.equal(ends[0].payload.fromUserId, "bob");
  assert.equal((await f.alice.send("call:offer", { ...offer, callId: "next-call-123456789" })).success, true);
});

test("cancel is processed after slow offer authorization and leaves no ghost ringing call", async () => {
  let release;
  const f = fixture(() => new Promise((resolve) => { release = resolve; }));
  const pending = f.alice.send("call:offer", offer);
  const cancel = f.alice.send("call:end", offer);
  await Promise.resolve();
  release({ type: "direct", participants: [{ user: "alice" }, { user: "bob" }] });
  assert.equal((await pending).success, true);
  assert.equal((await cancel).success, true);
  assert.equal(f.timers.size, 0);
  assert.equal(f.emitted.at(-1).event, "call:end");
});

test("busy, offline and nonparticipant targets are rejected", async () => {
  const f = fixture();
  assert.equal((await f.alice.send("call:offer", { ...offer, targetUserId: "outsider" })).success, false);
  await f.alice.send("call:offer", offer);
  assert.match((await f.bob.send("call:offer", { ...offer, callId: "another-call-12345", targetUserId: "alice" })).message, /already on a call/);
  await f.bob.send("call:end", reply);
  f.rooms.delete("user:bob");
  assert.match((await f.alice.send("call:offer", offer)).message, /offline/);
});

test("call owner disconnect ends the call, but an unrelated tab disconnect does not", async () => {
  const f = fixture();
  await f.alice.send("call:offer", offer);
  await f.bob.send("call:answer", reply);
  const count = f.emitted.length;
  f.bob2.disconnect();
  assert.equal(f.emitted.length, count);
  f.bob.disconnect();
  assert.equal(f.emitted.at(-1).payload.reason, "disconnected");
});

test("ring timeout notifies both peers with matching identity and releases busy state", async () => {
  const f = fixture();
  await f.alice.send("call:offer", offer);
  [...f.timers][0]();
  const ends = f.emitted.filter((item) => item.event === "call:end");
  assert.equal(ends[0].payload.fromUserId, "bob");
  assert.equal(ends[1].payload.fromUserId, "alice");
  assert.equal((await f.alice.send("call:offer", offer)).success, true);
});

test("TURN credentials support static and time-limited credentials without exposing the shared secret", () => {
  const defaults = { urls: [], username: "", credential: "", sharedSecret: "" };
  assert.equal(getIceConfiguration(defaults, "alice").iceServers.length, 1);
  const staticConfig = getIceConfiguration({ ...defaults, urls: ["turn:relay.example:3478"], username: "name", credential: "pass" }, "alice");
  assert.equal(staticConfig.iceServers[1].credential, "pass");
  const temporary = getIceConfiguration({ ...defaults, urls: ["turns:relay.example:443?transport=tcp"], sharedSecret: "secret" }, "alice", 0);
  assert.equal(temporary.iceServers[1].username, "86400:alice");
  assert.equal(JSON.stringify(temporary).includes("secret"), false);
  assert.throws(() => getIceConfiguration({ ...defaults, urls: ["turn:relay.example"] }, "alice"), /credentials/);
  assert.throws(() => getIceConfiguration({ ...defaults, urls: ["https:relay.example"] }, "alice"), /TURN_URLS/);
});
