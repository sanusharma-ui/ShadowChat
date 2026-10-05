import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer as createHttpServer } from "node:http";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createServer as createViteServer } from "vite";

const requireBackend = createRequire(new URL("../../backend/package.json", import.meta.url));
const { Server } = requireBackend("socket.io");
const { createCallSignaling } = requireBackend("./src/sockets/calls.js");
const { chromium } = process.env.PLAYWRIGHT_MODULE_PATH
  ? await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE_PATH)) : await import("playwright");
const server = createHttpServer();
const io = new Server(server, { cors: { origin: true } });
const register = createCallSignaling({ io, ensureParticipant: async () => ({
  type: "direct", participants: [{ user: "alice" }, { user: "bob" }]
}) });
io.on("connection", (socket) => {
  const userId = socket.handshake.auth.userId;
  socket.data.user = { _id: userId, displayName: userId };
  socket.join(`user:${userId}`);
  register(socket);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const socketUrl = `http://127.0.0.1:${server.address().port}`;
const vite = await createViteServer({ root: fileURLToPath(new URL("../", import.meta.url)),
  server: { host: "127.0.0.1", port: 0 }, logLevel: "error" });
await vite.listen();
const origin = `http://127.0.0.1:${vite.httpServer.address().port}`;
let browser;
let pages = [];
try {
  browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
  const contexts = await Promise.all([0, 1].map(() => browser.newContext({ permissions: ["microphone", "camera"], viewport: { width: 390, height: 844 } })));
  const [alice, bob] = await Promise.all(contexts.map((context) => context.newPage()));
  pages = [alice, bob];
  const pageErrors = [];
  for (const page of [alice, bob]) page.on("pageerror", (error) => { pageErrors.push(error.message); console.error("Page error:", error.message); });
  await Promise.all([[alice, "alice"], [bob, "bob"]].map(async ([page, user]) => {
    await page.goto(`${origin}/tests/call-harness.html?user=${user}&socket=${encodeURIComponent(socketUrl)}`);
    await page.waitForFunction(() => document.querySelector('[data-testid="ready"]')?.textContent === "Ready");
  }));

  for (const type of ["audio", "video"]) {
    await alice.getByRole("button", { name: `Start ${type}`, exact: true }).click();
    await bob.getByRole("button", { name: "Accept", exact: true }).click();
    for (const page of [alice, bob]) {
      await page.waitForFunction(() => window.callState?.activeCall?.status === "Connected", null, { timeout: 20000 });
      await page.waitForFunction(async () => {
        const stats = await window.callSession.current.peer.getStats();
        return [...stats.values()].some((item) => item.type === "inbound-rtp" && item.kind === "audio" && item.bytesReceived > 0 && item.totalAudioEnergy > 0);
      }, null, { timeout: 20000 });
      await page.waitForFunction(() => {
        const audio = document.querySelector("audio");
        return audio?.srcObject?.getAudioTracks().length === 1 && !audio.paused && audio.currentTime > 0;
      });
      assert.equal(await page.evaluate(() => [...document.querySelectorAll("video")].every((video) => video.muted)), true);
      if (type === "video") {
        await page.waitForFunction(() => document.querySelector(".remote-video")?.videoWidth > 0);
        await page.getByRole("button", { name: "Turn camera off", exact: true }).click();
        assert.equal(await page.evaluate(() => window.callState.localStream.getVideoTracks()[0].enabled), false);
        await page.getByRole("button", { name: "Turn camera on", exact: true }).click();
      }
      await page.getByRole("button", { name: "Mute microphone", exact: true }).click();
      assert.equal(await page.evaluate(() => window.callState.localStream.getAudioTracks()[0].enabled), false);
      await page.getByRole("button", { name: "Unmute microphone", exact: true }).click();
      await page.evaluate(() => { window.previousTracks = window.callState.localStream.getTracks(); });
    }
    await alice.getByRole("button", { name: "End call", exact: true }).click();
    for (const page of [alice, bob]) {
      await page.waitForFunction(() => !window.callSession.current);
      assert.equal(await page.evaluate(() => window.previousTracks.every((track) => track.readyState === "ended")), true);
    }
    console.log(`PASS ${type}: bidirectional audio energy, playback, controls, hang-up and device release`);
  }

  // Force an autoplay denial to exercise the actual component's recovery button.
  await bob.evaluate(() => {
    const original = HTMLMediaElement.prototype.play;
    window.allowTestPlayback = false;
    HTMLMediaElement.prototype.play = function () {
      if (this.tagName === "AUDIO" && !window.allowTestPlayback) return Promise.reject(new DOMException("blocked", "NotAllowedError"));
      return original.call(this);
    };
  });
  await alice.getByRole("button", { name: "Start audio", exact: true }).click();
  await bob.getByRole("button", { name: "Accept", exact: true }).click();
  const enableAudio = bob.getByRole("button", { name: "Tap to enable call audio", exact: true });
  await enableAudio.waitFor();
  await bob.evaluate(() => { window.allowTestPlayback = true; });
  await enableAudio.click();
  await enableAudio.waitFor({ state: "hidden" });
  await bob.waitForFunction(() => !document.querySelector("audio").paused);
  await bob.getByRole("button", { name: "End call", exact: true }).click();
  await alice.waitForFunction(() => !window.callSession.current);
  console.log("PASS browser playback denial: visible recovery action enables sound");

  await alice.getByRole("button", { name: "Start audio", exact: true }).click();
  await bob.getByRole("button", { name: "Decline", exact: true }).click();
  await alice.waitForFunction(() => !window.callSession.current);
  console.log("PASS decline: both call panels close");
  assert.deepEqual(pageErrors, []);
} catch (error) {
  for (const page of pages) console.error(await page.locator("body").innerText());
  throw error;
} finally {
  await browser?.close();
  await vite.close();
  await new Promise((resolve) => io.close(resolve));
  server.close();
}
