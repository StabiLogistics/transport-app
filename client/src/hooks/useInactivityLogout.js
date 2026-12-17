import { useState, useEffect, useRef } from "react";

const INACTIVITY_LIMIT_MS = 10 * 60 * 1000; // 10 minutes
const WARNING_THRESHOLD_S = 60; // pulse red in last 60s

export function useInactivityLogout(onLogout, enabled = true) {
  const [remainingSeconds, setRemainingSeconds] = useState(
    Math.ceil(INACTIVITY_LIMIT_MS / 1000),
  );
  const lastActivityRef = useRef(Date.now());
  const onLogoutRef = useRef(onLogout);
  const hasLoggedOutRef = useRef(false);

  useEffect(() => {
    onLogoutRef.current = onLogout;
  }, [onLogout]);

  useEffect(() => {
    if (!enabled) return;

    hasLoggedOutRef.current = false;
    lastActivityRef.current = Date.now();
    setRemainingSeconds(Math.ceil(INACTIVITY_LIMIT_MS / 1000));

    const triggerLogout = () => {
      if (hasLoggedOutRef.current) return;
      hasLoggedOutRef.current = true;

      localStorage.removeItem("token");
      localStorage.removeItem("user");

      if (typeof onLogoutRef.current === "function") {
        onLogoutRef.current();
      } else {
        window.location.replace("/login");
      }
    };

    const resetTimer = () => {
      if (hasLoggedOutRef.current) return;
      lastActivityRef.current = Date.now();
      setRemainingSeconds(Math.ceil(INACTIVITY_LIMIT_MS / 1000));
    };

    const events = [
      "mousedown",
      "mousemove",
      "keydown",
      "scroll",
      "touchstart",
      "touchmove",
      "click",
    ];
    events.forEach((evt) =>
      window.addEventListener(evt, resetTimer, { passive: true }),
    );

    const interval = setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      const remaining = Math.max(
        0,
        Math.ceil((INACTIVITY_LIMIT_MS - elapsed) / 1000),
      );
      setRemainingSeconds(remaining);

      if (remaining <= 0) {
        clearInterval(interval);
        triggerLogout();
      }
    }, 1000);

    return () => {
      clearInterval(interval);
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [enabled]);

  const mins = String(Math.floor(remainingSeconds / 60)).padStart(2, "0");
  const secs = String(remainingSeconds % 60).padStart(2, "0");

  return {
    remainingSeconds,
    formattedTime: `${mins}:${secs}`,
    isWarning: remainingSeconds <= WARNING_THRESHOLD_S,
  };
}
