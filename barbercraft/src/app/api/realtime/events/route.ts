import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/better-auth";
import { prisma } from "@/lib/prisma";
import {
  matchesRealtimeTarget,
  subscribeRealtimeEvents,
  toRealtimeClientEvent,
} from "@/server/realtime/event-bus";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  let session = null;
  try {
    session = await auth.api.getSession({
      headers: request.headers,
    });
  } catch (err) {
    console.error("[realtime/events] Gagal membaca session:", err);
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      role: true,
      suspendedAt: true,
    },
  });

  if (!user || user.suspendedAt !== null || user.role === "UNASSIGNED") {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const encoder = new TextEncoder();
  let cleanedUp = false;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let unsubscribe: (() => void) | null = null;
  let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;

  const cleanup = (closeController = false) => {
    if (cleanedUp) return;
    cleanedUp = true;

    if (heartbeat) {
      clearInterval(heartbeat);
      heartbeat = null;
    }

    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }

    if (closeController && streamController) {
      try {
        streamController.close();
      } catch {
        // Stream may already be closed
      }
    }
  };

  const safeEnqueue = (chunk: string) => {
    if (cleanedUp || !streamController) return;
    try {
      streamController.enqueue(encoder.encode(chunk));
    } catch {
      cleanup(false);
    }
  };

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      streamController = controller;

      if (request.signal.aborted) {
        cleanup(true);
        return;
      }

      // Flush stream headers immediately through reverse proxies
      safeEnqueue("retry: 3000\n: connected\n\n");

      unsubscribe = subscribeRealtimeEvents((event) => {
        if (!matchesRealtimeTarget(event, { userId: user.id, role: user.role })) {
          return;
        }
        const clientEvent = toRealtimeClientEvent(event);
        safeEnqueue(
          `id: ${clientEvent.id}\ndata: ${JSON.stringify(clientEvent)}\n\n`
        );
      });

      heartbeat = setInterval(() => {
        safeEnqueue(": ping\n\n");
      }, 20_000);

      request.signal.addEventListener(
        "abort",
        () => {
          cleanup(true);
        },
        { once: true }
      );
    },
    cancel() {
      cleanup(false);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
