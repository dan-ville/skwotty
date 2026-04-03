
import { useState, useEffect, useCallback, useRef } from "react";

export function useTimer(isRunning: boolean, startTimeMs: number) {
  const startTimeMsRef = useRef(startTimeMs);
  startTimeMsRef.current = startTimeMs;

  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!isRunning) {
      setSeconds(0);
      return;
    }
    // Compute from the ref so the interval always reads the latest value
    const tick = () =>
      setSeconds(Math.max(0, Math.floor((Date.now() - startTimeMsRef.current) / 1000)));

    tick(); // sync immediately
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [isRunning]);

  return { seconds };
}

export function useRestTimer(defaultSeconds: number = 90) {
  const [restSeconds, setRestSeconds] = useState(0);
  const [isResting, setIsResting] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (isResting && restSeconds > 0) {
      intervalRef.current = setInterval(() => {
        setRestSeconds((s) => {
          if (s <= 1) {
            setIsResting(false);
            return 0;
          }
          return s - 1;
        });
      }, 1000);
    } else if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isResting, restSeconds]);

  const startRest = useCallback(
    (seconds?: number) => {
      setRestSeconds(seconds ?? defaultSeconds);
      setIsResting(true);
    },
    [defaultSeconds]
  );

  const skipRest = useCallback(() => {
    setRestSeconds(0);
    setIsResting(false);
  }, []);

  const adjustRest = useCallback((delta: number) => {
    setRestSeconds((s) => Math.max(0, s + delta));
  }, []);

  return { restSeconds, isResting, startRest, skipRest, adjustRest };
}

export function useLocalStorage<T>(key: string, initialValue: T) {
  const [storedValue, setStoredValue] = useState<T>(() => {
    if (typeof window === "undefined") return initialValue;
    try {
      const item = window.localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch {
      return initialValue;
    }
  });

  const setValue = useCallback(
    (value: T | ((val: T) => T)) => {
      const valueToStore =
        value instanceof Function ? value(storedValue) : value;
      setStoredValue(valueToStore);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(key, JSON.stringify(valueToStore));
      }
    },
    [key, storedValue]
  );

  return [storedValue, setValue] as const;
}

export function useAutoSave<T>(
  data: T,
  saveFn: (data: T) => Promise<void>,
  delayMs: number = 2000
) {
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousData = useRef<string>("");

  useEffect(() => {
    const serialized = JSON.stringify(data);
    if (serialized === previousData.current) return;
    previousData.current = serialized;

    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      saveFn(data);
    }, delayMs);

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [data, saveFn, delayMs]);
}
