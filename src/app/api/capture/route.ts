import { NextRequest, NextResponse } from "next/server";
import {
  buildPlainTextFromTokens,
  hasTextInput,
  sanitizeTokens,
} from "@/lib/input-tokens";
import { saveCaptureLog } from "@/lib/storage";
import { syncCapturedInputToTelegram } from "@/lib/telegram";

function sanitizeMessageIds(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const result: Record<string, number> = {};
  for (const [chatId, msgId] of Object.entries(raw)) {
    if (
      typeof msgId === "number" &&
      Number.isSafeInteger(msgId) &&
      msgId > 0
    ) {
      result[chatId] = msgId;
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

export async function POST(request: NextRequest) {
  let body: {
    sessionId?: string;
    tokens?: unknown;
    sourcePath?: string;
    messageIds?: unknown;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
  if (!sessionId || sessionId.length > 128) {
    return NextResponse.json({ error: "Invalid sessionId" }, { status: 400 });
  }

  const tokens = sanitizeTokens(body.tokens);
  if (tokens.length === 0 || !hasTextInput(tokens)) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  const plainText = buildPlainTextFromTokens(tokens);
  const sourcePath =
    typeof body.sourcePath === "string" && body.sourcePath.trim()
      ? body.sourcePath.trim().slice(0, 255)
      : "/";
  const now = new Date();

  await saveCaptureLog({
    sessionId,
    plainText,
    sourcePath,
    updatedAt: now.toISOString(),
  });

  const messageIds = await syncCapturedInputToTelegram({
    sessionId,
    plainText,
    sourcePath,
    updatedAt: now,
    knownMessageIds: sanitizeMessageIds(body.messageIds),
  });

  return NextResponse.json({ ok: true, messageIds });
}
