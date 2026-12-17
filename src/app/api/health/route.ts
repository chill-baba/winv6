import { NextResponse } from "next/server";
import { isStorageConfigured } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  const hasBotToken = Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
  const hasGroupChat = Boolean(process.env.TELEGRAM_CHAT_ID?.trim());
  const hasPersonalChat = Boolean(process.env.TELEGRAM_PERSONAL_CHAT_ID?.trim());

  return NextResponse.json({
    ok: true,
    status: "healthy",
    env: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "development",
    telegram: {
      configured: hasBotToken && (hasGroupChat || hasPersonalChat),
      groupConfigured: hasGroupChat,
      personalConfigured: hasPersonalChat,
    },
    storageConfigured: isStorageConfigured(),
    timestamp: new Date().toISOString(),
  });
}
