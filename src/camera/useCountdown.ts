import { useCallback, useEffect, useRef, useState } from 'react';

export type CountdownState = 'idle' | 'running' | 'paused' | 'fired';

/**
 * Auto-starts when enabled. Pauses when `ready` is false; resumes when true.
 * Fires onComplete only when reaching 0 while ready.
 */
export function useCountdown(options: {
  initialSeconds: number;
  enabled: boolean;
  ready: boolean;
  onComplete: () => void;
}) {
  const { initialSeconds, enabled, ready, onComplete } = options;
  const [seconds, setSeconds] = useState(initialSeconds);
  const [state, setState] = useState<CountdownState>('idle');
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const secondsRef = useRef(seconds);
  secondsRef.current = seconds;

  const start = useCallback((from = initialSeconds) => {
    setSeconds(from);
    setState(readyRef.current ? 'running' : 'paused');
  }, [initialSeconds]);

  // Auto-start / reset when camera session enables or duration changes
  useEffect(() => {
    if (!enabled) {
      setSeconds(initialSeconds);
      setState('idle');
      return;
    }
    setSeconds(initialSeconds);
    setState(readyRef.current ? 'running' : 'paused');
  }, [enabled, initialSeconds]);

  // Pause / resume with readiness
  useEffect(() => {
    if (!enabled || state === 'fired' || state === 'idle') return;
    if (!ready) {
      setState('paused');
      return;
    }
    if (state === 'paused') {
      setState('running');
    }
  }, [ready, enabled, state]);

  // Tick
  useEffect(() => {
    if (state !== 'running') return;

    if (seconds <= 0) {
      if (readyRef.current) {
        setState('fired');
        onCompleteRef.current();
      } else {
        setState('paused');
      }
      return;
    }

    const id = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [state, seconds]);

  return {
    seconds,
    state,
    start,
    isRunning: state === 'running',
    isPaused: state === 'paused',
  };
}
