import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Mail, Save, ShieldCheck, Trash2, Upload, UserRound, X } from "lucide-react";
import Avatar from "./Avatar";
import ModalDialog from "./ModalDialog";

export default function ProfilePanel({ open, profile, onClose, onSave, onResendVerification }) {
  const titleId = useId();
  const [form, setForm] = useState({
    displayName: profile?.displayName || "",
    username: profile?.username || "",
    avatarUrl: profile?.avatarUrl || "",
    bio: profile?.bio || "",
    statusMessage: profile?.statusMessage || ""
  });

  const [avatarFile, setAvatarFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const fileRef = useRef(null);

  useEffect(() => {
    setForm({
      displayName: profile?.displayName || "",
      username: profile?.username || "",
      avatarUrl: profile?.avatarUrl || "",
      bio: profile?.bio || "",
      statusMessage: profile?.statusMessage || ""
    });
    setAvatarFile(null);
  }, [profile]);

  const avatarPreviewUrl = useMemo(() => {
    if (!avatarFile) return "";
    return URL.createObjectURL(avatarFile);
  }, [avatarFile]);

  useEffect(() => {
    return () => {
      if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
    };
  }, [avatarPreviewUrl]);

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        ...form,
        avatarFile,
        avatarRemoved: !avatarFile && !form.avatarUrl && Boolean(profile?.avatarUrl)
      };

      await onSave(payload);
      setSuccess("Profile updated.");
      setAvatarFile(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleVerification() {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await onResendVerification();
      setSuccess("Verification email sent.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function onPickAvatarFile() {
    fileRef.current?.click();
  }

  function onRemoveAvatar() {
    setAvatarFile(null);
    setForm((prev) => ({ ...prev, avatarUrl: "" }));
  }

  const avatarSrc = avatarPreviewUrl || form.avatarUrl || profile?.avatarUrl || "";

  return (
    <ModalDialog
      open={Boolean(open && profile)}
      onClose={onClose}
      closedby="any"
      className="profile-panel drawer-dialog"
      ariaLabelledBy={titleId}
    >
      {profile ? (
        <div className="drawer-inner">
          <div className="modal-head">
            <div>
              <h1 id={titleId} className="modal-title">Your profile</h1>
              <p>Control the identity everyone sees in ShadowChat.</p>
            </div>
            <button type="button" className="icon-button quiet" onClick={onClose} aria-label="Close profile">
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <div className="profile-hero">
            <Avatar name={form.displayName} src={avatarSrc} size="xl" online={profile.isOnline} />
            <div className="profile-hero-meta">
              <strong>{profile.displayName || "Your name"}</strong>
              <p>@{profile.username || "username"}</p>
              <small>{profile.email || "No email"}</small>

              <div className="profile-photo-actions">
                <button type="button" className="secondary-button slim" onClick={onPickAvatarFile} disabled={busy}>
                  <Upload size={15} aria-hidden="true" />
                  Change photo
                </button>
                <button type="button" className="secondary-button slim danger" onClick={onRemoveAvatar} disabled={busy}>
                  <Trash2 size={15} aria-hidden="true" />
                  Remove
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  hidden
                  accept="image/*"
                  onChange={(e) => {
                    const next = e.target.files?.[0] || null;
                    setAvatarFile(next);
                    e.target.value = "";
                  }}
                />
              </div>
            </div>
          </div>

          <div className="verification-card">
            <ShieldCheck size={18} aria-hidden="true" />
            <div>
              <strong>{profile.emailVerified ? "Email verified" : "Email not verified"}</strong>
              <p>{profile.email || "Add an email in Firebase Auth"}</p>
            </div>
            {!profile.emailVerified ? (
              <button className="secondary-button slim" type="button" onClick={handleVerification} disabled={busy}>
                Send link
              </button>
            ) : null}
          </div>

          <form className="profile-form custom-scroll" onSubmit={handleSubmit}>
            <label className="input-wrap">
              <span>Display name</span>
              <div className="input-with-icon">
                <UserRound size={17} aria-hidden="true" />
                <input
                  value={form.displayName}
                  onChange={(e) => setForm((prev) => ({ ...prev, displayName: e.target.value }))}
                />
              </div>
            </label>

            <label className="input-wrap">
              <span>Username</span>
              <input
                value={form.username}
                onChange={(e) => setForm((prev) => ({ ...prev, username: e.target.value }))}
                minLength={3}
                maxLength={30}
                pattern="[A-Za-z0-9._-]{3,30}"
                title="Use 3–30 letters, numbers, periods, underscores or hyphens."
                required
              />
              <small>3–30 letters, numbers, periods, underscores or hyphens. Usernames are lowercase.</small>
            </label>

            <label className="input-wrap">
              <span>Avatar URL (optional)</span>
              <input
                value={form.avatarUrl}
                onChange={(e) => setForm((prev) => ({ ...prev, avatarUrl: e.target.value }))}
                placeholder="https://..."
              />
            </label>

            <label className="input-wrap">
              <span>Email</span>
              <div className="input-with-icon">
                <Mail size={17} aria-hidden="true" />
                <input value={profile.email || ""} disabled />
              </div>
            </label>

            <label className="input-wrap">
              <span>Status message</span>
              <input
                value={form.statusMessage}
                onChange={(e) => setForm((prev) => ({ ...prev, statusMessage: e.target.value }))}
              />
            </label>

            <label className="input-wrap">
              <span>Bio</span>
              <textarea
                value={form.bio}
                onChange={(e) => setForm((prev) => ({ ...prev, bio: e.target.value }))}
                rows={3}
              />
            </label>

            {error ? <div className="error-banner" role="alert">{error}</div> : null}
            {success ? <div className="success-banner" role="status">{success}</div> : null}

            <button className="primary-button" type="submit" disabled={busy}>
              <Save size={16} aria-hidden="true" />
              {busy ? "Saving…" : "Save profile"}
            </button>
          </form>
        </div>
      ) : null}
    </ModalDialog>
  );
}
