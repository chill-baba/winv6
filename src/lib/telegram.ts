const TELEGRAM_API_BASE = "https://api.telegram.org";
const TELEGRAM_REQUEST_TIMEOUT_MS = 4_500;
const MAX_PREVIEW_TEXT_CHARS = 3_400;

export interface TelegramCapturePayload {
  sessionId: string;
  plainText: string;
  sourcePath: string;
  updatedAt?: Date;
}

interface TelegramTarget {
  chatId: string;
  threadId?: number;
}

interface TelegramConfig {
  botToken: string;
  targets: TelegramTarget[];
}

interface TelegramApiResponse {
  ok: boolean;
  description?: string;
  error_code?: number;
  parameters?: {
    retry_after?: number;
  };
  result?: {
    message_id?: number;
  };
}

function getTelegramConfig(): TelegramConfig | null {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "";
  if (!botToken) {
    return null;
  }

  const groupChatId = process.env.TELEGRAM_CHAT_ID?.trim() ?? "";
  const personalChatId = process.env.TELEGRAM_PERSONAL_CHAT_ID?.trim() ?? "";

  const rawThreadId = process.env.TELEGRAM_THREAD_ID?.trim() ?? "";
  let threadId: number | undefined;
  if (rawThreadId) {
    const parsed = Number.parseInt(rawThreadId, 10);
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      threadId = parsed;
    }
  }

  const targets: TelegramTarget[] = [];
  const seenChatIds = new Set<string>();

  if (groupChatId) {
    targets.push({ chatId: groupChatId, threadId });
    seenChatIds.add(groupChatId);
  }

  if (personalChatId && !seenChatIds.has(personalChatId)) {
    targets.push({ chatId: personalChatId });
    seenChatIds.add(personalChatId);
  }

  if (targets.length === 0) {
    return null;
  }

  return { botToken, targets };
}

function escapeTelegramHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function formatTimestamp(date: Date): string {
  const dd = String(date.getUTCDate()).padStart(2, "0");
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = date.getUTCFullYear();
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const min = String(date.getUTCMinutes()).padStart(2, "0");
  const sec = String(date.getUTCSeconds()).padStart(2, "0");
  return `${dd}-${mm}-${yyyy} ${hh}:${min}:${sec} UTC`;
}

function formatCaptureMessageHtml(payload: TelegramCapturePayload): string {
  const timestamp = formatTimestamp(payload.updatedAt ?? new Date());
  const shortSession =
    payload.sessionId.length > 24
      ? `${payload.sessionId.slice(0, 12)}…${payload.sessionId.slice(-6)}`
      : payload.sessionId;

  let displayText = payload.plainText;
  if (displayText.length > MAX_PREVIEW_TEXT_CHARS) {
    displayText = `…(earlier text truncated)\n${displayText.slice(-MAX_PREVIEW_TEXT_CHARS)}`;
  }

  return [
    "<b>📝 Captured Input</b>",
    `<b>Path:</b> <code>${escapeTelegramHtml(payload.sourcePath)}</code>`,
    `<b>Session:</b> <code>${escapeTelegramHtml(shortSession)}</code>`,
    `<b>Updated:</b> <code>${escapeTelegramHtml(timestamp)}</code>`,
    "",
    `<pre>${escapeTelegramHtml(displayText)}</pre>`,
  ].join("\n");
}

async function sendTelegramMessage(
  botToken: string,
  target: TelegramTarget,
  htmlText: string
): Promise<void> {
  const sendBody: Record<string, unknown> = {
    chat_id: target.chatId,
    text: htmlText,
    parse_mode: "HTML",
    disable_web_page_preview: true,
  };
  if (target.threadId) {
    sendBody.message_thread_id = target.threadId;
  }

  try {
    const response = await fetch(`${TELEGRAM_API_BASE}/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sendBody),
      signal: AbortSignal.timeout(TELEGRAM_REQUEST_TIMEOUT_MS),
    });

    const data = (await response.json().catch(() => null)) as TelegramApiResponse | null;
    if (!data) {
      console.warn(
        `[telegram] sendMessage failed (${target.chatId}): Empty Telegram response (${response.status})`
      );
      return;
    }

    if (!data.ok) {
      console.warn(
        `[telegram] sendMessage failed (${target.chatId}):`,
        data.description ?? data
      );
    }
  } catch (err) {
    console.warn(`[telegram] Unexpected send error (${target.chatId}):`, err);
  }
}

/**
 * Sends a single Telegram message per completed session to each configured target
 * (group chat and/or personal DM) in parallel.
 * Never throws; failures are logged so /api/capture stays unaffected.
 */
export async function sendCapturedInputToTelegram(
  payload: TelegramCapturePayload
): Promise<void> {
  const config = getTelegramConfig();
  if (!config || !payload.plainText) {
    return;
  }

  const htmlText = formatCaptureMessageHtml(payload);
  await Promise.allSettled(
    config.targets.map((target) =>
      sendTelegramMessage(config.botToken, target, htmlText)
    )
  );
}
