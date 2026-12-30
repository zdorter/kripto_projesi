import type { User } from "@supabase/supabase-js";
import type { TradeRecord, TradeSide } from "../trade-journal/trade-journal-types";
import {
  combineOptionalExit,
  parseDatetimeLocal,
  validateSymbol,
  validateTpSlOrder,
} from "../trade-journal/trade-journal-validation";
import {
  computeRealizedFields,
  applySimulatedAnalysis,
  tradeHasRealizedExit,
} from "../trade-journal/trade-journal-trade-build";
import { runHistoricalTpslAnalysis } from "../trade-journal/trade-journal-tpsl-analyzer";
import { mergePerformanceBoth } from "../trade-journal/trade-journal-stats";
import {
  parseImportJson,
  tradesToCsv,
  tradesToExportJson,
} from "../trade-journal/trade-journal-export";
import {
  createTradeJournalClient,
  deleteTrade,
  fetchAllTrades,
  insertTrade,
  readConfigFromWindow,
  subscribeAuth,
  updateTrade,
  type AuthState,
} from "../trade-journal/trade-journal-supabase";
import { marginEstimateUsdt } from "../trade-journal/trade-journal-pnl";

const PAGE_SIZE = 20;

let client: ReturnType<typeof createTradeJournalClient> | null = null;
let user: User | null = null;
let trades: TradeRecord[] = [];
let loading = false;
let errorMsg = "";
let authMode: "sign_in" | "sign_up" | "reset" = "sign_in";

let filterSymbol = "";
let filterSide: "" | TradeSide = "";
let filterResult = "";
let filterFrom = "";
let filterTo = "";
let page = 0;
let editing: TradeRecord | null = null;
let selectedId: string | null = null;
let analysisEndDate = "";
let analysisEndTime = "";

function $(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`#${id} missing`);
  }
  return el;
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtNum(n: number | null | undefined, d = 2): string {
  if (n == null || !Number.isFinite(n)) {
    return "—";
  }
  return n.toFixed(d);
}

function fmtDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString("tr-TR");
  } catch {
    return iso;
  }
}

function filteredTrades(): TradeRecord[] {
  let list = [...trades];
  if (filterSymbol.trim()) {
    const s = filterSymbol.trim().toUpperCase();
    list = list.filter((t) => t.symbol.includes(s));
  }
  if (filterSide) {
    list = list.filter((t) => t.side === filterSide);
  }
  if (filterResult) {
    list = list.filter((t) => {
      const r = t.resultType ?? t.simulatedResultType ?? "";
      return r === filterResult;
    });
  }
  if (filterFrom) {
    const ms = Date.parse(filterFrom);
    if (Number.isFinite(ms)) {
      list = list.filter((t) => Date.parse(t.entryDatetime) >= ms);
    }
  }
  if (filterTo) {
    const ms = Date.parse(filterTo + "T23:59:59");
    if (Number.isFinite(ms)) {
      list = list.filter((t) => Date.parse(t.entryDatetime) <= ms);
    }
  }
  list.sort(
    (a, b) =>
      Date.parse(b.entryDatetime) - Date.parse(a.entryDatetime)
  );
  return list;
}

function pagedTrades(): TradeRecord[] {
  const all = filteredTrades();
  const start = page * PAGE_SIZE;
  return all.slice(start, start + PAGE_SIZE);
}

function displayPnl(t: TradeRecord): string {
  if (t.realizedPnl != null) {
    return `${fmtNum(t.realizedPnl)} (gerçek)`;
  }
  if (t.simulatedPnl != null) {
    return `${fmtNum(t.simulatedPnl)} (sim)`;
  }
  return "—";
}

function renderSetupMissing(): void {
  $("tj-root").innerHTML = `
    <div class="tj-panel">
      <h1>Trade Journal — Yapılandırma gerekli</h1>
      <p>Supabase URL ve anon (publishable) key tanımlanmadı.</p>
      <ol>
        <li><code>trade-journal-config.example.js</code> dosyasını <code>trade-journal-config.js</code> olarak kopyalayın.</li>
        <li>Supabase proje URL ve anon key değerlerini girin.</li>
        <li><code>trade-journal.html</code> içinde script sırasına göre yükleyin.</li>
      </ol>
      <p>Detay: <code>docs/trade-journal-setup.md</code></p>
    </div>`;
}

