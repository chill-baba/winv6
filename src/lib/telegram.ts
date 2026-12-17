import type { SupabaseClient } from "@supabase/supabase-js";

const TELEGRAM_API_BASE = "https://api.telegram.org";
const TELEGRAM_REQUEST_TIMEOUT_MS = 4_500;
const MAX_PREVIEW_TEXT_CHARS = 3_400;

export interface TelegramCapturePayload {
  sessionId: string;
  plainText: string;
  sourcePath: string;
  updatedAt?: Date;
}

interface TelegramConfig {
  botToken: string;
  chatId: string;
  threadId?: number;
}

interface SessionSyncState {
  messageId?: number;
  lastText?: string;
  inFlight?: Promise<void>;
  pending?: TelegramCapturePayload;
  cooldownUntil?: number;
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

const globalForTelegram = globalThis as typeof globalThis & {
  __telegramSessionSyncMap?: Map<string, SessionSyncState>;
};

const sessionSyncMap =
  globalForTelegram.__telegramSessionSyncMap ??
  new Map<string, SessionSyncState>();

if (!globalForTelegram.__telegramSessionSyncMap) {
  globalForTelegram.__telegramSessionSyncMap = sessionSyncMap;
}

function getTelegramConfig(): TelegramConfig | null {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "";
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim() ?? "";
  if (!botToken || !chatId) {
    return null;
  }

  const rawThreadId = process.env.TELEGRAM_THREAD_ID?.trim() ?? "";
  let threadId: number | undefined;
  if (rawThreadId) {
    const parsed = Number.parseInt(rawThreadId, 10);
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      threadId = parsed;
    }
  }

  return { botToken, chatId, threadId };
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

async function callTelegramMethod(
  botToken: string,
  method: "sendMessage" | "editMessageText",
  body: Record<string, unknown>
): Promise<TelegramApiResponse> {
  const response = await fetch(`${TELEGRAM_API_BASE}/bot${botToken}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TELEGRAM_REQUEST_TIMEOUT_MS),
  });

  const data = (await response.json().catch(() => null)) as TelegramApiResponse | null;
  if (!data) {
    return {
      ok: false,
      error_code: response.status,
      description: `Empty Telegram response (${response.status})`,
    };
  }
  return data;
}

async function loadStoredMessageId(
  supabase: SupabaseClient | null,
  sessionId: string
): Promise<number | undefined> {
  if (!supabase) return undefined;
  try {
    const { data, error } = await supabase
      .from("input_logs")
      .select("telegram_message_id")
      .eq("session_id", sessionId)
      .maybeSingle();

    if (error || !data) return undefined;
    const msgId = (data as { telegram_message_id?: unknown }).telegram_message_id;
    return typeof msgId === "number" && Number.isSafeInteger(msgId) && msgId > 0
      ? msgId
      : undefined;
  } catch {
    return undefined;
  }
}

async function persistMessageId(
  supabase: SupabaseClient | null,
  sessionId: string,
  messageId: number
): Promise<void> {
  if (!supabase) return;
  try {
    await supabase
      .from("input_logs")
      .update({ telegram_message_id: messageId })
      .eq("session_id", sessionId);
  } catch {
    // Non-fatal: schema migration for telegram_message_id may not be applied yet
  }
}

async function deliverSingleUpdate(
  config: TelegramConfig,
  supabase: SupabaseClient | null,
  state: SessionSyncState,
  payload: TelegramCapturePayload
): Promise<void> {
  if (!payload.plainText) return;
  if (state.lastText === payload.plainText && state.messageId) return;
  if (state.cooldownUntil && Date.now() < state.cooldownUntil) return;

  if (!state.messageId) {
    state.messageId = await loadStoredMessageId(supabase, payload.sessionId);
  }

  const htmlText = formatCaptureMessageHtml(payload);

  if (state.messageId) {
    const editRes = await callTelegramMethod(config.botToken, "editMessageText", {
      chat_id: config.chatId,
      message_id: state.messageId,
      text: htmlText,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    });

    if (editRes.ok) {
      state.lastText = payload.plainText;
      return;
    }

    const desc = (editRes.description ?? "").toLowerCase();
    if (desc.includes("message is not modified")) {
      state.lastText = payload.plainText;
      return;
    }

    if (editRes.error_code === 429 && editRes.parameters?.retry_after) {
      state.cooldownUntil = Date.now() + editRes.parameters.retry_after * 1000;
      console.warn(
        `[telegram] Rate limited; pausing updates for ${editRes.parameters.retry_after}s`
      );
      return;
    }

    // If the original message was deleted or invalid, fall back to sending a new one
    if (
      desc.includes("message to edit not found") ||
      desc.includes("message_id_invalid")
    ) {
      state.messageId = undefined;
    } else {
      console.warn("[telegram] editMessageText failed:", editRes.description);
      return;
    }
  }

  const sendBody: Record<string, unknown> = {
    chat_id: config.chatId,
    text: htmlText,
    parse_mode: "HTML",
    disable_web_page_preview: true,
  };
  if (config.threadId) {
    sendBody.message_thread_id = config.threadId;
  }

  const sendRes = await callTelegramMethod(config.botToken, "sendMessage", sendBody);
  if (sendRes.ok && sendRes.result?.message_id) {
    state.messageId = sendRes.result.message_id;
    state.lastText = payload.plainText;
    await persistMessageId(supabase, payload.sessionId, sendRes.result.message_id);
    return;
  }

  if (sendRes.error_code === 429 && sendRes.parameters?.retry_after) {
    state.cooldownUntil = Date.now() + sendRes.parameters.retry_after * 1000;
  }

  console.warn("[telegram] sendMessage failed:", sendRes.description ?? sendRes);
}

/**
 * Sends or live-edits a single Telegram group message for a capture session.
 * Never throws; failures are logged so /api/capture stays unaffected.
 */
export async function syncCapturedInputToTelegram(
  payload: TelegramCapturePayload,
  supabase: SupabaseClient | null = null
): Promise<void> {
  const config = getTelegramConfig();
  if (!config || !payload.plainText) {
    return;
  }

  let state = sessionSyncMap.get(payload.sessionId);
  if (!state) {
    state = {};
    sessionSyncMap.set(payload.sessionId, state);
    // Keep memory bounded for long-running processes
    if (sessionSyncMap.size > 1_000) {
      const oldestKey = sessionSyncMap.keys().next().value;
      if (oldestKey) sessionSyncMap.delete(oldestKey);
    }
  }

  if (state.inFlight) {
    state.pending = payload;
    await state.inFlight;
    return;
  }

  const run = (async () => {
    let next: TelegramCapturePayload | undefined = payload;
    while (next) {
      state.pending = undefined;
      try {
        await deliverSingleUpdate(config, supabase, state, next);
      } catch (err) {
        console.warn("[telegram] Unexpected sync error:", err);
      }
      next = state.pending;
    }
  })();

  state.inFlight = run;
  try {
    await run;
  } finally {
    if (state.inFlight === run) {
      state.inFlight = undefined;
    }
  }
}
