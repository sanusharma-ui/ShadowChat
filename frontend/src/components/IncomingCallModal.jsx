import { useId } from "react";
import { PhoneIncoming, PhoneOff, Video } from "lucide-react";
import Avatar from "./Avatar";
import ModalDialog from "./ModalDialog";

export default function IncomingCallModal({ call, onAccept, onDecline, acceptDisabled = false }) {
  const titleId = useId();

  return (
    <ModalDialog
      open={Boolean(call)}
      onClose={onDecline}
      closedby="closerequest"
      className="call-card"
      ariaLabelledBy={titleId}
    >
      {call ? (
        <div className="call-card-inner">
          <Avatar name={call.from?.displayName} src={call.from?.avatarUrl} size="xl" />
          <h1 id={titleId} className="modal-title">{call.from?.displayName || "Incoming call"}</h1>
          <p>{call.callType === "video" ? "Incoming video call" : "Incoming voice call"}</p>

          <div className="call-actions">
            <button type="button" className="secondary-button danger" onClick={onDecline}>
              <PhoneOff size={18} aria-hidden="true" />
              Decline
            </button>
            <button type="button" className="primary-button" onClick={onAccept} disabled={acceptDisabled} autoFocus>
              {call.callType === "video" ? <Video size={18} aria-hidden="true" /> : <PhoneIncoming size={18} aria-hidden="true" />}
              {acceptDisabled ? "Connecting" : "Accept"}
            </button>
          </div>
        </div>
      ) : null}
    </ModalDialog>
  );
}
