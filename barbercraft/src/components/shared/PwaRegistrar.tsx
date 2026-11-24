"use client";

import * as React from "react";

export function PwaRegistrar() {
  React.useEffect(() => {
    if (
      typeof window !== "undefined" &&
      "serviceWorker" in navigator
    ) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Abaikan kegagalan registrasi SW di browser yang memblokir
      });
    }
  }, []);

  return null;
}

