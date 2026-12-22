"use client";

import { useEffect, useState } from "react";

/** Offline support. New versions wait for a tap, so an update never interrupts typing. */
export function ServiceWorker() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
    navigator.serviceWorker
      .register(`${base}/sw.js`, { scope: `${base}/`, updateViaCache: "none" })
      .then((registration) => {
        // Without a controller this is the first visit, not an update.
        const offer = () => navigator.serviceWorker.controller && registration.waiting && setWaiting(registration.waiting);
        offer();
        registration.addEventListener("updatefound", () =>
          registration.installing?.addEventListener("statechange", offer),
        );
      })
      .catch((error) => console.warn("Offline mode is unavailable:", error));
  }, []);

  if (!waiting) return null;
  const update = () => {
    navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
    waiting.postMessage("activate");
  };
  return (
    <div role="status" className="fixed inset-x-4 bottom-20 z-10 mx-auto flex max-w-md items-center justify-between gap-4 rounded-xl border border-line bg-surface p-3 pl-4 shadow-lg lg:bottom-6">
      A new version is ready.
      <button className="btn btn-primary" onClick={update}>Update now</button>
    </div>
  );
}
