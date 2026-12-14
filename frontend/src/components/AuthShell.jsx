import { Link } from "react-router-dom";
import { MessageCircleMore, Moon, ShieldCheck, Sun, Video } from "lucide-react";
import { useTheme } from "../contexts/ThemeContext";

export default function AuthShell({ title, subtitle, children, footer }) {
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className="page-shell auth-page-shell">
      <header className="v-auth-nav">
        <div className="v-auth-nav-inner">
          <Link to="/login" className="v-brand-link">
            <span className="v-prism" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="16" height="16">
                <path d="M12 2L22 20H2L12 2Z" fill="currentColor" />
              </svg>
            </span>
            <span>ShadowChat</span>
          </Link>
          <div className="v-auth-nav-actions">
            <button
              type="button"
              className="v-btn-icon"
              onClick={toggleTheme}
              title={isDark ? "Switch to light mode" : "Switch to dark mode"}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            >
              {isDark ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
            </button>
            <Link to="/login" className="v-nav-pill">Sign in</Link>
          </div>
        </div>
      </header>

      <div className="auth-stage">
        <div className="auth-grid">
          <span className="v-crosshair tl" aria-hidden="true">+</span>
          <span className="v-crosshair tr" aria-hidden="true">+</span>
          <span className="v-crosshair bl" aria-hidden="true">+</span>
          <span className="v-crosshair br" aria-hidden="true">+</span>

          <section className="brand-panel">
            <div>
              <span className="mono-kicker">SHADOWCHAT // PRIVATE MESSAGING</span>
              <h1>Built for fast, focused communication.</h1>
              <p>
                Real-time direct messages, group threads, voice notes, file sharing,
                and peer-to-peer WebRTC calls in one minimal workspace.
              </p>

              <div className="feature-stack">
                <div className="feature-pill">
                  <MessageCircleMore size={15} aria-hidden="true" />
                  <span>Direct &amp; group threads with live typing &amp; reactions</span>
                </div>
                <div className="feature-pill">
                  <Video size={15} aria-hidden="true" />
                  <span>1-to-1 WebRTC voice and video calls</span>
                </div>
                <div className="feature-pill">
                  <ShieldCheck size={15} aria-hidden="true" />
                  <span>Firebase authentication &amp; protected sessions</span>
                </div>
              </div>
            </div>

            <p className="brand-credit">
              REACT · NODE.JS · MONGODB · SOCKET.IO
            </p>
          </section>

          <section className="auth-card">
            <div className="auth-copy">
              <h2>{title}</h2>
              <p>{subtitle}</p>
            </div>

            {children}

            {footer ? <div className="auth-footer">{footer}</div> : null}
          </section>
        </div>
      </div>
    </div>
  );
}
