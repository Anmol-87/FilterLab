export async function convertToWav(audioFile) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;

  if (!AudioContextClass) {
    throw new Error("Your browser does not support audio processing.");
  }

  if (!audioFile || audioFile.size === 0) {
    throw new Error("The audio file is empty. Please record again.");
  }

  const audioContext = new AudioContextClass();

  try {
    if (audioContext.state === "suspended") {
      await audioContext.resume();
    }

    const fileBuffer = await audioFile.arrayBuffer();

    let audioBuffer;

    try {
      audioBuffer = await audioContext.decodeAudioData(fileBuffer);
    } catch (error) {
      console.error("Audio decoding failed:", error);
      console.error("File type:", audioFile.type);
      console.error("File size:", audioFile.size);

    throw new Error(
      `Unable to decode ${audioFile.type || "this audio format"}. ` +
        "Try recording again or uploading a WAV/MP3 file.",
      { cause: error },
    );
    }

    const sampleRate = audioBuffer.sampleRate;
    const numberOfChannels = audioBuffer.numberOfChannels;
    const numberOfSamples = audioBuffer.length;

    // Convert stereo or multichannel audio to mono.
    const monoSamples = new Float32Array(numberOfSamples);

    for (let channel = 0; channel < numberOfChannels; channel++) {
      const channelData = audioBuffer.getChannelData(channel);

      for (let i = 0; i < numberOfSamples; i++) {
        monoSamples[i] += channelData[i] / numberOfChannels;
      }
    }

    // Create a standard 16-bit PCM WAV file.
    const bytesPerSample = 2;
    const dataSize = numberOfSamples * bytesPerSample;

    const wavBuffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(wavBuffer);

    function writeString(offset, value) {
      for (let i = 0; i < value.length; i++) {
        view.setUint8(offset + i, value.charCodeAt(i));
      }
    }

    writeString(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeString(8, "WAVE");

    writeString(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * bytesPerSample, true);
    view.setUint16(32, bytesPerSample, true);
    view.setUint16(34, 16, true);

    writeString(36, "data");
    view.setUint32(40, dataSize, true);

    let offset = 44;

    for (let i = 0; i < numberOfSamples; i++) {
      const sample = Math.max(-1, Math.min(1, monoSamples[i]));

      const pcmValue = sample < 0 ? sample * 32768 : sample * 32767;

      view.setInt16(offset, pcmValue, true);
      offset += bytesPerSample;
    }

    return new Blob([wavBuffer], {
      type: "audio/wav",
    });
  } finally {
    await audioContext.close();
  }
}
