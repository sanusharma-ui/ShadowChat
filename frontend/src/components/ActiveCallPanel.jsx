import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Video, VideoOff, Volume2 } from "lucide-react";

// Mount the media elements together with their effects, even if streams arrived
// before React committed the call panel. Only the audio element plays sound.
function CallMedia({ activeCall, localStream, remoteStream, onEndCall, onToggleMute, onToggleVideo }) {
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const isAudioOnly = activeCall.type === "audio";

  useEffect(() => {
    const video = localVideoRef.current;
    if (!video) return;
    video.srcObject = localStream || null;
    if (localStream) video.play()?.catch(() => {});
    return () => { video.srcObject = null; };
  }, [localStream]);

  useEffect(() => {
    const video = remoteVideoRef.current;
    if (!video) return;
    video.srcObject = remoteStream || null;
    if (remoteStream) video.play()?.catch(() => {});
    return () => { video.srcObject = null; };
  }, [remoteStream]);

  useEffect(() => {
    const audio = remoteAudioRef.current;
    let cancelled = false;
    audio.srcObject = remoteStream || null;
    async function play() {
      if (!remoteStream?.getAudioTracks().length) return;
      try {
        await audio.play();
        if (!cancelled) setPlaybackBlocked(false);
      } catch (error) {
        if (!cancelled && error.name !== "AbortError") setPlaybackBlocked(true);
      }
    }
    // WebRTC can add the audio track after the video track to the same stream.
    remoteStream?.addEventListener("addtrack", play);
    play();
    return () => {
      cancelled = true;
      remoteStream?.removeEventListener("addtrack", play);
      audio.pause();
      audio.srcObject = null;
    };
  }, [remoteStream]);

  async function enableSound() {
    try {
      await remoteAudioRef.current.play();
      setPlaybackBlocked(false);
    } catch { setPlaybackBlocked(true); }
  }

  return (
    <section className="call-panel glass-card" aria-label={`${isAudioOnly ? "Voice" : "Video"} call with ${activeCall.label}`}>
      <div className={`call-videos ${isAudioOnly ? "audio-only" : ""}`}>
        {isAudioOnly ? (
          <div className="audio-call-stage">
            <div className="audio-pulse" />
            <strong>{activeCall.label}</strong>
            <span>{activeCall.status}</span>
          </div>
        ) : (
          <>
            <video ref={remoteVideoRef} autoPlay playsInline muted className="remote-video" />
            <video ref={localVideoRef} autoPlay playsInline muted className={`local-video ${activeCall.videoOff ? "hidden" : ""}`} />
          </>
        )}
        <audio ref={remoteAudioRef} autoPlay playsInline />
      </div>
      {playbackBlocked ? (
        <button type="button" className="secondary-button" onClick={enableSound}>
          <Volume2 size={18} /> Tap to enable call audio
        </button>
      ) : null}
      <div className="call-footer">
        <div>
          <strong>{activeCall.label}</strong>
          <p role="status">{activeCall.status}{activeCall.muted ? " | Mic muted" : ""}{activeCall.cameraUnavailable ? " | Camera disconnected" : activeCall.videoOff ? " | Camera off" : ""}</p>
        </div>
        <div className="call-actions compact">
          <button type="button" className="icon-button soft" onClick={onToggleMute} disabled={!activeCall.mediaReady}
            title={activeCall.muted ? "Unmute microphone" : "Mute microphone"}
            aria-label={activeCall.muted ? "Unmute microphone" : "Mute microphone"} aria-pressed={activeCall.muted}>
            {activeCall.muted ? <MicOff size={18} /> : <Mic size={18} />}
          </button>
          {!isAudioOnly ? (
            <button type="button" className="icon-button soft" onClick={onToggleVideo} disabled={!activeCall.mediaReady || activeCall.cameraUnavailable}
              title={activeCall.cameraUnavailable ? "Camera disconnected" : activeCall.videoOff ? "Turn camera on" : "Turn camera off"}
              aria-label={activeCall.cameraUnavailable ? "Camera disconnected" : activeCall.videoOff ? "Turn camera on" : "Turn camera off"} aria-pressed={activeCall.videoOff}>
              {activeCall.videoOff ? <VideoOff size={18} /> : <Video size={18} />}
            </button>
          ) : null}
          <button type="button" className="icon-button danger solid" onClick={onEndCall} title="End call" aria-label="End call">
            <PhoneOff size={18} />
          </button>
        </div>
      </div>
    </section>
  );
}

export default function ActiveCallPanel(props) {
  return props.activeCall ? <CallMedia key={props.activeCall.id} {...props} /> : null;
}
