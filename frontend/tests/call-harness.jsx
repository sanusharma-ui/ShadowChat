// Local browser regression harness. Not imported by the production app.
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { io } from "socket.io-client";
import { CallSession } from "../src/lib/callSession";
import ActiveCallPanel from "../src/components/ActiveCallPanel";
import IncomingCallModal from "../src/components/IncomingCallModal";
import "../src/styles/index.css";

const params = new URLSearchParams(location.search);
const userId = params.get("user");
const targetUserId = userId === "alice" ? "bob" : "alice";
function Harness() {
  const [state, setState] = useState({});
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const socket = io(params.get("socket"), { auth: { userId }, transports: ["websocket"] });
    socket.on("connect", () => setConnected(true));
    const session = new CallSession({ socket, getConfiguration: async () => ({ iceServers: [] }),
      onChange(value) { window.callState = value; setState(value); }, onError: setError });
    window.callSession = session;
    return () => { session.dispose(); socket.disconnect(); };
  }, []);
  function start(type) {
    setError("");
    window.callSession.start({ conversationId: "test-chat", targetUserId, type, label: targetUserId });
  }
  return <>
    <p data-testid="ready">{connected ? "Ready" : "Connecting"}</p>
    <p role="alert">{error}</p>
    <button onClick={() => start("audio")}>Start audio</button>
    <button onClick={() => start("video")}>Start video</button>
    <IncomingCallModal call={state.incomingCall} onAccept={() => window.callSession.accept()} onDecline={() => window.callSession.end("declined")} />
    <ActiveCallPanel activeCall={state.activeCall} localStream={state.localStream} remoteStream={state.remoteStream}
      onEndCall={() => window.callSession.end()} onToggleMute={() => window.callSession.toggle("audio")}
      onToggleVideo={() => window.callSession.toggle("video")} />
  </>;
}
createRoot(document.getElementById("root")).render(<Harness />);
