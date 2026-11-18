import { useCallback, useEffect, useRef, useState } from 'react';

/** Record a voice clip and keep it until it is sent with the rest; nothing leaves the phone on stop. */
export function useVoiceClip(onDenied: () => void) {
  const [clip, setClip] = useState<Blob | null>(null);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stop = useCallback(() => {
    if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop();
    if (timer.current) clearInterval(timer.current);
    setRecording(false);
  }, []);

  const start = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunks, { type: 'audio/webm' });
        if (blob.size > 0) setClip(blob);
      };
      rec.start();
      recorder.current = rec;
      setClip(null);
      setSeconds(0);
      setRecording(true);
      timer.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch {
      onDenied();
    }
  }, [onDenied]);

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
  }, []);

  return { clip, recording, seconds, start, stop, clear: () => setClip(null) };
}