function renderAuth(): string {
  const title =
    authMode === "sign_up"
      ? "Kayıt ol"
      : authMode === "reset"
        ? "Şifre sıfırlama"
        : "Giriş yap";
  return `
    <div class="tj-auth tj-panel">
      <h1>Trade Journal</h1>
      <p class="tj-muted">Manuel Binance Futures işlem günlüğü ve TP/SL geçmiş analizi.</p>
      <h2>${title}</h2>
      ${errorMsg ? `<p class="tj-error">${esc(errorMsg)}</p>` : ""}
      <label>E-posta<input type="email" id="tj-email" autocomplete="username" /></label>
      ${
        authMode !== "reset"
          ? `<label>Şifre<input type="password" id="tj-password" autocomplete="${authMode === "sign_up" ? "new-password" : "current-password"}" /></label>`
          : ""
      }
      <div class="tj-row">
        ${
          authMode === "sign_in"
            ? `<button type="button" id="tj-btn-signin">Giriş</button>
               <button type="button" class="tj-link" id="tj-btn-goto-signup">Kayıt ol</button>
               <button type="button" class="tj-link" id="tj-btn-goto-reset">Şifremi unuttum</button>`
            : authMode === "sign_up"
              ? `<button type="button" id="tj-btn-signup">Kayıt</button>
                 <button type="button" class="tj-link" id="tj-btn-goto-signin">Girişe dön</button>`
              : `<button type="button" id="tj-btn-reset">Sıfırlama e-postası gönder</button>
                 <button type="button" class="tj-link" id="tj-btn-goto-signin">Girişe dön</button>`
        }
      </div>
    </div>`;
}

function renderDashboard(): string {
  const { actual, simulated } = mergePerformanceBoth(trades);
  return `
    <section class="tj-panel">
      <h2>Performans özeti</h2>
      <p class="tj-muted">${esc(actual.winRateExplanation)}</p>
      <div class="tj-grid-stats">
        <div><span class="tj-label">Toplam</span><strong>${actual.totalTrades}</strong></div>
        <div><span class="tj-label">WIN</span><strong>${actual.winCount}</strong></div>
        <div><span class="tj-label">LOSS</span><strong>${actual.lossCount}</strong></div>
        <div><span class="tj-label">BE</span><strong>${actual.breakEvenCount}</strong></div>
        <div><span class="tj-label">Win Rate (gerçek)</span><strong>${actual.winRate != null ? (actual.winRate * 100).toFixed(1) + "%" : "—"}</strong></div>
        <div><span class="tj-label">Net PnL (gerçek)</span><strong>${fmtNum(actual.netPnlActual)} USDT</strong></div>
        <div><span class="tj-label">Net PnL (simüle)</span><strong>${fmtNum(simulated.netPnlSimulated)} USDT</strong></div>
        <div><span class="tj-label">Profit Factor (gerçek)</span><strong>${actual.profitFactor != null ? fmtNum(actual.profitFactor, 2) : "—"}</strong></div>
      </div>
      <details>
        <summary>Simüle istatistikler (TP/SL analizi)</summary>
        <p class="tj-muted">${esc(simulated.winRateExplanation)}</p>
        <p>Win Rate: ${simulated.winRate != null ? (simulated.winRate * 100).toFixed(1) + "%" : "—"} · AMBIGUOUS: ${simulated.ambiguousCount} · UNRESOLVED: ${simulated.unresolvedCount}</p>
      </details>
      <h3>Coin bazlı (gerçek Net PnL)</h3>
      <ul class="tj-muted">
        ${Object.entries(actual.bySymbol)
          .map(
            ([sym, v]) =>
              `<li>${esc(sym)}: ${v.count} işlem · ${fmtNum(v.netPnl)} USDT</li>`
          )
          .join("") || "<li>Henüz veri yok</li>"}
      </ul>
      <details>
        <summary>Aylık / günlük (gerçek)</summary>
        <p>Günlük: ${actual.daily.map((d) => `${d.period}: ${fmtNum(d.netPnl)}`).join(" · ") || "—"}</p>
        <p>Aylık: ${actual.monthly.map((d) => `${d.period}: ${fmtNum(d.netPnl)}`).join(" · ") || "—"}</p>
      </details>
    </section>`;
}

