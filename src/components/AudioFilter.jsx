import { useEffect, useRef, useState } from "react";
import Plot from "react-plotly.js";

import { filterAudio } from "../services/filterService";
import { convertToWav } from "../utils/audioUtils";

import "./AudioFilter.css";

function AudioFilter() {
  const [file, setFile] = useState(null);
  const [recording, setRecording] = useState(false);
  const [loading, setLoading] = useState(false);
  const [processingStep, setProcessingStep] = useState(0);

  const [originalUrl, setOriginalUrl] = useState("");
  const [filteredUrl, setFilteredUrl] = useState("");

  const [originalWave, setOriginalWave] = useState(null);
  const [filteredWave, setFilteredWave] = useState(null);

  const [error, setError] = useState("");

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);

  const originalUrlRef = useRef("");
  const filteredUrlRef = useRef("");
  const resultsRef = useRef(null);
  const loadingTimerRef = useRef(null);

  // Cleanup when component unmounts.
  useEffect(() => {
    return () => {
      if (recorderRef.current?.state === "recording") {
        recorderRef.current.stop();
      }

      streamRef.current?.getTracks().forEach((track) => track.stop());

      if (originalUrlRef.current) {
        URL.revokeObjectURL(originalUrlRef.current);
      }

      if (filteredUrlRef.current) {
        URL.revokeObjectURL(filteredUrlRef.current);
      }

      if (loadingTimerRef.current) {
        clearTimeout(loadingTimerRef.current);
      }
    };
  }, []);

  // Reset previous results.
  function resetResults() {
    if (originalUrlRef.current) {
      URL.revokeObjectURL(originalUrlRef.current);
      originalUrlRef.current = "";
    }

    if (filteredUrlRef.current) {
      URL.revokeObjectURL(filteredUrlRef.current);
      filteredUrlRef.current = "";
    }

    setOriginalUrl("");
    setFilteredUrl("");
    setOriginalWave(null);
    setFilteredWave(null);
  }

  // Upload audio file.
  function handleFileChange(event) {
    const selectedFile = event.target.files?.[0];

    setError("");
    resetResults();

    if (!selectedFile) return;

    const validAudio =
      selectedFile.type.startsWith("audio/") ||
      /\.(mp3|wav|m4a|ogg|webm|aac|flac)$/i.test(selectedFile.name);

    if (!validAudio) {
      setError("Please select a valid audio file.");
      setFile(null);
      event.target.value = "";
      return;
    }

    if (selectedFile.size === 0) {
      setError("The selected audio file is empty.");
      setFile(null);
      event.target.value = "";
      return;
    }

    setFile(selectedFile);
  }

  // Select a supported microphone recording format.
  function getSupportedRecordingFormat() {
    const formats = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];

    for (const format of formats) {
      if (MediaRecorder.isTypeSupported(format)) {
        return format;
      }
    }

    return "";
  }

  // Start microphone recording.
  async function startRecording() {
    try {
      setError("");
      setFile(null);
      resetResults();

      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        throw new Error("Audio recording is not supported by this browser.");
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = getSupportedRecordingFormat();

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = (event) => {
        setError(event.error?.message || "Microphone recording failed.");

        setRecording(false);
      };

      recorder.onstop = () => {
        const recordingBlob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });

        if (recordingBlob.size === 0) {
          setError("No audio was recorded. Please try again.");
          setRecording(false);
          return;
        }

        const extension = recordingBlob.type.includes("webm")
          ? "webm"
          : recordingBlob.type.includes("mp4")
            ? "m4a"
            : "audio";

        const recordingFile = new File(
          [recordingBlob],
          `microphone-recording.${extension}`,
          {
            type: recordingBlob.type,
          },
        );

        console.log("Recording MIME type:", recordingFile.type);
        console.log("Recording size:", recordingFile.size);

        setFile(recordingFile);

        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;

        setRecording(false);
      };

      // Request audio chunks periodically.
      recorder.start(250);

      setRecording(true);
    } catch (err) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;

      setRecording(false);

      setError(err.message || "Could not start microphone recording.");
    }
  }

  // Stop recording.
  function stopRecording() {
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
    }
  }

  // Generate waveform data from decoded audio.
  async function getWaveformData(audioBlob) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) {
      throw new Error("Web Audio API is not supported.");
    }

    const context = new AudioContextClass();

    try {
      const arrayBuffer = await audioBlob.arrayBuffer();

      const buffer = await context.decodeAudioData(arrayBuffer);

      const samples = buffer.length;
      const stride = Math.max(1, Math.ceil(samples / 2000));

      const x = [];
      const y = [];

      const channels = [];

      for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
        channels.push(buffer.getChannelData(channel));
      }

      for (let i = 0; i < samples; i += stride) {
        let value = 0;

        for (let channel = 0; channel < channels.length; channel++) {
          value += channels[channel][i] / channels.length;
        }

        x.push(i / buffer.sampleRate);
        y.push(value);
      }

      return { x, y };
    } finally {
      await context.close();
    }
  }

  // Main audio filtering function.
  async function handleFilterAudio() {
    if (!file) {
      setError("Please upload or record audio first.");
      return;
    }

    if (loading || recording) return;

    const startTime = Date.now();

    if (loadingTimerRef.current) {
      clearTimeout(loadingTimerRef.current);
    }

    setLoading(true);
    setProcessingStep(1);
    setError("");

    resetResults();

    try {
      // STEP 1: Convert input audio into WAV.
      console.log("Converting audio:", file.type, file.size);

      const wavBlob = await convertToWav(file);

      const wavFile = new File([wavBlob], "audio.wav", { type: "audio/wav" });

      console.log("WAV conversion successful:", wavFile.size);

      // STEP 2: Apply the designed digital filter.
      setProcessingStep(2);

      const filteredBlob = await filterAudio(wavFile);

      // STEP 3: Create playback URLs.
      setProcessingStep(3);

      const newOriginalUrl = URL.createObjectURL(wavBlob);
      const newFilteredUrl = URL.createObjectURL(filteredBlob);

      originalUrlRef.current = newOriginalUrl;
      filteredUrlRef.current = newFilteredUrl;

      setOriginalUrl(newOriginalUrl);
      setFilteredUrl(newFilteredUrl);

      // STEP 4: Generate both waveforms from WAV files.
      const [originalData, filteredData] = await Promise.all([
        getWaveformData(wavBlob),
        getWaveformData(filteredBlob),
      ]);

      setOriginalWave(originalData);
      setFilteredWave(filteredData);

      console.log("Audio filtering completed successfully.");
    } catch (err) {
      console.error("Audio filtering error:", err);

      resetResults();

      setError(err.message || "Audio filtering failed.");
    } finally {
      const elapsedTime = Date.now() - startTime;
      const remainingTime = Math.max(0, 4000 - elapsedTime);

      loadingTimerRef.current = setTimeout(() => {
        setLoading(false);
        setProcessingStep(0);
        loadingTimerRef.current = null;
      }, remainingTime);
    }
  }

  // Scroll to results after processing.
  useEffect(() => {
    if (
      !loading &&
      originalUrl &&
      filteredUrl &&
      originalWave &&
      filteredWave
    ) {
      requestAnimationFrame(() => {
        resultsRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    }
  }, [loading, originalUrl, filteredUrl, originalWave, filteredWave]);

  // Download filtered audio.
  function downloadFilteredAudio() {
    if (!filteredUrl) return;

    const link = document.createElement("a");

    link.href = filteredUrl;
    link.download = "filtered_audio.wav";

    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  // Common Plotly chart layout.
  const chartLayout = {
    autosize: true,
    paper_bgcolor: "rgba(0,0,0,0)",
    plot_bgcolor: "rgba(0,0,0,0)",
    font: {
      color: "#cbd5e1",
    },
    margin: {
      l: 55,
      r: 20,
      t: 50,
      b: 50,
    },
    xaxis: {
      title: "Time (seconds)",
      gridcolor: "rgba(148,163,184,0.15)",
      zerolinecolor: "rgba(148,163,184,0.2)",
    },
    yaxis: {
      title: "Amplitude",
      gridcolor: "rgba(148,163,184,0.15)",
      zerolinecolor: "rgba(148,163,184,0.2)",
    },
  };

  return (
    <section className="audio-filter">
      {/* FULL SCREEN PROCESSING OVERLAY */}

      {loading && (
        <div className="audio-processing-overlay">
          <div className="audio-processing-content">
            <div className="processing-animation">
              <div className="processing-ring"></div>
              <div className="processing-ring processing-ring-two"></div>

              <div className="processing-mic">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="9" y="2" width="6" height="13" rx="3" />
                  <path d="M5 10v2a7 7 0 0 0 14 0v-2" />
                  <path d="M12 19v3" />
                  <path d="M8 22h8" />
                </svg>
              </div>

              <span className="sound-wave wave-left"></span>
              <span className="sound-wave wave-right"></span>
            </div>

            <p className="processing-eyebrow">FILTERLAB / AUDIO ENGINE</p>

            <h2>Filtering Audio</h2>

            <p className="processing-description">
              {processingStep === 1 && "Preparing your audio signal..."}

              {processingStep === 2 && "Applying your digital filter..."}

              {processingStep === 3 && "Generating filtered waveform..."}
            </p>

            <div className="processing-progress">
              <span
                style={{
                  width: `${processingStep * 33.33}%`,
                }}
              />
            </div>

            <span className="processing-footer">
              PLEASE WAIT · PROCESSING SIGNAL
            </span>
          </div>
        </div>
      )}

      {/* AUDIO UPLOAD */}

      <div className="audio-filter-heading">
        <div>
          <p className="audio-filter-eyebrow">AUDIO PROCESSING / SP—03</p>

          <h3>Audio Upload & Recording</h3>

          <p>Upload an audio file or record a signal using your microphone.</p>
        </div>

        <span className="audio-filter-icon">♫</span>
      </div>

      <div className="audio-upload-controls">
        <label className="audio-file-label">
          <span>⇧</span>
          Choose Audio File
          <input
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm"
            onChange={handleFileChange}
            disabled={loading || recording}
          />
        </label>

        {!recording ? (
          <button
            type="button"
            className="audio-record-button"
            onClick={startRecording}
            disabled={loading}
          >
            <span className="audio-button-dot"></span>
            Start Recording
          </button>
        ) : (
          <button
            type="button"
            className="audio-stop-button"
            onClick={stopRecording}
          >
            <span className="audio-button-dot"></span>
            Stop Recording
          </button>
        )}
      </div>

      {recording && (
        <div className="audio-recording-status">
          <span className="audio-status-pulse"></span>
          Recording in progress...
        </div>
      )}

      {file && (
        <div className="audio-selected-file">
          <span>♫</span>

          <div>
            <small>SELECTED AUDIO</small>
            <strong>{file.name}</strong>
          </div>
        </div>
      )}

      <button
        type="button"
        className="audio-filter-button"
        onClick={handleFilterAudio}
        disabled={!file || loading || recording}
      >
        {loading ? "Processing Audio..." : "Filter Audio"}
        <span>→</span>
      </button>

      {error && (
        <p className="audio-filter-error" role="alert">
          {error}
        </p>
      )}

      {/* FILTERING RESULTS */}

      {originalUrl && filteredUrl && (
        <div
          className="audio-filter-results"
          ref={resultsRef}
          id="audio-results"
        >
          <div className="audio-results-heading">
            <div>
              <p className="audio-filter-eyebrow">PROCESSING OUTPUT</p>

              <h3>Audio Filtering Results</h3>
            </div>

            <span className="audio-success-label">✓ Completed</span>
          </div>

          {/* AUDIO PLAYERS */}

          <div className="audio-player-grid">
            <div className="audio-player-card">
              <span className="audio-player-number">01 / INPUT</span>

              <h4>Original Audio</h4>

              <audio controls src={originalUrl} />
            </div>

            <div className="audio-player-card">
              <span className="audio-player-number">02 / OUTPUT</span>

              <h4>Filtered Audio</h4>

              <audio controls src={filteredUrl} />
            </div>
          </div>

          {/* ORIGINAL WAVEFORM */}

          {originalWave && (
            <div className="audio-wave-chart">
              <Plot
                data={[
                  {
                    x: originalWave.x,
                    y: originalWave.y,
                    type: "scatter",
                    mode: "lines",
                    name: "Original",
                    line: {
                      color: "#38bdf8",
                      width: 1.4,
                    },
                  },
                ]}
                layout={{
                  ...chartLayout,
                  title: "Original Audio Waveform",
                }}
                useResizeHandler
                style={{
                  width: "100%",
                  height: "350px",
                }}
                config={{
                  responsive: true,
                  displaylogo: false,
                }}
              />
            </div>
          )}

          {/* FILTERED WAVEFORM */}

          {filteredWave && (
            <div className="audio-wave-chart">
              <Plot
                data={[
                  {
                    x: filteredWave.x,
                    y: filteredWave.y,
                    type: "scatter",
                    mode: "lines",
                    name: "Filtered",
                    line: {
                      color: "#34d399",
                      width: 1.4,
                    },
                  },
                ]}
                layout={{
                  ...chartLayout,
                  title: "Filtered Audio Waveform",
                }}
                useResizeHandler
                style={{
                  width: "100%",
                  height: "350px",
                }}
                config={{
                  responsive: true,
                  displaylogo: false,
                }}
              />
            </div>
          )}

          {/* DOWNLOAD */}

          <button
            type="button"
            className="audio-download-button"
            onClick={downloadFilteredAudio}
          >
            ↓ Download Filtered Audio (WAV)
          </button>
        </div>
      )}
    </section>
  );
}

export default AudioFilter;
