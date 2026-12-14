import { useId } from "react";
import { MessageSquare, Users, X } from "lucide-react";
import Avatar from "./Avatar";
import ModalDialog from "./ModalDialog";
import { getConversationAvatar, getConversationSubtitle, getConversationTitle } from "../utils/chat";

export default function ConversationInfoPanel({ open, conversation, currentUserId, onClose }) {
  const titleId = useId();
  const title = conversation ? getConversationTitle(conversation, currentUserId) : "";
  const subtitle = conversation ? getConversationSubtitle(conversation, currentUserId) : "";
  const avatar = conversation ? getConversationAvatar(conversation, currentUserId) : "";

  return (
    <ModalDialog
      open={Boolean(open && conversation)}
      onClose={onClose}
      closedby="any"
      className="profile-panel drawer-dialog"
      ariaLabelledBy={titleId}
    >
      {conversation ? (
        <div className="drawer-inner">
          <div className="modal-head">
            <div>
              <h1 id={titleId} className="modal-title">Conversation info</h1>
              <p>Participants and metadata for this chat.</p>
            </div>
            <button type="button" className="icon-button quiet" onClick={onClose} aria-label="Close conversation info">
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <div className="profile-hero vertical">
            <Avatar name={title} src={avatar} size="xl" />
            <div className="profile-hero-meta">
              <strong>{title}</strong>
              <p>{subtitle}</p>
            </div>
          </div>

          <div className="info-stack custom-scroll">
            <div className="info-card">
              <MessageSquare size={18} aria-hidden="true" />
              <div>
                <strong>{conversation.type === "group" ? "Group chat" : "Direct chat"}</strong>
                <p>{conversation.description || "No description yet."}</p>
              </div>
            </div>
            <div className="info-card">
              <Users size={18} aria-hidden="true" />
              <div>
                <strong>{conversation.participants?.length || 0} participants</strong>
                <p>
                  Created{" "}
                  {new Intl.DateTimeFormat(undefined, {
                    month: "short",
                    day: "numeric",
                    year: "numeric"
                  }).format(new Date(conversation.createdAt))}
                </p>
              </div>
            </div>

            <div className="participant-list">
              {(conversation.participants || []).map((participant) => (
                <div key={participant.user?._id || participant.user} className="participant-row">
                  <Avatar
                    name={participant.user?.displayName}
                    src={participant.user?.avatarUrl}
                    online={participant.user?.isOnline}
                  />
                  <div>
                    <strong>{participant.user?.displayName || participant.user?.username}</strong>
                    <p>@{participant.user?.username || "user"}</p>
                  </div>
                  <span className="role-pill">{participant.role}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </ModalDialog>
  );
}
