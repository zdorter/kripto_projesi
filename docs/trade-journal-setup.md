# Trade Journal — Supabase ve GitHub Pages

Manuel Binance Futures işlem günlüğü (`trade-journal.html`). Otomatik işlem yok; yalnızca kullanıcı kayıtları ve geçmiş TP/SL simülasyonu.

## 1. Supabase projesi

1. [Supabase Dashboard](https://supabase.com/dashboard) → **New project**.
2. **SQL Editor** → `supabase/migrations/001_trade_journal_trades.sql` içeriğini çalıştırın (tablo + RLS).
3. **Authentication → Providers** → Email etkin; isteğe bağlı e-posta onayı.
4. **Authentication → URL Configuration**:
   - **Site URL**: GitHub Pages kökünüz, örn. `https://zdorter.github.io/kripto_projesi/` (kendi org/repo yolunuza göre).
   - **Redirect URLs** (her satır ayrı):
     - `https://zdorter.github.io/kripto_projesi/trade-journal.html`
     - `http://localhost:3456/trade-journal.html` (yerel `serve` için)
   - Yerel URL’yi production Site URL olarak kullanmayın.

## 2. İstemci yapılandırması

1. **Project Settings → API** → Project URL ve **anon / publishable** key.
2. `trade-journal-config.example.js` → `trade-journal-config.js` kopyalayın; değerleri doldurun.
3. **Service role key’i asla** tarayıcıya koymayın.

RLS politikaları migration dosyasında: `auth.uid() = user_id` ile SELECT/INSERT/UPDATE/DELETE.

## 3. Yerel geliştirme

```bash
npm install
npm run build:wave-browser
npx serve -p 3456
```

Tarayıcı: `http://localhost:3456/trade-journal.html`

`trade-journal-config.js` kök dizinde olmalı (HTML ile aynı seviye).

## 4. GitHub Pages

1. `npm run build:wave-browser` ile `dist/wave/trade-journal-app.js` üretin.
2. Pages’e deploy edilen dosyalar: `trade-journal.html`, `dist/wave/trade-journal-app.js`, ve yapılandırma.
3. **Config seçenekleri**:
   - **A)** `trade-journal-config.js`’i deploy artifact’ına CI ile enjekte edin (secret → anon key); repoya commit etmeyin.
   - **B)** Kullanıcılar kendi config dosyasını fork’larında tutar.

Şifre sıfırlama e-postası, Supabase’te tanımlı redirect URL’lere yönlendirir.

## 5. Funding işareti

Formda **Funding net (USDT)**: pozitif = net alınan, negatif = net ödenen. Net PnL = Brüt PnL − Ücretler + Funding.

## 6. Bilinen sınırlar

- TP/SL analizi Binance 1m mumlarına dayanır; aynı mumda TP+SL → **AMBIGUOUS**.
- Entry fiyatı entry dakika mum aralığında değilse → **ENTRY_VALIDATION_REQUIRED**.
- Gerçekleşen exit alanları analizle **silinmez**; yalnızca simüle alanlar güncellenir.
- Cross-device persistence yalnızca yapılandırılmış Supabase projesi ile doğrulanır.

## 7. Testler

```bash
npm test -- src/trade-journal/__tests__/
```
