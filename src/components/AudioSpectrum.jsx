import { useEffect, useRef } from "react";
import "./AudioSpectrum.css";

function AudioSpectrum({ analyser, running, title, color = "#4fdcff" }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas || !analyser || !running) return;

    const ctx = canvas.getContext("2d");
    const data = new Float32Array(analyser.frequencyBinCount);

    let animationId;

    const minDb = -90;
    const maxDb = 0;
    const minFrequency = 20;
    const maxFrequency = analyser.context.sampleRate / 2;

    function draw() {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const dpr = window.devicePixelRatio || 1;

      if (!width || !height) {
        animationId = requestAnimationFrame(draw);
        return;
      }

      if (
        canvas.width !== Math.round(width * dpr) ||
        canvas.height !== Math.round(height * dpr)
      ) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      analyser.getFloatFrequencyData(data);

      ctx.clearRect(0, 0, width, height);

      const left = 43;
      const right = 10;
      const top = 12;
      const bottom = 28;

      const graphWidth = width - left - right;
      const graphHeight = height - top - bottom;

      // Background
      ctx.fillStyle = "#0b1118";
      ctx.fillRect(0, 0, width, height);

      // Convert dB to vertical position
      function yForDb(db) {
        const value = Math.max(minDb, Math.min(maxDb, db));

        return top + ((maxDb - value) / (maxDb - minDb)) * graphHeight;
      }

      // Convert frequency to logarithmic horizontal position
      function xForFrequency(frequency) {
        const safeFrequency = Math.max(
          minFrequency,
          Math.min(maxFrequency, frequency),
        );

        const ratio =
          Math.log(safeFrequency / minFrequency) /
          Math.log(maxFrequency / minFrequency);

        return left + ratio * graphWidth;
      }

      // Horizontal dB grid
      ctx.font = "10px monospace";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";

      for (let db = 0; db >= minDb; db -= 15) {
        const y = yForDb(db);

        ctx.strokeStyle = "rgba(255,255,255,0.09)";
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(width - right, y);
        ctx.stroke();

        ctx.fillStyle = "#8795a3";
        ctx.fillText(`${db}`, left - 7, y);
      }

      // Frequency labels
      const frequencies = [
        20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000,
      ].filter((frequency) => frequency <= maxFrequency);

      ctx.textAlign = "center";
      ctx.textBaseline = "top";

      frequencies.forEach((frequency) => {
        const x = xForFrequency(frequency);

        ctx.strokeStyle = "rgba(255,255,255,0.07)";
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, top + graphHeight);
        ctx.stroke();

        ctx.fillStyle = "#8795a3";

        const label =
          frequency >= 1000 ? `${frequency / 1000}k` : `${frequency}`;

        ctx.fillText(label, x, height - bottom + 7);
      });

      // Spectrum bars
      const barCount = Math.min(110, Math.floor(graphWidth / 3));
      const barWidth = graphWidth / barCount;

      const gradient = ctx.createLinearGradient(0, top, 0, top + graphHeight);

      gradient.addColorStop(0, color);
      gradient.addColorStop(1, `${color}55`);

      ctx.fillStyle = gradient;

      for (let i = 0; i < barCount; i++) {
        const startRatio = i / barCount;
        const endRatio = (i + 1) / barCount;

        const startFrequency =
          minFrequency * Math.pow(maxFrequency / minFrequency, startRatio);

        const endFrequency =
          minFrequency * Math.pow(maxFrequency / minFrequency, endRatio);

        const startBin = Math.max(
          1,
          Math.floor(
            (startFrequency * analyser.fftSize) / analyser.context.sampleRate,
          ),
        );

        const endBin = Math.min(
          data.length - 1,
          Math.ceil(
            (endFrequency * analyser.fftSize) / analyser.context.sampleRate,
          ),
        );

        let peak = minDb;

        for (let bin = startBin; bin <= endBin; bin++) {
          if (Number.isFinite(data[bin])) {
            peak = Math.max(peak, data[bin]);
          }
        }

        const y = yForDb(peak);
        const barHeight = Math.max(1, top + graphHeight - y);

        const x = left + i * barWidth;

        ctx.fillRect(x + 0.5, y, Math.max(1, barWidth - 1), barHeight);
      }

      animationId = requestAnimationFrame(draw);
    }

    draw();

    return () => {
      cancelAnimationFrame(animationId);
    };
  }, [analyser, running, color]);

  return (
    <div className="audio-spectrum-panel">
      <div className="audio-spectrum-heading">
        <span className="audio-spectrum-dot" style={{ background: color }} />

        <h3>{title}</h3>

        <span className="audio-spectrum-live">
          {running ? "LIVE" : "STOPPED"}
        </span>
      </div>

      <canvas ref={canvasRef} className="audio-spectrum-canvas" />

      {!running && (
        <div className="audio-spectrum-overlay">
          Start microphone to view spectrum
        </div>
      )}

      <div className="audio-spectrum-axis-labels">
        <span>Frequency (Hz) · Log scale</span>
        <span>Amplitude (dB)</span>
      </div>
    </div>
  );
}

export default AudioSpectrum;
