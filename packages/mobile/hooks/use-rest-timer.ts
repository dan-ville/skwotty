import { useState, useEffect, useRef, useCallback } from "react";
import * as Haptics from "expo-haptics";
import {
  scheduleRestTimerNotification,
  cancelNotification,
} from "../lib/notifications";

export function useRestTimer(defaultSeconds: number = 90) {
  const [restSeconds, setRestSeconds] = useState(0);
  const [isResting, setIsResting] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const notificationIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (isResting && restSeconds > 0) {
      intervalRef.current = setInterval(() => {
        setRestSeconds((s) => {
          if (s <= 1) {
            setIsResting(false);
            // Haptic notification when rest ends
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            // Notification will fire on its own, just clear the ref
            notificationIdRef.current = null;
            return 0;
          }
          return s - 1;
        });
      }, 1000);
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [isResting, restSeconds > 0]); // re-run when isResting changes or when seconds goes to 0

  // Cleanup notification on unmount
  useEffect(() => {
    return () => {
      if (notificationIdRef.current) {
        cancelNotification(notificationIdRef.current);
      }
    };
  }, []);

  const startRest = useCallback(
    (seconds?: number) => {
      const duration = seconds ?? defaultSeconds;
      if (duration <= 0) return;
      setRestSeconds(duration);
      setIsResting(true);
      // Schedule background notification
      scheduleRestTimerNotification(duration).then((id) => {
        notificationIdRef.current = id;
      });
    },
    [defaultSeconds]
  );

  const skipRest = useCallback(() => {
    setIsResting(false);
    setRestSeconds(0);
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    // Cancel pending notification
    if (notificationIdRef.current) {
      cancelNotification(notificationIdRef.current);
      notificationIdRef.current = null;
    }
  }, []);

  return { restSeconds, isResting, startRest, skipRest };
}
