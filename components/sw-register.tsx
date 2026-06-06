"use client";

import { useEffect } from "react";

/** Registers the service worker once on the client. */
export function SwRegister() {
  useEffect(() => {
    if (
      typeof navigator !== "undefined" &&
      "serviceWorker" in navigator &&
      process.env.NODE_ENV === "production"
    ) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // registration is best-effort
      });
    }
  }, []);
  return null;
}
