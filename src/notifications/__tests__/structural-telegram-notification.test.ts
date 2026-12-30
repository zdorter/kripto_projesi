import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  readTelegramConfigFromEnv,
  sendStructuralTelegramNotification,
} from "../structural-telegram-notification";

describe("structural-telegram-notification transport", () => {
  it("AD — missing Telegram configuration", async () => {
    const r = await sendStructuralTelegramNotification({
      config: { telegramBotToken: null, chatId: null },
      notification: { message: "test", summary: "test", fingerprint: "fp", symbol: "BTCUSDT" },
    });
    assert.equal(r.status, "FAILED");
    assert.equal(r.errorCategory, "NOT_CONFIGURED");
  });

  it("AE — fake Telegram success", async () => {
    const r = await sendStructuralTelegramNotification({
      config: { telegramBotToken: "TEST_BOT_TOKEN", chatId: "12345" },
      notification: { message: "hello", summary: "hello", fingerprint: "fp", symbol: "BTCUSDT" },
      fetchImpl: async () =>
        ({
          ok: true,
          status: 200,
          json: async () => ({ ok: true, result: { message_id: 99 } }),
        }) as Response,
    });
    assert.equal(r.status, "SENT");
    assert.equal(r.messageId, "99");
  });

  it("AF — Telegram API failure", async () => {
    const r = await sendStructuralTelegramNotification({
      config: { telegramBotToken: "TEST_BOT_TOKEN", chatId: "12345" },
      notification: { message: "hello", summary: "hello", fingerprint: "fp", symbol: "BTCUSDT" },
      fetchImpl: async () =>
        ({
          ok: false,
          status: 400,
          json: async () => ({ ok: false, description: "Bad Request: chat not found" }),
        }) as Response,
    });
    assert.equal(r.status, "FAILED");
    assert.equal(r.errorCategory, "TELEGRAM_API_ERROR");
    assert.ok(!JSON.stringify(r).includes("TEST_BOT_TOKEN"));
  });

  it("AG — network failure", async () => {
    const r = await sendStructuralTelegramNotification({
      config: { telegramBotToken: "TEST_BOT_TOKEN", chatId: "12345" },
      notification: { message: "hello", summary: "hello", fingerprint: "fp", symbol: "BTCUSDT" },
      fetchImpl: async () => {
        throw new Error("network down");
      },
    });
    assert.equal(r.status, "FAILED");
    assert.equal(r.errorCategory, "NETWORK_ERROR");
  });

  it("AI — timeout", async () => {
    const r = await sendStructuralTelegramNotification({
      config: { telegramBotToken: "TEST_BOT_TOKEN", chatId: "12345" },
      notification: { message: "hello", summary: "hello", fingerprint: "fp", symbol: "BTCUSDT" },
      fetchImpl: async () => {
        const err = new Error("The operation was aborted");
        err.name = "AbortError";
        throw err;
      },
      maxRetries: 0,
    });
    assert.equal(r.status, "FAILED");
    assert.equal(r.errorCategory, "TIMEOUT");
  });

  it("AH — rate limit", async () => {
    const r = await sendStructuralTelegramNotification({
      config: { telegramBotToken: "TEST_BOT_TOKEN", chatId: "12345" },
      notification: { message: "hello", summary: "hello", fingerprint: "fp", symbol: "BTCUSDT" },
      fetchImpl: async () =>
        ({
          ok: false,
          status: 429,
          json: async () => ({ ok: false, description: "Too Many Requests" }),
        }) as Response,
    });
    assert.equal(r.status, "FAILED");
    assert.equal(r.errorCategory, "RATE_LIMITED");
  });

  it("AJ — sanitized errors", async () => {
    const r = await sendStructuralTelegramNotification({
      config: { telegramBotToken: "TEST_BOT_TOKEN", chatId: "12345" },
      notification: { message: "hello", summary: "hello", fingerprint: "fp", symbol: "BTCUSDT" },
      fetchImpl: async () =>
        ({
          ok: false,
          status: 401,
          json: async () => ({ ok: false, description: "Unauthorized: bot123:SECRETTOKEN invalid" }),
        }) as Response,
    });
    assert.equal(r.errorCategory, "TELEGRAM_API_ERROR");
    assert.ok(!r.errorCode?.includes("SECRETTOKEN"));
  });

  it("AC — transport configuration from env", () => {
    const cfg = readTelegramConfigFromEnv({
      TELEGRAM_BOT_TOKEN: "TEST_BOT_TOKEN",
      TELEGRAM_CHAT_ID: "999",
    } as NodeJS.ProcessEnv);
    assert.equal(cfg.configured, true);
    assert.equal(cfg.chatId, "999");
  });
});
