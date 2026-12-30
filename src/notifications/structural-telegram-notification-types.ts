import type { StructuralNotificationPayload } from "../wave/market-structure/market-structure-structural-notification-context-types";

export type TelegramTransportErrorCategory =
  | "NOT_CONFIGURED"
  | "INVALID_CONFIGURATION"
  | "NETWORK_ERROR"
  | "TELEGRAM_API_ERROR"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "UNKNOWN_ERROR";

export interface StructuralTelegramNotificationConfig {
  telegramBotToken?: string | null;
  chatId?: string | null;
}

export interface SendStructuralTelegramNotificationInput {
  config?: StructuralTelegramNotificationConfig;
  notification: Pick<StructuralNotificationPayload, "message" | "summary" | "fingerprint" | "symbol">;
  fetchImpl?: typeof fetch;
  maxRetries?: number;
}

export interface SendStructuralTelegramNotificationResult {
  status: "SENT" | "FAILED";
  provider: "TELEGRAM";
  messageId: string | null;
  errorCode: string | null;
  errorCategory: TelegramTransportErrorCategory | null;
}

export interface TelegramConfigFromEnv {
  telegramBotToken: string | null;
  chatId: string | null;
  configured: boolean;
}
