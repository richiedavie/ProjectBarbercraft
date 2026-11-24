"use client";

import * as React from "react";
import { Bell, BellOff } from "lucide-react";
import { copy } from "@/lib/copy";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function PushNotificationToggle() {
  const [status, setStatus] = React.useState<
    "loading" | "unsupported" | "unconfigured" | "denied" | "enabled" | "disabled"
  >("loading");
  const [publicKey, setPublicKey] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;

    async function init() {
      if (
        typeof window === "undefined" ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        if (active) setStatus("unsupported");
        return;
      }

      if (Notification.permission === "denied") {
        if (active) setStatus("denied");
        return;
      }

      try {
        const res = await fetch("/api/push/subscribe", { method: "GET" });
        if (!res.ok) {
          if (active) setStatus("unconfigured");
          return;
        }
        const json = await res.json();
        if (!json.configured || !json.publicKey) {
          if (active) setStatus("unconfigured");
          return;
        }

        if (active) setPublicKey(json.publicKey);

        const reg = await navigator.serviceWorker.ready;
        const existing = await reg.pushManager.getSubscription();
        if (active) {
          setStatus(existing ? "enabled" : "disabled");
        }
      } catch {
        if (active) setStatus("disabled");
      }
    }

    void init();
    return () => {
      active = false;
    };
  }, []);

  const handleEnable = async () => {
    if (!publicKey) return;
    setPending(true);
    setError(null);
    setFeedback(null);

    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "disabled");
        setPending(false);
        return;
      }

      const reg =
        (await navigator.serviceWorker.getRegistration("/")) ??
        (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;

      const existing = await reg.pushManager.getSubscription();
      const subscription =
        existing ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        }));

      const jsonSub = subscription.toJSON();
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: jsonSub.endpoint,
          keys: jsonSub.keys,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        setError(errJson.error || "Gagal menyimpan langganan notifikasi.");
        setPending(false);
        return;
      }

      setStatus("enabled");
      setFeedback(copy.webPush.enabledMsg);
    } catch (err: unknown) {
      const errName = err instanceof Error ? err.name : "";
      const errMsg = err instanceof Error ? err.message : "";
      if (errName === "AbortError" || errMsg.toLowerCase().includes("push service")) {
        setError(
          "Layanan push browser tidak tersedia (sering terjadi di mode Incognito, Brave yang mematikan Google Push Services di brave://settings/privacy, atau koneksi ke push service terblokir)."
        );
      } else if (errName === "NotAllowedError") {
        setStatus("denied");
        setError(copy.webPush.statusDenied);
      } else {
        setError(
          errMsg
            ? `Gagal mengaktifkan notifikasi push: ${errMsg}`
            : "Gagal mengaktifkan notifikasi push pada perangkat ini."
        );
      }
    } finally {
      setPending(false);
    }
  };

  const handleDisable = async () => {
    setPending(true);
    setError(null);
    setFeedback(null);

    try {
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        await fetch("/api/push/unsubscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: existing.endpoint }),
        });
        await existing.unsubscribe();
      }
      setStatus("disabled");
      setFeedback(copy.webPush.disabledMsg);
    } catch {
      setError("Gagal menonaktifkan notifikasi push.");
    } finally {
      setPending(false);
    }
  };

  const isEnabled = status === "enabled";

  return (
    <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 sm:p-6 space-y-3">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="space-y-1 flex-1 min-w-[220px]">
          <div className="flex items-center gap-2">
            {isEnabled ? (
              <Bell className="w-4 h-4 text-[#0F5C3A]" />
            ) : (
              <BellOff className="w-4 h-4 text-[#5C5C5C]" />
            )}
            <h2 className="text-sm font-bold text-[#1B1B1B]">
              {copy.webPush.cardTitle}
            </h2>
          </div>
          <p className="text-xs text-[#5C5C5C]">{copy.webPush.cardHint}</p>
        </div>

        <div className="shrink-0">
          {status === "enabled" && (
            <button
              type="button"
              onClick={handleDisable}
              disabled={pending}
              className="px-4 py-2 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-xs font-bold text-[#1B1B1B] hover:border-[#C0392B] hover:text-[#C0392B] disabled:opacity-50 cursor-pointer"
            >
              {pending ? copy.webPush.disablingBtn : copy.webPush.disableBtn}
            </button>
          )}
          {status === "disabled" && (
            <button
              type="button"
              onClick={handleEnable}
              disabled={pending}
              className="px-4 py-2 rounded-[8px] bg-[#F26B21] hover:bg-[#D85812] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {pending ? copy.webPush.enablingBtn : copy.webPush.enableBtn}
            </button>
          )}
        </div>
      </div>

      <div className="text-xs font-semibold">
        {status === "loading" && (
          <span className="text-[#5C5C5C]">Memeriksa dukungan perangkat...</span>
        )}
        {status === "enabled" && (
          <span className="text-[#0F5C3A]">{copy.webPush.statusActive}</span>
        )}
        {status === "disabled" && (
          <span className="text-[#5C5C5C]">{copy.webPush.statusInactive}</span>
        )}
        {status === "unsupported" && (
          <span className="text-[#5C5C5C]">{copy.webPush.statusUnsupported}</span>
        )}
        {status === "denied" && (
          <span className="text-[#C0392B]">{copy.webPush.statusDenied}</span>
        )}
        {status === "unconfigured" && (
          <span className="text-[#5C5C5C]">{copy.webPush.statusUnconfigured}</span>
        )}
      </div>

      {feedback && (
        <p className="text-xs font-medium text-[#0F5C3A]">{feedback}</p>
      )}
      {error && (
        <p className="text-xs font-medium text-[#C0392B]">{error}</p>
      )}
    </div>
  );
}

