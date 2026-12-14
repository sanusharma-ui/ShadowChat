import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail, Moon, Sun } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";
import "../styles/login.css";

function PrismMark() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path d="M12 2L22 20H2L12 2Z" fill="currentColor" />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="currentColor"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="currentColor"
        opacity="0.82"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="currentColor"
        opacity="0.65"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="currentColor"
        opacity="0.9"
      />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path
        d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 10.5a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5ZM7.25 5h1.5v5h-1.5V5Z"
        fill="currentColor"
      />
    </svg>
  );
}

function ChatPreview() {
  return (
    <div className="lp-terminal" aria-hidden="true">
      <div className="lp-terminal-head">
        <div className="lp-terminal-title">
          <span className="lp-live-dot" />
          <span>#direct / alex</span>
        </div>
        <span className="lp-terminal-meta">SOCKET.IO · LIVE</span>
      </div>

      <div className="lp-terminal-body">
        <div className="lp-msg lp-msg-in lp-bubble-float-1">
          <div className="lp-msg-meta">
            <strong>alex</strong>
            <span>14:14</span>
          </div>
          <p>Did you push the latest architecture spec?</p>
        </div>

        <div className="lp-msg lp-msg-out lp-bubble-float-2">
          <div className="lp-msg-meta">
            <strong>you</strong>
            <span>14:16 ✓✓</span>
          </div>
          <p>Just merged it. Ready for the voice review whenever you are.</p>
        </div>

        <div className="lp-msg lp-msg-in lp-bubble-float-3">
          <div className="lp-msg-meta">
            <strong>alex</strong>
            <span>14:17</span>
          </div>
          <p>Starting a quick call in 30 seconds.</p>
        </div>

        <div className="lp-typing-row">
          <span className="lp-typing-dots"><i /><i /><i /></span>
          <span>alex is typing…</span>
        </div>
      </div>

      <div className="lp-terminal-foot">
        <span>REAL-TIME SYNC</span>
        <span>WEBRTC CALLS</span>
        <span>FILE SHARING</span>
      </div>
    </div>
  );
}

export default function LoginPage() {
  const navigate = useNavigate();
  const { login, loginWithGoogle, authBusy } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    try {
      await login(form);
      navigate("/app");
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleGoogle() {
    setError("");
    try {
      await loginWithGoogle();
      navigate("/app");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="lp-root">
      <header className="lp-nav">
        <div className="lp-nav-inner">
          <Link to="/login" className="lp-brand">
            <span className="lp-brand-mark"><PrismMark /></span>
            <span>ShadowChat</span>
          </Link>
          <div className="lp-nav-actions">
            <button
              type="button"
              className="lp-icon-btn"
              onClick={toggleTheme}
              title={isDark ? "Switch to light mode" : "Switch to dark mode"}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            >
              {isDark ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
            </button>
            <Link to="/signup" className="lp-nav-cta">Sign up</Link>
          </div>
        </div>
      </header>

      <main className="lp-stage">
        <div className="lp-grid-frame">
          <span className="lp-crosshair tl" aria-hidden="true">+</span>
          <span className="lp-crosshair tr" aria-hidden="true">+</span>
          <span className="lp-crosshair bl" aria-hidden="true">+</span>
          <span className="lp-crosshair br" aria-hidden="true">+</span>

          <section className="lp-visual" aria-label="ShadowChat overview">
            <div className="lp-headline">
              <span className="lp-kicker">SHADOWCHAT // V2</span>
              <h1>Conversations, engineered for clarity.</h1>
              <p>
                Direct messaging, groups, file transfers, and low-latency WebRTC
                calls in a distraction-free workspace.
              </p>
            </div>

            <ChatPreview />
          </section>

          <section className="lp-auth-pane" aria-label="Sign in">
            <div className="lp-card">
              <h2 className="lp-heading">Log in to ShadowChat</h2>
              <p className="lp-subheading">Enter your credentials to access your workspace.</p>

              <form className="lp-form" onSubmit={handleSubmit} noValidate>
                <div className="lp-field">
                  <label htmlFor="lp-email" className="lp-label">Email address</label>
                  <div className="lp-input-wrap">
                    <span className="lp-input-icon" aria-hidden="true">
                      <Mail size={15} />
                    </span>
                    <input
                      id="lp-email"
                      type="email"
                      className="lp-input"
                      placeholder="you@example.com"
                      value={form.email}
                      autoComplete="email"
                      onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                      required
                      aria-required="true"
                      aria-describedby={error ? "lp-error-msg" : undefined}
                    />
                  </div>
                </div>

                <div className="lp-field">
                  <label htmlFor="lp-password" className="lp-label">Password</label>
                  <div className="lp-input-wrap">
                    <span className="lp-input-icon" aria-hidden="true">
                      <Lock size={15} />
                    </span>
                    <input
                      id="lp-password"
                      type={showPassword ? "text" : "password"}
                      className="lp-input"
                      placeholder="Your password"
                      value={form.password}
                      autoComplete="current-password"
                      onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
                      required
                      aria-required="true"
                      aria-describedby={error ? "lp-error-msg" : undefined}
                    />
                    <button
                      type="button"
                      className="lp-pw-toggle"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <div className="lp-row-meta">
                  <label className="lp-remember">
                    <input
                      type="checkbox"
                      className="lp-checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                    />
                    Remember me
                  </label>
                  <Link to="/forgot-password" className="lp-forgot">Forgot password?</Link>
                </div>

                {error ? (
                  <div id="lp-error-msg" role="alert" aria-live="assertive" className="lp-error">
                    <AlertIcon />
                    <span>{error}</span>
                  </div>
                ) : null}

                <button
                  className="lp-btn-primary"
                  type="submit"
                  disabled={authBusy}
                  aria-busy={authBusy}
                >
                  {authBusy ? (
                    <>
                      <span className="lp-spinner" aria-hidden="true" />
                      Signing in…
                    </>
                  ) : (
                    "Continue with Email"
                  )}
                </button>

                <div className="lp-divider" aria-hidden="true">or</div>

                <button
                  type="button"
                  className="lp-btn-google"
                  onClick={handleGoogle}
                  disabled={authBusy}
                  aria-label="Sign in with Google"
                >
                  <GoogleIcon />
                  Continue with Google
                </button>
              </form>

              <p className="lp-footer">
                Don&apos;t have an account? <Link to="/signup">Sign up</Link>
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
