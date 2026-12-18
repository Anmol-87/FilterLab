import { useEffect, useRef, useState } from "react";
import AudioSpectrum from "./AudioSpectrum";

function LiveAudio({ filterDetails }) {
  const [running, setRunning] = useState(false);
  const [monitorMode, setMonitorMode] = useState("filtered");
  const [error, setError] = useState("");

  const [inputAnalyser, setInputAnalyser] = useState(null);
  const [outputAnalyser, setOutputAnalyser] = useState(null);

  const contextRef = useRef(null);
  const streamRef = useRef(null);
  const sourceRef = useRef(null);
  const filterRef = useRef(null);

  const inputAnalyserRef = useRef(null);
  const outputAnalyserRef = useRef(null);

  const originalGainRef = useRef(null);
  const filteredGainRef = useRef(null);

  function updateMonitorMode(mode) {
    setMonitorMode(mode);

    if (!contextRef.current) return;

    const now = contextRef.current.currentTime;

    if (originalGainRef.current) {
      originalGainRef.current.gain.setTargetAtTime(
        mode === "original" ? 1 : 0,
        now,
        0.02,
      );
    }

    if (filteredGainRef.current) {
      filteredGainRef.current.gain.setTargetAtTime(
        mode === "filtered" ? 1 : 0,
        now,
        0.02,
      );
    }
  }

  async function stopAudio() {
    const nodes = [
      sourceRef,
      filterRef,
      inputAnalyserRef,
      outputAnalyserRef,
      originalGainRef,
      filteredGainRef,
    ];

    nodes.forEach((ref) => {
      if (ref.current) {
        try {
          ref.current.disconnect();
        } catch (err) {
          console.warn("Disconnect error:", err);
        }

        ref.current = null;
      }
    });

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (contextRef.current) {
      const context = contextRef.current;
      contextRef.current = null;

      if (context.state !== "closed") {
        await context.close();
      }
    }

    setInputAnalyser(null);
    setOutputAnalyser(null);
    setRunning(false);
  }

  async function startAudio() {
    setError("");

    const numerator = filterDetails?.numerator;
    const denominator = filterDetails?.denominator;
    const sampleRate = Number(filterDetails?.sampling_frequency);

    if (
      !Array.isArray(numerator) ||
      !Array.isArray(denominator) ||
      numerator.length === 0 ||
      denominator.length === 0 ||
      !numerator.every(Number.isFinite) ||
      !denominator.every(Number.isFinite) ||
      !Number.isFinite(sampleRate) ||
      sampleRate <= 0
    ) {
      setError("Please design a valid filter before starting Live Audio.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      streamRef.current = stream;

      const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

      if (!AudioContextClass) {
        throw new Error("Your browser does not support Web Audio.");
      }

      const context = new AudioContextClass({
        sampleRate,
      });

      contextRef.current = context;

      if (Math.abs(context.sampleRate - sampleRate) > 0.1) {
        throw new Error(
          `Browser selected ${context.sampleRate} Hz, but your filter uses ${sampleRate} Hz.`,
        );
      }

      await context.resume();

      await context.audioWorklet.addModule(
        new URL("./live-audio-processor.js", import.meta.url),
      );

      // Microphone
      const source = context.createMediaStreamSource(stream);

      // Digital filter
      const filter = new AudioWorkletNode(context, "live-filter-processor", {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
      });

      filter.port.postMessage({
        numerator,
        denominator,
      });

      // Input spectrum analyser
      const inputFFT = context.createAnalyser();

      inputFFT.fftSize = 8192;
      inputFFT.smoothingTimeConstant = 0.8;
      inputFFT.minDecibels = -90;
      inputFFT.maxDecibels = 0;

      // Filtered output spectrum analyser
      const outputFFT = context.createAnalyser();

      outputFFT.fftSize = 8192;
      outputFFT.smoothingTimeConstant = 0.8;
      outputFFT.minDecibels = -90;
      outputFFT.maxDecibels = 0;

      // Separate original and filtered audio outputs
      const originalGain = context.createGain();
      const filteredGain = context.createGain();

      originalGain.gain.value = monitorMode === "original" ? 1 : 0;

      filteredGain.gain.value = monitorMode === "filtered" ? 1 : 0;

      // Original audio path
      source.connect(inputFFT);
      source.connect(originalGain);
      originalGain.connect(context.destination);

      // Filtered audio path
      source.connect(filter);
      filter.connect(outputFFT);
      filter.connect(filteredGain);
      filteredGain.connect(context.destination);

      // Store references
      sourceRef.current = source;
      filterRef.current = filter;

      inputAnalyserRef.current = inputFFT;
      outputAnalyserRef.current = outputFFT;

      originalGainRef.current = originalGain;
      filteredGainRef.current = filteredGain;

      setInputAnalyser(inputFFT);
      setOutputAnalyser(outputFFT);

      setRunning(true);
    } catch (err) {
      await stopAudio();
      setError(err.message || "Could not start microphone.");
    }
  }

  useEffect(() => {
    return () => {
      [
        sourceRef,
        filterRef,
        inputAnalyserRef,
        outputAnalyserRef,
        originalGainRef,
        filteredGainRef,
      ].forEach((ref) => {
        if (ref.current) {
          try {
            ref.current.disconnect();
          } catch (err) {
            console.warn(err);
          }
        }
      });

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }

      if (contextRef.current) {
        contextRef.current.close();
      }
    };
  }, []);

  return (
    <div className="live-audio-panel">
      <div className="live-audio-status">
        <span className={running ? "live-dot active" : "live-dot"} />

        {running ? "MICROPHONE ACTIVE" : "MICROPHONE STOPPED"}
      </div>

      <p>
        Filter: {filterDetails?.filter_type || "Not designed"} |{" "}
        {filterDetails?.filter_family || "No filter"} |{" "}
        {filterDetails?.sampling_frequency || "--"} Hz
      </p>

      <div className="live-audio-controls">
        {!running ? (
          <button type="button" onClick={startAudio}>
            Start Microphone
          </button>
        ) : (
          <button type="button" onClick={stopAudio}>
            Stop Microphone
          </button>
        )}
      </div>

      {/* Audio monitoring selector */}
      <div className="audio-monitor-section">
        <h3>Audio Monitoring</h3>

        <p>Select which audio signal you want to hear.</p>

        <div className="audio-monitor-buttons">
          <button
            type="button"
            className={monitorMode === "original" ? "selected original" : ""}
            onClick={() => updateMonitorMode("original")}
          >
            <span>🎙️</span>
            Original Audio
          </button>

          <button
            type="button"
            className={monitorMode === "filtered" ? "selected filtered" : ""}
            onClick={() => updateMonitorMode("filtered")}
          >
            <span>🎧</span>
            Filtered Audio
          </button>

          <button
            type="button"
            className={monitorMode === "mute" ? "selected mute" : ""}
            onClick={() => updateMonitorMode("mute")}
          >
            <span>🔇</span>
            Mute
          </button>
        </div>

        <div className="audio-monitor-status">
          Currently hearing:{" "}
          <strong>
            {monitorMode === "original"
              ? "Original microphone audio"
              : monitorMode === "filtered"
                ? "Filtered audio"
                : "Muted"}
          </strong>
        </div>
      </div>

      {error && (
        <p className="signal-error" role="alert">
          {error}
        </p>
      )}

      {/* Original input spectrum */}
      <div className="live-spectrum-section">
        <div className="live-spectrum-section-heading">
          <h2>Original Audio</h2>
          <span className="spectrum-input-label">INPUT</span>
        </div>

        <AudioSpectrum
          analyser={inputAnalyser}
          running={running}
          title="Input Frequency Spectrum"
          color="#16a6d9"
        />
      </div>

      {/* Filtered output spectrum */}
      <div className="live-spectrum-section">
        <div className="live-spectrum-section-heading">
          <h2>Filtered Audio</h2>
          <span className="spectrum-output-label">OUTPUT</span>
        </div>

        <AudioSpectrum
          analyser={outputAnalyser}
          running={running}
          title="Filtered Frequency Spectrum"
          color="#43e69a"
        />
      </div>

      <p className="live-audio-note">
        Audio is processed locally in your browser. It is not uploaded to the
        backend.
      </p>
    </div>
  );
}

export default LiveAudio;
