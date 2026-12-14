import { useRef } from "react";
import { Info, Menu, Phone, Video } from "lucide-react";
import Avatar from "./Avatar";
import { getConversationAvatar, getConversationSubtitle, getConversationTitle } from "../utils/chat";

export default function ChatHeader({
  conversation,
  currentUserId,
  typingUsers = [],
  socketConnected,
  callBusy = false,
  onOpenProfile,
  onStartCall,
  onToggleSidebar,
}) {
  const toolbarRef = useRef(null);

  function handleToolbarKeyDown(event) {
    if (Object.hasOwn(HTMLElement.prototype, "focusGroup")) return;
    const buttons = [...(toolbarRef.current?.querySelectorAll("button:not(:disabled)") || [])];
    if (!buttons.length) return;
    const currentIndex = buttons.indexOf(document.activeElement);
    if (currentIndex === -1) return;

    let nextIndex = null;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % buttons.length;
    else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + buttons.length) % buttons.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = buttons.length - 1;

    if (nextIndex !== null) {
      event.preventDefault();
      buttons[nextIndex].focus();
    }
  }

  if (!conversation) {
    return (
      <header className="chat-header">
        <div className="chat-header-main">
          <button
            className="v-btn-icon mobile-menu-button"
            type="button"
            title="Show threads"
            aria-label="Show threads"
            onClick={onToggleSidebar}
          >
            <Menu size={17} aria-hidden="true" />
          </button>
          <div className="chat-heading-copy">
            <strong>Workspace</strong>
            <p className="mono-sub">SELECT A THREAD TO BEGIN</p>
          </div>
        </div>
      </header>
    );
  }

  const title = getConversationTitle(conversation, currentUserId);
  const defaultSubtitle = getConversationSubtitle(conversation, currentUserId);
  const avatar = getConversationAvatar(conversation, currentUserId);
  const isOnline = conversation.type === "direct" && defaultSubtitle === "Online";
  const isTyping = typingUsers.length > 0;
  const subtitle = isTyping
    ? `${typingUsers.map((user) => user.displayName || user.username || "Someone").join(", ")} typing…`
    : defaultSubtitle;

  return (
    <header className="chat-header">
      <div className="chat-header-main">
        <button
          className="v-btn-icon mobile-menu-button"
          type="button"
          title="Back to threads"
          aria-label="Back to threads"
          onClick={onToggleSidebar}
        >
          <Menu size={17} aria-hidden="true" />
        </button>
        <Avatar name={title} src={avatar} online={isOnline} size="sm" />
        <div className="chat-heading-copy">
          <div className="chat-heading-line">
            <strong>{title}</strong>
            <span className={`presence-badge ${isOnline || isTyping ? "active" : ""}`}>
              <i className="presence-dot" aria-hidden="true" />
              {isTyping ? "TYPING" : isOnline ? "ONLINE" : conversation.type === "group" ? "GROUP" : "OFFLINE"}
            </span>
          </div>
          <p className={isTyping ? "presence-text typing" : "presence-text"}>
            {subtitle}
          </p>
        </div>
      </div>

      <div
        ref={toolbarRef}
        className="chat-header-actions"
        role="toolbar"
        aria-label="Conversation actions"
        onKeyDown={handleToolbarKeyDown}
        {...({ focusgroup: "toolbar wrap" })}
      >
        <div role="group" aria-label="Calls" className="toolbar-group">
          <button
            className="v-btn-icon"
            type="button"
            title="Audio call"
            aria-label={`Start audio call with ${title}`}
            onClick={() => onStartCall("audio")}
            disabled={conversation.type !== "direct" || !socketConnected || callBusy}
          >
            <Phone size={16} aria-hidden="true" />
          </button>
          <button
            className="v-btn-icon"
            type="button"
            title="Video call"
            aria-label={`Start video call with ${title}`}
            onClick={() => onStartCall("video")}
            disabled={conversation.type !== "direct" || !socketConnected || callBusy}
          >
            <Video size={16} aria-hidden="true" />
          </button>
        </div>
        <span role="separator" aria-orientation="vertical" className="toolbar-sep" />
        <button
          className="v-btn-icon"
          type="button"
          title="Conversation details"
          aria-label="Conversation information"
          onClick={onOpenProfile}
        >
          <Info size={16} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
