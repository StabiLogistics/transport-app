import { useEffect, useState, useCallback, useRef } from "react";

const INACTIVITY_LIMIT_MS = 10 * 60 * 1000; // 10 minutes

function getTokenExpiryMs(token) {
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return payload.exp ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function useInactivityLogout(onLogout, isActive = true) {
  const [remainingSeconds, setRemainingSeconds] = useState(
    INACTIVITY_LIMIT_MS / 1000,
  );
  const lastActivityRef = useRef(Date.now());
  const loggedOutRef = useRef(false);

  const triggerLogout = useCallback(() => {
    if (loggedOutRef.current) return;
    loggedOutRef.current = true;
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    if (typeof onLogout === "function") {
      onLogout();
    } else {
      window.location.href = "/login";
    }
  }, [onLogout]);

  useEffect(() => {
    if (!isActive) return;

    loggedOutRef.current = false;
    lastActivityRef.current = Date.now();
    setRemainingSeconds(INACTIVITY_LIMIT_MS / 1000);

    const resetTimer = () => {
      lastActivityRef.current = Date.now();
      setRemainingSeconds(INACTIVITY_LIMIT_MS / 1000);
    };

    const activityEvents = [
      "mousedown",
      "mousemove",
      "keydown",
      "touchstart",
      "scroll",
      "click",
    ];

    activityEvents.forEach((evt) =>
      window.addEventListener(evt, resetTimer, { passive: true }),
    );

    const interval = setInterval(() => {
      const token = localStorage.getItem("token");
      const tokenExpMs = getTokenExpiryMs(token);

      // 1. Check if token is missing or expired
      if (!token || (tokenExpMs && Date.now() >= tokenExpMs)) {
        triggerLogout();
        return;
      }

      // 2. Check 10-minute inactivity window
      const elapsed = Date.now() - lastActivityRef.current;
      const leftMs = Math.max(0, INACTIVITY_LIMIT_MS - elapsed);
      setRemainingSeconds(Math.ceil(leftMs / 1000));

      if (leftMs <= 0) {
        triggerLogout();
      }
    }, 1000);

    return () => {
      clearInterval(interval);
      activityEvents.forEach((evt) =>
        window.removeEventListener(evt, resetTimer),
      );
    };
  }, [isActive, triggerLogout]);

  const minutes = String(Math.floor(remainingSeconds / 60)).padStart(2, "0");
  const seconds = String(remainingSeconds % 60).padStart(2, "0");

  return {
    remainingSeconds,
    formattedTime: `${minutes}:${seconds}`,
    isWarning: remainingSeconds <= 60, // turns amber/red in the final minute
  };
}
