const STORAGE_TIMEOUT_MS = 3_000;
const LOG_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

interface RedisRestConfig {
  url: string;
  token: string;
}

export interface StoredCaptureLog {
  sessionId: string;
  plainText: string;
  sourcePath: string;
  updatedAt: string;
}

function getRedisConfig(): RedisRestConfig | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ??
    process.env.KV_REST_API_URL ??
    ""
  )
    .trim()
    .replace(/\/+$/, "");

  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ??
    process.env.KV_REST_API_TOKEN ??
    ""
  ).trim();

  if (!url || !token) return null;
  return { url, token };
}

export function isStorageConfigured(): boolean {
  return getRedisConfig() !== null;
}

async function runRedisCommand<T = unknown>(
  config: RedisRestConfig,
  command: Array<string | number>
): Promise<T | null> {
  try {
    const res = await fetch(config.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
      signal: AbortSignal.timeout(STORAGE_TIMEOUT_MS),
    });

    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as {
      result?: T;
      error?: string;
    } | null;

    if (!data || data.error) return null;
    return data.result ?? null;
  } catch {
    return null;
  }
}

export async function saveCaptureLog(log: StoredCaptureLog): Promise<void> {
  const config = getRedisConfig();
  if (!config) return;

  await runRedisCommand(config, [
    "SET",
    `capture:${log.sessionId}`,
    JSON.stringify(log),
    "EX",
    LOG_TTL_SECONDS,
  ]);
}

export async function getTelegramMessageId(
  sessionId: string,
  chatId: string
): Promise<number | undefined> {
  const config = getRedisConfig();
  if (!config) return undefined;

  const raw = await runRedisCommand<string | number | null>(config, [
    "GET",
    `tg_msg:${sessionId}:${chatId}`,
  ]);
  if (raw === null || raw === undefined) return undefined;

  const parsed =
    typeof raw === "number" ? raw : Number.parseInt(String(raw), 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
}

export async function saveTelegramMessageId(
  sessionId: string,
  chatId: string,
  messageId: number
): Promise<void> {
  const config = getRedisConfig();
  if (!config) return;

  await runRedisCommand(config, [
    "SET",
    `tg_msg:${sessionId}:${chatId}`,
    String(messageId),
    "EX",
    LOG_TTL_SECONDS,
  ]);
}
