# Calling: deployment and verification

Deploy the React frontend and Node backend together, then reload open clients.
Call signals now include a unique `callId`; old clients cannot participate in the
new session protocol. Chat/message events are unchanged. Calls are one-to-one.

## Network setup

Serve the frontend over HTTPS (localhost is allowed for development). Browsers
need microphone permission for both voice and video calls, and camera permission
for video calls. If autoplay is blocked, the call panel shows **Tap to enable call
audio**. Remote video is muted; one audio element plays the remote sound.

STUN is included by default. For mobile data, restrictive Wi-Fi and different
networks, configure a working TURN relay on the **backend**. A signaling server
alone does not relay WebRTC audio/video. See the [WebRTC TURN guide](https://webrtc.org/getting-started/turn-server).

Set these backend environment variables using your provider's real endpoints:

```dotenv
TURN_URLS=turn:relay.example.com:3478,turns:relay.example.com:443?transport=tcp
TURN_USERNAME=your-provider-username
TURN_CREDENTIAL=your-provider-password
```

Alternatively, for coturn configured for REST credentials, set `TURN_URLS` and
`TURN_SHARED_SECRET` instead of the static username/password. The backend mints
credentials valid for 24 hours through authenticated `GET /api/calls/ice-servers`.
The shared secret stays on the server. Do not put it in any `VITE_*` variable.
Returned TURN credentials are necessarily visible to the authenticated browser.
Make sure the relay endpoint, TLS certificate and relay port range are reachable.
Restart the backend after changing configuration.

The session registry is in memory and supports **one backend process**. Multiple
workers/replicas require a shared call registry and Socket.IO adapter before
scaling. Backend restarts/disconnects end calls cleanly; users can call again.

## Automated checks

From the repository root:

```sh
node --test frontend/tests/callSession.test.js backend/tests/calls.test.js
npm --prefix backend run check
npm --prefix frontend run build
```

Browser verification uses Playwright (available separately; not a runtime app
dependency). With Playwright and Chromium installed, run:

```sh
npm --prefix frontend run test:calls:browser
```

For an existing external Playwright installation, set `PLAYWRIGHT_MODULE_PATH`
to its `index.mjs`. Optionally set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to an installed
Chromium executable. The script starts local Vite and Socket.IO servers and
closes them after testing. Its isolated signaling fixture replaces Firebase and
MongoDB membership checks; it uses the real call session, signaling handlers,
React panels and browser WebRTC with generated camera/microphone media.

The browser checks verify two-way received audio energy, active audio playback,
video frames, mute/camera controls, autoplay recovery, decline, hang-up and track
release. They do not prove physical microphones/speakers, deployed authentication,
Safari/iOS behavior, or TURN connectivity between different networks.

## Two-device acceptance check

1. Deploy both parts and configure TURN; sign into two different accounts.
2. Test voice and video on the same Wi-Fi, then Wi-Fi to mobile data, and two
   different mobile networks. Speak and listen in both directions.
3. Verify mute/unmute and camera off/on match their labels; verify no duplicated
   remote audio, and use the enable-audio button if the browser blocks playback.
4. Decline, cancel while ringing, cancel during the permission prompt, hang up
   from either side, and call again. The microphone/camera indicators should stop.
5. Open a second tab for the recipient; answer in one tab. The other tab should
   dismiss its incoming call. Switch chats during a call and verify hang-up still
   reaches the other person.
6. Disconnect a device or close its tab. The other side should leave the call;
   an unanswered call should time out instead of ringing forever.

To prove TURN specifically, inspect the selected candidate pair in the browser's
WebRTC diagnostics and confirm a `relay` candidate on a cross-network call.
