# Active Structural Range (ASR) — Araştırma & Metod Tanımı (V1)

**Durum:** Yalnızca araştırma · Production / MSL / UI değişikliği yok · 2026-10-31

---

## 0. Bağlam

Opportunity Radar / TradingView AVAX grafiklerinde **manuel** çizilen bordo kesikli üst–alt çizgiler bir indikatör çıktısı değildir. Bunlar, trader tarafından seçilen **aktif yapısal sınırlar**dır.

Bu belge bu pratiği **Active Structural Range (ASR)** adıyla formalize eder ve mevcut MSL kavramlarıyla ilişkisini tanımlar.

İlgili önceki çalışma: [OR_AVAX_MAROON_DASHED_BOUNDARY_RESEARCH_V1.md](./OR_AVAX_MAROON_DASHED_BOUNDARY_RESEARCH_V1.md) (maroon çizgiler ≠ repo içi otomatik seviye).

Kod (salt okunur): `src/opportunity-radar/opportunity-radar-asr-research.ts`

---

## 1. Kavramsal tanım — ASR

**Active Structural Range (ASR)** = İncelenen **aktif piyasa hikâyesi** (genelde bullish LONG bağlamında) için geçerli, **zaman dilimine özgü** fiyat bandı.

| Bileşen | Kısaltma | Rol |
|---------|----------|-----|
| **Upper Structural Boundary** | **USB** | Aktif yapının tavanı; fiyatın üzerinde **kapanış / tutunma** ile bullish yapısal teyit aranan bölge |
| **Lower Structural Boundary** | **LSB** | Aktif yapının tabanı; kırılımda mevcut bullish senaryonun **zayıflaması / geçersizleşmesi** riski |

**Özellikler (manuel ASR):**

- TF başına **bağımsız** (4H bandı ≠ 1H bandı ≠ 15M/5M).
- **MSL spine SH/SL ile aynı olmak zorunda değil** — genelde **daha geniş bir “aktif bacak” zarfı** (özellikle HTF).
- **Değişkenlik:** Yeni swing / BOS sonrası trader bandı **yeniden çizer** (algoritma için “range revision” problemi).

**Araştırma hattı (henüz kural değil):**

```text
MSL (swing, trend, BOS/CHoCH)
  → ASR (USB / LSB) manuel veya ileride algoritmik
  → Boundary break (close above USB / below LSB)
  → Retest / confirmation
  → Entry değerlendirmesi (manuel)
  → SL / TP / RR ≥ 2 (MSL dışı trade katmanı)
```

---

## 2. MSL kavramlarıyla ilişki

Aşağıdaki tablo **repo gerçekliği** + **ASR mantığı** birleşimidir. Detaylı satırlar: `asrConceptRelationMatrix()` in `opportunity-radar-asr-research.ts`.

### 2.1 Swing High / Swing Low

| | |
|--|--|
| **MSL** | `confirmedSwings` + zigzag `externalStructure` / `internalStructure`; 2/2 (OR) onay gecikmesi |
| **ASR** | USB/LSB genelde **birden fazla swing’in** oluşturduğu zarfın uçları; yalnızca “son swing” değil |
| **İlişki** | **PARENT_ENVELOPE** — ASR, swing noktalarından türetilir ama “latest swing only” değildir |

### 2.2 HH / HL / LH / LL

| | |
|--|--|
| **MSL** | `structurePairs` — HIGH/LOW pair karşılaştırması, etiketler HH/HL/LH/LL |
| **ASR** | Bullish aktif bacakta USB sıklıkla **son majör yüksek** (ör. HH veya pair `fromPrice`); LSB **HL tabanı** veya son anlamlı low |
| **İlişki** | **PARENT_ENVELOPE** — etiketler hangi swing’in sınır sayılacağını seçmeye yardım eder |
| **AVAX örneği (4H)** | Spine SH **8.641 (LH)** iken manuel USB **~9.029** ≈ HIGH pair **from 9.082** — LH spine değil, **daha eski majör high** |

### 2.3 BOS

| | |
|--|--|
| **MSL** | `market-structure-break.ts` — kayıtlı swing/protected referans fiyatına wick/close; trend ile **BOS continuation** |
| **ASR** | “USB üstü kapanış” = **discretionary bullish confirmation** hipotezi |
| **İlişki** | **TRIGGER_REFERENCE** — aynı olay farklı referans fiyatında tetiklenebilir (swing break ≠ USB break) |

### 2.4 CHoCH

| | |
|--|--|
| **MSL** | Trend bağlamında karşı yönlü kırılım sınıflandırması |
| **ASR** | LSB altı kapanış = bullish senaryo **invalidation** anlatısı (CHoCH ile **benzer duygu**, aynı kod yolu değil) |
| **İlişki** | **TRIGGER_REFERENCE** + **DIVERGENT_SEMANTICS** — eşleştirme yalnızca araştırma replay ile test edilmeli |

### 2.5 Protected High / Protected Low

| | |
|--|--|
| **MSL** | `market-structure-protected.ts` — C3 (HL/LH etiket), C5 (external spine), C6 (pair from); **research-only**, trend-gated |
| **ASR** | USB/LSB bazen protected ile **çakışabilir**; çoğu OR anında **protected listesi boş** (AVAX probe) |
| **İlişki** | **SAME_LEVEL_POSSIBLE** — tek aday varken; aksi halde ASR daha geniş veya farklı swing seçimi |

