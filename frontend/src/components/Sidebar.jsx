import { useMemo, useRef, useState } from "react";
import {
  BellOff,
  PencilLine,
  Search,
  Users,
  X,
} from "lucide-react";
import Avatar from "./Avatar";
import { formatTime, getConversationAvatar, getConversationTitle } from "../utils/chat";

function getConversationState(conversation, currentUserId) {
  const me = conversation.participants?.find(
    (participant) => String(participant.user?._id || participant.user) === String(currentUserId)
  );
  const lastMessageAt = conversation.lastMessage?.createdAt
    ? new Date(conversation.lastMessage.createdAt).getTime()
    : 0;
  const lastReadAt = me?.lastReadAt ? new Date(me.lastReadAt).getTime() : 0;
  const fromSomeoneElse =
    conversation.lastMessage?.sender &&
    String(conversation.lastMessage.sender?._id || conversation.lastMessage.sender) !==
      String(currentUserId);

  return {
    unread: Boolean(fromSomeoneElse && lastMessageAt > lastReadAt),
    muted: Boolean(me?.mutedUntil && new Date(me.mutedUntil).getTime() > Date.now()),
  };
}

function ConversationItem({
  conversation,
  currentUserId,
  active,
  onSelect,
  typingUsers = [],
}) {
  const title = getConversationTitle(conversation, currentUserId);
  const avatar = getConversationAvatar(conversation, currentUserId);
  const { unread, muted } = getConversationState(conversation, currentUserId);
  const isTyping = typingUsers.length > 0;
  const preview = isTyping
    ? `${typingUsers.map((user) => user.displayName || user.username || "Someone").join(", ")} typing…`
    : conversation.lastMessage?.text ||
      (conversation.lastMessage?.type ? `[${conversation.lastMessage.type}]` : "No messages yet");
  const isOnline =
    conversation.type === "direct" &&
    conversation.participants?.some(
      (participant) =>
        String(participant.user?._id || participant.user) !== String(currentUserId) &&
        participant.user?.isOnline
    );

  return (
    <button
      className={`conversation-item ${active ? "active" : ""} ${unread ? "unread" : ""}`}
      onClick={() => onSelect(conversation)}
      type="button"
      aria-current={active ? "page" : undefined}
    >
      <Avatar name={title} src={avatar} online={isOnline} size="md" />
      <span className="conversation-item-main">
        <span className="conversation-item-row">
          <strong>{title}</strong>
          <span className="conversation-time">
            {conversation.lastMessage?.createdAt
              ? formatTime(conversation.lastMessage.createdAt)
              : ""}
          </span>
        </span>
        <span className="conversation-preview-row">
          <span className={isTyping ? "conversation-preview typing" : "conversation-preview"}>
            {preview || "No messages yet"}
          </span>
          {conversation.type === "group" ? (
            <span className="conv-type-tag" aria-label="Group">GRP</span>
          ) : null}
          {muted ? <BellOff className="muted-icon" size={12} aria-label="Muted" /> : null}
          {unread ? <span className="unread-dot" aria-label="Unread messages" /> : null}
        </span>
      </span>
    </button>
  );
}

const FILTER_TABS = [
  { id: "all", label: "All" },
  { id: "direct", label: "Direct" },
  { id: "group", label: "Groups" },
];

export default function Sidebar({
  profile,
  conversations,
  activeConversationId,
  onSelectConversation,
  onOpenSearch,
  onOpenGroup,
  conversationFilter,
  setConversationFilter,
  typingByConversation = {},
  mobileOpen = false,
  onCloseMobile,
}) {
  const [scope, setScope] = useState("all");
  const tabRefs = useRef([]);

  const counts = useMemo(() => {
    let direct = 0;
    let group = 0;
    for (const item of conversations) {
      if (item.type === "group") group += 1;
      else direct += 1;
    }
    return { all: conversations.length, direct, group };
  }, [conversations]);

  const scopedConversations = useMemo(() => {
    if (scope === "all") return conversations;
    return conversations.filter((item) =>
      scope === "group" ? item.type === "group" : item.type !== "group"
    );
  }, [conversations, scope]);

  function handleTabKeyDown(event, index) {
    if (Object.hasOwn(HTMLElement.prototype, "focusGroup")) return;
    let nextIndex = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % FILTER_TABS.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + FILTER_TABS.length) % FILTER_TABS.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = FILTER_TABS.length - 1;

    if (nextIndex !== null) {
      event.preventDefault();
      setScope(FILTER_TABS[nextIndex].id);
      tabRefs.current[nextIndex]?.focus();
    }
  }

  return (
    <>
      {mobileOpen ? (
        <button
          className="sidebar-scrim show"
          onClick={onCloseMobile}
          type="button"
          aria-label="Close conversation list"
        />
      ) : null}

      <aside className={`sidebar ${mobileOpen ? "mobile-open" : ""}`} aria-label="Conversations">
        <div className="sidebar-header">
          <div className="sidebar-title-row">
            <div className="sidebar-title-copy">
              <span className="mono-kicker">INBOX</span>
              <h1>Threads</h1>
            </div>
            <div className="sidebar-header-actions">
              <button
                type="button"
                className="v-btn-icon"
                onClick={onOpenGroup}
                title="Create group"
                aria-label="Create group"
              >
                <Users size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="v-btn-primary compact"
                onClick={onOpenSearch}
                title="New conversation"
                aria-label="New conversation"
              >
                <PencilLine size={14} aria-hidden="true" />
                <span>New</span>
              </button>
              <button
                type="button"
                className="v-btn-icon mobile-close"
                onClick={onCloseMobile}
                title="Close sidebar"
                aria-label="Close sidebar"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="sidebar-searchbar" role="search">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              aria-label="Filter conversations"
              placeholder="Filter threads…"
              value={conversationFilter}
              onChange={(event) => setConversationFilter(event.target.value)}
            />
            {conversationFilter ? (
              <button
                type="button"
                className="search-clear"
                onClick={() => setConversationFilter("")}
                title="Clear search"
                aria-label="Clear conversation search"
              >
                <X size={14} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        <div
          className="sidebar-tabs"
          role="tablist"
          aria-label="Filter conversations by type"
          {...({ focusgroup: "tablist nomemory" })}
        >
          {FILTER_TABS.map((tab, index) => {
            const selected = scope === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => { tabRefs.current[index] = el; }}
                type="button"
                role="tab"
                className="sidebar-tab"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => setScope(tab.id)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
                {...(selected ? { focusgroupstart: "" } : {})}
              >
                <span>{tab.label}</span>
                <span className="tab-count">{counts[tab.id]}</span>
              </button>
            );
          })}
        </div>

        <div className="conversation-list custom-scroll" role="tabpanel" aria-label={`${scope} conversations`}>
          {scopedConversations.length ? (
            scopedConversations.map((conversation) => (
              <ConversationItem
                key={conversation._id}
                conversation={conversation}
                currentUserId={profile?._id}
                active={activeConversationId === conversation._id}
                onSelect={onSelectConversation}
                typingUsers={typingByConversation[conversation._id] || []}
              />
            ))
          ) : (
            <div className="empty-state compact">
              <div className="empty-state-icon"><Search size={17} aria-hidden="true" /></div>
              <h4>{conversationFilter ? "No matching threads" : "No threads yet"}</h4>
              <p>
                {conversationFilter
                  ? "Adjust your filter or clear the search."
                  : "Start a direct chat or create a group."}
              </p>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