function renderForm(): string {
  const t = editing;
  const entryD = t ? t.entryDatetime.slice(0, 10) : "";
  const entryT = t
    ? new Date(t.entryDatetime).toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : "";
  const exitD = t?.exitDatetime ? t.exitDatetime.slice(0, 10) : "";
  const exitT = t?.exitDatetime
    ? new Date(t.exitDatetime).toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : "";
  return `
    <section class="tj-panel" id="tj-form-section">
      <h2>${t ? "İşlem düzenle" : "Yeni işlem"}</h2>
      <p class="tj-muted">Pozisyon değeri = toplam notional (USDT); kaldıraç PnL hesabında tekrar uygulanmaz.</p>
      <div class="tj-form-grid">
        <label>Coin / parite<input id="tj-f-symbol" value="${esc(t?.symbol ?? "")}" placeholder="BTCUSDT" /></label>
        <label>Taraf
          <select id="tj-f-side">
            <option value="LONG" ${t?.side === "LONG" ? "selected" : ""}>LONG</option>
            <option value="SHORT" ${t?.side === "SHORT" ? "selected" : ""}>SHORT</option>
          </select>
        </label>
        <label>Entry tarih<input type="date" id="tj-f-entry-date" value="${entryD}" /></label>
        <label>Entry saat<input type="time" id="tj-f-entry-time" value="${entryT}" /></label>
        <label>Entry fiyat<input type="number" step="any" id="tj-f-entry-price" value="${t?.entryPrice ?? ""}" /></label>
        <label>Take Profit<input type="number" step="any" id="tj-f-tp" value="${t?.takeProfit ?? ""}" /></label>
        <label>Stop Loss<input type="number" step="any" id="tj-f-sl" value="${t?.stopLoss ?? ""}" /></label>
        <label>Pozisyon (USDT notional)<input type="number" step="any" id="tj-f-pos" value="${t?.positionValue ?? ""}" /></label>
        <label>Kaldıraç (opsiyonel)<input type="number" step="any" id="tj-f-lev" value="${t?.leverage ?? ""}" /></label>
        <label>Exit tarih (opsiyonel)<input type="date" id="tj-f-exit-date" value="${exitD}" /></label>
        <label>Exit saat<input type="time" id="tj-f-exit-time" value="${exitT}" /></label>
        <label>Exit fiyat<input type="number" step="any" id="tj-f-exit-price" value="${t?.exitPrice ?? ""}" /></label>
        <label>Ücretler (USDT)<input type="number" step="any" id="tj-f-fees" value="${t?.fees ?? 0}" /></label>
        <label>Funding net (USDT, + alınan)<input type="number" step="any" id="tj-f-funding" value="${t?.funding ?? 0}" /></label>
        <label class="tj-full">Notlar<textarea id="tj-f-notes">${esc(t?.notes ?? "")}</textarea></label>
      </div>
      <div class="tj-row">
        <button type="button" id="tj-btn-save-draft">Taslak kaydet</button>
        <button type="button" id="tj-btn-save-full">Kaydet (tam)</button>
        ${t ? `<button type="button" class="tj-danger" id="tj-btn-cancel-edit">İptal</button>` : ""}
      </div>
    </section>`;
}