### 2.6 Dealing Range

| | |
|--|--|
| **Repo** | **Yok** — premium/discount, HTF range mid, OTE vb. implemente değil |
| **ASR** | Pratikte “**fiyat şu an hangi yapısal bandın içinde**” sorusuna discretionary cevap |
| **İlişki** | **NOT_IN_REPO** — ASR, dealing range **yerine geçecek ayrı spec** ister; doğrudan import edilemez |

### 2.7 Range High / Range Low (repo’daki anlam)

| | |
|--|--|
| **OR location** | `classifyPriceInRange(price, spineSl, spineSh)` → `ABOVE/BELOW/UPPER/LOWER_STRUCTURE_RANGE` |
| **ASR** | Band genişliği manuel; 4H’da OR spine bandından **belirgin şekilde geniş** olabilir |
| **İlişki** | **CHILD_SUBSET** — otomatik range yalnızca spine; ASR ⊃ spine veya farklı uçlar |

---

## 3. ASR vs MSL SH/SL — özet

| Soru | Cevap |
|------|--------|
| ASR = SH/SL mi? | **Hayır (zorunlu değil).** LTF’de yakın; HTF’de sıklıkla **farklı** |
| ASR ne zaman SH/SL ile aynı? | Aktif bacak = son spine bacakları olduğunda |
| ASR ne zaman farklı? | HTF’de **önceki majör swing** tavan/taban ASR’ye alındığında; spine güncel LH/HL’de kaldığında |
| Production’da ne kullanılıyor? | Yalnızca **MSL-9F spine SH/SL** (OR charts + location) |

---

## 4. Algoritmikleştirme — araştırma yönü (implementasyon yok)

Aday **proxy aileleri** (manuel etiketlerle karşılaştırılacak):

1. **SPINE_SH_SL** — mevcut OR referansı (baseline)
2. **LATEST_HIGH_LOW_PAIR_ENVELOPE** — son HIGH pair from/to + son LOW pair from/to
3. **PROTECTED_SINGLE_REFERENCE** — tek protected aday varsa
4. **ACTIVE_LEG_OBSERVED_EXTREMES** — `computeActiveLegMetrics` / pair metrikleri ile tanımlı bacak uçları
5. **PRIOR_MAJOR_SWING_PLUS_RECENT_COUNTER_SWING** — HTF majör HH + son HL (discretionary kuralın otomatik yaklaşımı)

**Gerekli sonraki adımlar:**

- Sembol × TF × tarih için **manuel USB/LSB etiket veri seti** (AVAX + 8–9 coin)
- Proxy başına **match rate / band genişliği / break-retest** istatistikleri
- LONG review metinleri ile **çelişki kontrolü** (aynı bar’da “spine SL” vs “LSB”)

`asrResearchStatus()` → **PARTIAL_PROXY_CANDIDATES**, production **NOT_READY**.

---

## 5. MTF okuma (AVAX manuel çizgiler — örnek)

Yalnızca **kesikli yatay** seviyeler (fiyat ~8.60–8.61):

| TF | USB (≈) | LSB (≈) | Yapısal okuma |
|----|---------|---------|----------------|
| 4H | 9.029 | 8.283 | Geniş **makro ASR**; fiyat bandın **üst yarısına yakın**, USB’ye uzak |
| 1H | 8.630 | 8.260 | **USB testi** bölgesi; kısa vadeli tavan |
| 15M | 8.648 | 8.413 | Daralan band; yukarı baskı |
| 5M | 8.631 | 8.531 | Mikro ASR; scalping / timing katmanı |

**Top-down hipotez (kural değil):** 4H içinde kal → 1H/15M/5M USB’ye yaklaş → USB kırılımı + LTF teyit → entry incelemesi.

---

## 6. Sonuç (V1)

| Madde | Durum |
|-------|--------|
| ASR tanımlandı mı? | **Evet** (USB / LSB, manuel) |
| Repo’da ASR var mı? | **Hayır** |
| MSL değiştirildi mi? | **Hayır** |
| Öneri | **SH/SL production’da kalsın**; ASR ayrı araştırma katmanı + etiketli replay |
| Güven | **ORTA** (kavram net; algoritma eşlemesi **DÜŞÜK-ORTA** — etiket seti şart) |

---

## 7. Testler

`src/opportunity-radar/__tests__/opportunity-radar-asr-research.test.ts` — kavram matrisi, non-production durumu, ASR doğrulama.

```bash
npx tsx --test src/opportunity-radar/__tests__/opportunity-radar-asr-research.test.ts
```

## 8. Manual dataset + proxy replay (V1)

- [OR_ASR_MANUAL_DATASET_V1.md](./OR_ASR_MANUAL_DATASET_V1.md)
- [OR_ASR_PROXY_REPLAY_V1.md](./OR_ASR_PROXY_REPLAY_V1.md)
- [OR_ASR_PROXY_COMPARISON_V1.md](./OR_ASR_PROXY_COMPARISON_V1.md)

```bash
npx tsx --test src/opportunity-radar/__tests__/opportunity-radar-asr-proxy-replay.test.ts
npx tsx scripts/or-asr-proxy-replay.ts
```
