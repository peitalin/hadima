// The learner's voice, recorded on this device. It never goes to the server.
export type VoiceRecorder = { stop: () => Promise<Blob> };

export function canRecord(): boolean {
  return (
    typeof MediaRecorder !== "undefined" &&
    navigator.mediaDevices?.getUserMedia !== undefined
  );
}

// The browser asks for the microphone the first time.
export async function startRecorder(): Promise<VoiceRecorder> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const recorder = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  const recorded = new Promise<Blob>((resolve) => {
    recorder.addEventListener("dataavailable", (event) => {
      chunks.push(event.data);
    });
    recorder.addEventListener(
      "stop",
      () => {
        // An iPhone plays sound quietly while the microphone is on.
        for (const track of stream.getTracks()) track.stop();
        resolve(new Blob(chunks, { type: recorder.mimeType || "audio/mp4" }));
      },
      { once: true },
    );
  });
  recorder.start();
  return {
    stop() {
      if (recorder.state !== "inactive") recorder.stop();
      return recorded;
    },
  };
}