function renderTable(): string {
  const all = filteredTrades();
  const rows = pagedTrades();
  const totalPages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  return `
    <section class="tj-panel">
      <h2>İşlem geçmişi</h2>
      <div class="tj-filters tj-form-grid">
        <label>Coin filtresi<input id="tj-filter-symbol" value="${esc(filterSymbol)}" /></label>
        <label>Taraf<select id="tj-filter-side">
          <option value="">Tümü</option>
          <option value="LONG" ${filterSide === "LONG" ? "selected" : ""}>LONG</option>
          <option value="SHORT" ${filterSide === "SHORT" ? "selected" : ""}>SHORT</option>
        </select></label>
        <label>Sonuç<select id="tj-filter-result">
          <option value="">Tümü</option>
          ${["WIN", "LOSS", "BREAK_EVEN", "UNKNOWN", "AMBIGUOUS", "UNRESOLVED"]
            .map(
              (r) =>
                `<option value="${r}" ${filterResult === r ? "selected" : ""}>${r}</option>`
            )
            .join("")}
        </select></label>
        <label>Başlangıç<input type="date" id="tj-filter-from" value="${filterFrom}" /></label>
        <label>Bitiş<input type="date" id="tj-filter-to" value="${filterTo}" /></label>
      </div>
      <div class="tj-table-wrap">
        <table class="tj-table">
          <thead><tr>
            <th>Tarih</th><th>Coin</th><th>Side</th><th>Entry</th><th>TP</th><th>SL</th><th>Pozisyon</th><th>Durum</th><th>PnL</th><th></th>
          </tr></thead>
          <tbody>
            ${rows
              .map(
                (t) => `
              <tr data-id="${t.id}" class="${selectedId === t.id ? "tj-row-selected" : ""}">
                <td>${esc(fmtDate(t.entryDatetime))}</td>
                <td>${esc(t.symbol)}</td>
                <td>${t.side}</td>
                <td>${fmtNum(t.entryPrice, 4)}</td>
                <td>${fmtNum(t.takeProfit, 4)}</td>
                <td>${fmtNum(t.stopLoss, 4)}</td>
                <td>${fmtNum(t.positionValue, 0)}</td>
                <td>${esc(t.status)}</td>
                <td>${displayPnl(t)}</td>
                <td><button type="button" class="tj-link tj-edit" data-id="${t.id}">Düzenle</button></td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
      <div class="tj-row">
        <button type="button" id="tj-page-prev" ${page <= 0 ? "disabled" : ""}>Önceki</button>
        <span>Sayfa ${page + 1} / ${totalPages} (${all.length} kayıt)</span>
        <button type="button" id="tj-page-next" ${page + 1 >= totalPages ? "disabled" : ""}>Sonraki</button>
      </div>
    </section>`;
}

function renderDetail(): string {
  const t = trades.find((x) => x.id === selectedId);
  if (!t) {
    return "";
  }
  const margin = marginEstimateUsdt(t.positionValue, t.leverage);
  return `
    <section class="tj-panel">
      <h2>Detay & TP/SL analizi</h2>
      <p><strong>${esc(t.symbol)}</strong> ${t.side} · Entry ${fmtNum(t.entryPrice, 4)} @ ${esc(fmtDate(t.entryDatetime))}</p>
      <p class="tj-muted">Tahmini margin: ${margin != null ? fmtNum(margin, 2) + " USDT" : "—"} · RR: ${fmtNum(t.riskReward, 2)}</p>
      ${
        t.analysisStatus
          ? `<p>Analiz: <strong>${esc(t.analysisStatus)}</strong> · Simüle sonuç: ${esc(t.simulatedResultType ?? "—")} · ${esc(t.simulatedExitAt ? fmtDate(t.simulatedExitAt) : "")}</p>`
          : `<p class="tj-muted">Henüz geçmiş TP/SL analizi yok.</p>`
      }
      ${
        tradeHasRealizedExit(t)
          ? `<p class="tj-warn">Gerçekleşen exit kayıtlı — analiz yalnızca simüle alanları günceller.</p>`
          : ""
      }
      <div class="tj-form-grid">
        <label>Analiz bitiş tarihi<input type="date" id="tj-an-end-date" value="${analysisEndDate}" /></label>
        <label>Analiz bitiş saati<input type="time" id="tj-an-end-time" value="${analysisEndTime}" /></label>
      </div>
      <button type="button" id="tj-btn-analyze">Geçmiş TP/SL analizi çalıştır</button>
      <button type="button" class="tj-danger" id="tj-btn-delete">Sil (onaylı)</button>
    </section>`;
}

function renderExport(): string {
  return `
    <section class="tj-panel">
      <h2>Yedekleme</h2>
      <div class="tj-row">
        <button type="button" id="tj-btn-export-json">JSON dışa aktar</button>
        <button type="button" id="tj-btn-export-csv">CSV dışa aktar</button>
        <label class="tj-file">JSON içe aktar<input type="file" id="tj-import-file" accept="application/json,.json" /></label>
      </div>
    </section>`;
}

function renderMain(): void {
  $("tj-root").innerHTML = `
    <header class="tj-header">
      <h1>Trade Journal</h1>
      <p class="tj-muted">${user?.email ?? ""}</p>
      <button type="button" id="tj-btn-signout">Çıkış</button>
    </header>
    ${loading ? `<p class="tj-muted">Yükleniyor…</p>` : ""}
    ${errorMsg ? `<p class="tj-error">${esc(errorMsg)}</p>` : ""}
    ${renderDashboard()}
    ${renderForm()}
    ${renderTable()}
    ${renderDetail()}
    ${renderExport()}
  `;
  bindMainEvents();
}

function renderSignedOut(): void {
  $("tj-root").innerHTML = renderAuth();
  bindAuthEvents();
}

function bindAuthEvents(): void {
  $("tj-btn-goto-signup")?.addEventListener("click", () => {
    authMode = "sign_up";
    errorMsg = "";
    renderSignedOut();
  });
  $("tj-btn-goto-signin")?.addEventListener("click", () => {
    authMode = "sign_in";
    errorMsg = "";
    renderSignedOut();
  });
  $("tj-btn-goto-reset")?.addEventListener("click", () => {
    authMode = "reset";
    errorMsg = "";
    renderSignedOut();
  });
  $("tj-btn-signin")?.addEventListener("click", () => void doSignIn());
  $("tj-btn-signup")?.addEventListener("click", () => void doSignUp());
  $("tj-btn-reset")?.addEventListener("click", () => void doReset());
}

async function doSignIn(): Promise<void> {
  if (!client) {
    return;
  }
  errorMsg = "";
  loading = true;
  renderSignedOut();
  const email = (document.getElementById("tj-email") as HTMLInputElement).value;
  const password = (document.getElementById("tj-password") as HTMLInputElement)
    .value;
  const { error } = await client.auth.signInWithPassword({ email, password });
  loading = false;
  if (error) {
    errorMsg = error.message;
    renderSignedOut();
  }
}

async function doSignUp(): Promise<void> {
  if (!client) {
    return;
  }
  errorMsg = "";
  const email = (document.getElementById("tj-email") as HTMLInputElement).value;
  const password = (document.getElementById("tj-password") as HTMLInputElement)
    .value;
  const { error } = await client.auth.signUp({ email, password });
  if (error) {
    errorMsg = error.message;
    renderSignedOut();
  } else {
    errorMsg = "Kayıt gönderildi — e-posta onayı gerekebilir.";
    renderSignedOut();
  }
}

async function doReset(): Promise<void> {
  if (!client) {
    return;
  }
  const email = (document.getElementById("tj-email") as HTMLInputElement).value;
  const redirectTo = `${location.origin}${location.pathname}`;
  const { error } = await client.auth.resetPasswordForEmail(email, {
    redirectTo,
  });
  errorMsg = error ? error.message : "Sıfırlama bağlantısı e-postaya gönderildi.";
  renderSignedOut();
}

function readForm(draft: boolean): Partial<TradeRecord> {
  const symbol = validateSymbol(
    (document.getElementById("tj-f-symbol") as HTMLInputElement).value
  );
  const side = (document.getElementById("tj-f-side") as HTMLSelectElement)
    .value as TradeSide;
  const entryDatetime = parseDatetimeLocal(
    (document.getElementById("tj-f-entry-date") as HTMLInputElement).value,
    (document.getElementById("tj-f-entry-time") as HTMLInputElement).value
  );
  const entryPrice = Number(
    (document.getElementById("tj-f-entry-price") as HTMLInputElement).value
  );
  const tpRaw = (document.getElementById("tj-f-tp") as HTMLInputElement).value;
  const slRaw = (document.getElementById("tj-f-sl") as HTMLInputElement).value;
  const takeProfit = tpRaw ? Number(tpRaw) : null;
  const stopLoss = slRaw ? Number(slRaw) : null;
  const positionValue = Number(
    (document.getElementById("tj-f-pos") as HTMLInputElement).value
  );
  const levRaw = (document.getElementById("tj-f-lev") as HTMLInputElement).value;
  const leverage = levRaw ? Number(levRaw) : null;
  const exitDatetime = combineOptionalExit(
    (document.getElementById("tj-f-exit-date") as HTMLInputElement).value,
    (document.getElementById("tj-f-exit-time") as HTMLInputElement).value
  );
  const exitRaw = (document.getElementById("tj-f-exit-price") as HTMLInputElement)
    .value;
  const exitPrice = exitRaw ? Number(exitRaw) : null;
  const fees = Number(
    (document.getElementById("tj-f-fees") as HTMLInputElement).value || 0
  );
  const funding = Number(
    (document.getElementById("tj-f-funding") as HTMLInputElement).value || 0
  );
  const notes =
    (document.getElementById("tj-f-notes") as HTMLTextAreaElement).value ||
    null;
  if (!draft) {
    validateTpSlOrder(side, entryPrice, takeProfit, stopLoss, false);
    if (!Number.isFinite(entryPrice) || entryPrice <= 0) {
      throw new Error("Entry fiyatı pozitif olmalıdır");
    }
    if (!Number.isFinite(positionValue) || positionValue <= 0) {
      throw new Error("Pozisyon değeri pozitif olmalıdır");
    }
  }
  return {
    symbol,
    side,
    entryDatetime,
    entryPrice,
    takeProfit,
    stopLoss,
    positionValue,
    leverage,
    exitDatetime,
    exitPrice,
    fees,
    funding,
    notes,
  };
}

async function saveTrade(draft: boolean): Promise<void> {
  if (!client || !user) {
    return;
  }
  try {
    const f = readForm(draft);
    const status = draft ? "DRAFT" : f.exitPrice != null ? "CLOSED" : "OPEN";
    const realized = computeRealizedFields({
      side: f.side!,
      entryPrice: f.entryPrice!,
      exitPrice: f.exitPrice ?? null,
      positionValue: f.positionValue!,
      fees: f.fees ?? 0,
      funding: f.funding ?? 0,
      stopLoss: f.stopLoss ?? null,
      takeProfit: f.takeProfit ?? null,
    });
    const base: Omit<TradeRecord, "createdAt" | "updatedAt"> = {
      id: editing?.id ?? crypto.randomUUID(),
      userId: user.id,
      symbol: f.symbol!,
      side: f.side!,
      entryDatetime: f.entryDatetime!,
      entryPrice: f.entryPrice!,
      takeProfit: f.takeProfit ?? null,
      stopLoss: f.stopLoss ?? null,
      positionValue: f.positionValue!,
      leverage: f.leverage ?? null,
      exitDatetime: f.exitDatetime ?? null,
      exitPrice: f.exitPrice ?? null,
      fees: f.fees ?? 0,
      funding: f.funding ?? 0,
      status,
      resultType: realized.resultType,
      realizedPnl: realized.realizedPnl,
      simulatedPnl: editing?.simulatedPnl ?? null,
      simulatedResultType: editing?.simulatedResultType ?? null,
      simulatedExitAt: editing?.simulatedExitAt ?? null,
      simulatedExitPrice: editing?.simulatedExitPrice ?? null,
      analysisStatus: editing?.analysisStatus ?? null,
      riskReward: realized.riskReward,
      notes: f.notes ?? null,
    };
    if (editing) {
      await updateTrade(client, editing.id, base);
    } else {
      await insertTrade(client, user.id, base);
    }
    editing = null;
    errorMsg = "";
    await reloadTrades();
  } catch (e) {
    errorMsg = e instanceof Error ? e.message : "Kayıt hatası";
    renderMain();
  }
}

async function reloadTrades(): Promise<void> {
  if (!client) {
    return;
  }
  loading = true;
  renderMain();
  trades = await fetchAllTrades(client);
  loading = false;
  renderMain();
}

function bindMainEvents(): void {
  $("tj-btn-signout").addEventListener("click", () => {
    void client?.auth.signOut();
  });
  $("tj-btn-save-draft").addEventListener("click", () => void saveTrade(true));
  $("tj-btn-save-full").addEventListener("click", () => void saveTrade(false));
  $("tj-btn-cancel-edit")?.addEventListener("click", () => {
    editing = null;
    renderMain();
  });
  $("tj-filter-symbol").addEventListener("change", (e) => {
    filterSymbol = (e.target as HTMLInputElement).value;
    page = 0;
    renderMain();
  });
  $("tj-filter-side").addEventListener("change", (e) => {
    filterSide = (e.target as HTMLSelectElement).value as "" | TradeSide;
    page = 0;
    renderMain();
  });
  $("tj-filter-result").addEventListener("change", (e) => {
    filterResult = (e.target as HTMLSelectElement).value;
    page = 0;
    renderMain();
  });
  $("tj-filter-from").addEventListener("change", (e) => {
    filterFrom = (e.target as HTMLInputElement).value;
    page = 0;
    renderMain();
  });
  $("tj-filter-to").addEventListener("change", (e) => {
    filterTo = (e.target as HTMLInputElement).value;
    page = 0;
    renderMain();
  });
  $("tj-page-prev").addEventListener("click", () => {
    page = Math.max(0, page - 1);
    renderMain();
  });
  $("tj-page-next").addEventListener("click", () => {
    page++;
    renderMain();
  });
  document.querySelectorAll(".tj-edit").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const id = (e.currentTarget as HTMLElement).dataset.id!;
      editing = trades.find((t) => t.id === id) ?? null;
      selectedId = id;
      renderMain();
    });
  });
  document.querySelectorAll("tr[data-id]").forEach((tr) => {
    tr.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest(".tj-edit")) {
        return;
      }
      selectedId = (tr as HTMLElement).dataset.id ?? null;
      renderMain();
    });
  });
  $("tj-btn-analyze")?.addEventListener("click", () => void runAnalysis());
  $("tj-btn-delete")?.addEventListener("click", () => void removeSelected());
  $("tj-btn-export-json").addEventListener("click", () => {
    const blob = new Blob([tradesToExportJson(trades)], {
      type: "application/json",
    });
    downloadBlob(blob, "trade-journal-export.json");
  });
  $("tj-btn-export-csv").addEventListener("click", () => {
    const blob = new Blob([tradesToCsv(trades)], { type: "text/csv" });
    downloadBlob(blob, "trade-journal-export.csv");
  });
  $("tj-import-file").addEventListener("change", (e) => {
    void importFile((e.target as HTMLInputElement).files?.[0]);
  });
  $("tj-an-end-date")?.addEventListener("change", (e) => {
    analysisEndDate = (e.target as HTMLInputElement).value;
  });
  $("tj-an-end-time")?.addEventListener("change", (e) => {
    analysisEndTime = (e.target as HTMLInputElement).value;
  });
}

function downloadBlob(blob: Blob, name: string): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

async function importFile(file: File | undefined): Promise<void> {
  if (!file || !client || !user) {
    return;
  }
  const text = await file.text();
  const existing = new Set(trades.map((t) => t.id));
  const result = parseImportJson(text, { existingIds: existing });
  for (const t of result.trades) {
    const row = {
      ...t,
      id: crypto.randomUUID(),
      userId: user.id,
    };
    await insertTrade(client, user.id, row);
  }
  errorMsg =
    result.errors.length || result.duplicates.length
      ? `İçe aktarıldı: ${result.trades.length}; atlanan duplicate: ${result.duplicates.length}; hata: ${result.errors.join(", ")}`
      : `${result.trades.length} kayıt içe aktarıldı.`;
  await reloadTrades();
}

async function runAnalysis(): Promise<void> {
  if (!client || !selectedId) {
    return;
  }
  const t = trades.find((x) => x.id === selectedId);
  if (!t || t.takeProfit == null || t.stopLoss == null) {
    errorMsg = "TP/SL gerekli";
    renderMain();
    return;
  }
  let analysisEndMs: number | undefined;
  if (analysisEndDate) {
    const endIso = parseDatetimeLocal(
      analysisEndDate,
      analysisEndTime || "23:59"
    );
    analysisEndMs = Date.parse(endIso);
  }
  loading = true;
  renderMain();
  const result = await runHistoricalTpslAnalysis({
    symbol: t.symbol,
    side: t.side,
    entryDatetime: t.entryDatetime,
    entryPrice: t.entryPrice,
    takeProfit: t.takeProfit,
    stopLoss: t.stopLoss,
    positionValue: t.positionValue,
    fees: t.fees,
    funding: t.funding,
    analysisEndMs,
  });
  const patch = applySimulatedAnalysis(t, result);
  await updateTrade(client, t.id, patch);
  loading = false;
  errorMsg = result.message;
  await reloadTrades();
  selectedId = t.id;
}

async function removeSelected(): Promise<void> {
  if (!client || !selectedId) {
    return;
  }
  if (!confirm("Bu işlemi silmek istediğinize emin misiniz?")) {
    return;
  }
  await deleteTrade(client, selectedId);
  selectedId = null;
  await reloadTrades();
}

function onAuth(state: AuthState): void {
  if (state.status === "loading") {
    $("tj-root").innerHTML = `<p class="tj-muted">Oturum kontrol ediliyor…</p>`;
    return;
  }
  if (state.status === "signed_out") {
    user = null;
    trades = [];
    renderSignedOut();
    return;
  }
  user = state.user;
  void reloadTrades();
}

export function bootTradeJournalApp(): void {
  const config = readConfigFromWindow();
  if (!config) {
    renderSetupMissing();
    return;
  }
  client = createTradeJournalClient(config);
  subscribeAuth(client, onAuth);
}

bootTradeJournalApp();
