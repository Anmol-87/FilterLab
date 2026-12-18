import { useState } from "react";
import LiveAudio from "./LiveAudio";
import AudioFilter from "./AudioFilter";
import "./SignalFilter.css";

function SignalFilteringPage({ filterDetails }) {
  const [mode, setMode] = useState("upload");

  return (
    <section className="signal-mode-page">
      <div className="signal-mode-heading">
        <p className="signal-mode-eyebrow">SP—03 / SIGNAL PROCESSING</p>

        <h2>Signal Filtering</h2>

        <p>
          Upload an audio file, record your voice, or filter audio directly from
          your microphone.
        </p>
      </div>

      <div className="signal-mode-tabs">
        <button
          type="button"
          className={mode === "live" ? "active" : ""}
          onClick={() => setMode("live")}
        >
          <span className="signal-mode-icon">◉</span>
          Live Audio
        </button>

        <button
          type="button"
          className={mode === "upload" ? "active" : ""}
          onClick={() => setMode("upload")}
        >
          <span className="signal-mode-icon">⇧</span>
          Record &amp; Upload
        </button>
      </div>

      {mode === "upload" ? (
        <AudioFilter />
      ) : (
        <div className="signal-live-placeholder">
          <div className="signal-live-indicator">
            <span />
            LIVE AUDIO
          </div>

          <h3>Real-time microphone filtering</h3>

          <p>
            Start your microphone to process audio using your designed digital
            filter.
          </p>

          <LiveAudio filterDetails={filterDetails} />
        </div>
      )}
    </section>
  );
}

export default SignalFilteringPage;
