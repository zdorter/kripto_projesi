import type {
  SendStructuralTelegramNotificationInput,
  SendStructuralTelegramNotificationResult,
  StructuralTelegramNotificationConfig,
  TelegramConfigFromEnv,
  TelegramTransportErrorCategory,
} from "./structural-telegram-notification-types";

const DEFAULT_MAX_RETRIES = 1;

export function readTelegramConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env
): TelegramConfigFromEnv {
  const telegramBotToken = env.TELEGRAM_BOT_TOKEN?.trim() || null;
  const chatId = env.TELEGRAM_CHAT_ID?.trim() || null;
  return {
    telegramBotToken,
    chatId,
    configured: Boolean(telegramBotToken && chatId),
  };
}

function resolveConfig(
  input: SendStructuralTelegramNotificationInput
): StructuralTelegramNotificationConfig {
  const fromEnv = readTelegramConfigFromEnv();
  return {
    telegramBotToken: input.config?.telegramBotToken ?? fromEnv.telegramBotToken,
    chatId: input.config?.chatId ?? fromEnv.chatId,
  };
}

function sanitizeErrorMessage(msg: string): string {
  return msg.replace(/bot\d+:[A-Za-z0-9_-]+/gi, "[REDACTED_TOKEN]");
}

export async function sendStructuralTelegramNotification(
  input: SendStructuralTelegramNotificationInput
): Promise<SendStructuralTelegramNotificationResult> {
  const cfg = resolveConfig(input);
  const token = cfg.telegramBotToken?.trim();
  const chatId = cfg.chatId?.trim();

  if (!token && !chatId) {
    return fail("NOT_CONFIGURED", "Telegram bot token and chat ID are not configured.");
  }
  if (!token || !chatId) {
    return fail("INVALID_CONFIGURATION", "Telegram configuration is incomplete.");
  }

  const fetchImpl = input.fetchImpl ?? globalThis.fetch;
  if (!fetchImpl) {
    return fail("NETWORK_ERROR", "Fetch is not available in this runtime.");
  }

  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  const body = {
    chat_id: chatId,
    text: input.notification.message || input.notification.summary,
    disable_web_page_preview: true,
  };

  const maxRetries = input.maxRetries ?? DEFAULT_MAX_RETRIES;
  let lastError: TelegramTransportErrorCategory = "UNKNOWN_ERROR";
  let lastCode = "UNKNOWN";

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15_000);
      const res = await fetchImpl(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const json = (await res.json()) as { ok?: boolean; result?: { message_id?: number }; description?: string };

      if (res.status === 429) {
        lastError = "RATE_LIMITED";
        lastCode = "429";
        break;
      }

      if (!res.ok || !json.ok) {
        const desc = sanitizeErrorMessage(json.description ?? `HTTP ${res.status}`);
        if (res.status >= 400 && res.status < 500) {
          return fail("TELEGRAM_API_ERROR", desc);
        }
        lastError = "TELEGRAM_API_ERROR";
        lastCode = String(res.status);
        continue;
      }

      return {
        status: "SENT",
        provider: "TELEGRAM",
        messageId: json.result?.message_id != null ? String(json.result.message_id) : null,
        errorCode: null,
        errorCategory: null,
      };
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        lastError = "TIMEOUT";
        lastCode = "TIMEOUT";
      } else {
        lastError = "NETWORK_ERROR";
        lastCode = "NETWORK";
      }
    }
  }

  return fail(lastError, lastCode);
}

function fail(
  category: TelegramTransportErrorCategory,
  code: string
): SendStructuralTelegramNotificationResult {
  return {
    status: "FAILED",
    provider: "TELEGRAM",
    messageId: null,
    errorCode: sanitizeErrorMessage(code),
    errorCategory: category,
  };
}
