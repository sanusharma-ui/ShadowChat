import { useEffect, useId, useMemo, useState } from "react";
import { Check, Search, Users, X } from "lucide-react";
import api from "../lib/api";
import Avatar from "./Avatar";
import ModalDialog from "./ModalDialog";

export default function CreateGroupModal({ open, onClose, onCreated }) {
  const titleId = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState([]);
  const [form, setForm] = useState({ title: "", description: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !query.trim()) {
      setResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const response = await api.get(`/users/search?q=${encodeURIComponent(query.trim())}`);
        setResults(response.data?.data || []);
      } catch (err) {
        setError(err.message);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [open, query]);

  const selectedIds = useMemo(() => new Set(selected.map((user) => user._id)), [selected]);

  function toggleUser(user) {
    setSelected((prev) =>
      prev.some((item) => item._id === user._id) ? prev.filter((item) => item._id !== user._id) : [...prev, user]
    );
  }

  async function handleCreate(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await api.post("/conversations/group", {
        title: form.title,
        description: form.description,
        participantIds: selected.map((user) => user._id)
      });
      onCreated(response.data?.data);
      setForm({ title: "", description: "" });
      setQuery("");
      setResults([]);
      setSelected([]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      closedby="any"
      className="modal-card medium"
      ariaLabelledBy={titleId}
    >
      <div className="modal-head">
        <div>
          <h1 id={titleId} className="modal-title">Create a group</h1>
          <p>Add at least two people besides yourself.</p>
        </div>
        <button type="button" className="icon-button quiet" onClick={onClose} aria-label="Close dialog">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <form className="group-form" onSubmit={handleCreate}>
        <label className="input-wrap">
          <span>Group title</span>
          <input
            value={form.title}
            onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
            placeholder="e.g. Design Team"
            autoFocus
            required
          />
        </label>
        <label className="input-wrap">
          <span>Description</span>
          <textarea
            value={form.description}
            onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
            placeholder="Optional group topic or purpose"
            rows={2}
          />
        </label>

        <div className="sidebar-searchbar large">
          <Search size={16} aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people to add"
            aria-label="Search people to add"
          />
        </div>

        {selected.length ? (
          <div className="selected-users">
            {selected.map((user) => (
              <button key={user._id} className="selected-chip" type="button" onClick={() => toggleUser(user)}>
                <Avatar name={user.displayName} src={user.avatarUrl} size="xs" />
                <span>{user.displayName || user.username}</span>
                <X size={12} aria-hidden="true" />
              </button>
            ))}
          </div>
        ) : null}

        <div className="result-list custom-scroll short">
          {results.map((user) => {
            const isSelected = selectedIds.has(user._id);
            return (
              <button key={user._id} className="search-user-row" type="button" onClick={() => toggleUser(user)}>
                <Avatar name={user.displayName} src={user.avatarUrl} online={user.isOnline} />
                <div>
                  <strong>{user.displayName || user.username}</strong>
                  <p>@{user.username || "user"}</p>
                </div>
                <div className={`select-toggle ${isSelected ? "selected" : ""}`} aria-hidden="true">
                  {isSelected ? <Check size={14} /> : <Users size={14} />}
                </div>
              </button>
            );
          })}
        </div>

        {error ? <div className="error-banner" role="alert">{error}</div> : null}

        <button className="primary-button" type="submit" disabled={busy || selected.length < 2}>
          {busy ? "Creating group…" : "Create group"}
        </button>
      </form>
    </ModalDialog>
  );
}
