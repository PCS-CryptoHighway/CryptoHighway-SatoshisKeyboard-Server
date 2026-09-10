# CryptoHighway — Açılış Flag'leri Runbook'u (Para-Kazanma FAZ-1→5)

## 🔴 DURUM BURADA YAZMAZ — ÖLÇÜLÜR

Bu bölüm eskiden şunu **iddia ediyordu**:

> *"Durum (2026-07-21, prod doğrulandı): 6 faz flag'inin hepsi `enabled=false`,
> tüm içerik `active:false` … kullanıcıya SIFIR iz gösteriyor."*

**O cümle bayatladı ve kendi deposundaki daha yeni ölçümler onu çürüttü**
(plan §F0-B, 2026-08-11: `REFORGE_TRIAL_ENABLED` · VIP · QUESTS · SEASON ·
EVENTS · DAILY · ORDERS · OFFERS **açık** görünüyordu). Bir belge, durumu
YAZDIĞI anda bayatlamaya başlar; ve bayat bir "hepsi kapalı" satırı, açılış
kararını verecek kişiyi **yanlış zemine** oturtur.

Bu yüzden durum artık burada yazmıyor. Tek komutla ölçülüyor:

```bash
cd ~/Documents/CryptoH1/CryptoHighwayServer
set -a && . ./.env && set +a && npx tsx scripts/read-phase-flags.ts
```

Çıktı: hangi bayrak **açık**, hangisi **kapalı**, hangisi **seed'de var ama
DB'de yok** (⇒ `undefined` ⇒ kapalı sayılır), hangisi **DB'de var ama seed'de
yok** (⇒ yeni ortam kurulursa doğmaz). Liste `PHASE_FLAG_SEED`den **türetilir**
— elle tutulan liste sessizce küçülür.

⚠ **Script salt-okurdur**; hiçbir bayrağı açmaz. Ve tablo boş dönerse
*"hepsi kapalı"* demez, **ÖLÇÜLEMEDİ** der — boş bir liste ile kapalı bir
sistem aynı şeye benzer ama aynı şey değildir.

⚠ **Çıktıyı bu belgeye kopyalama.** Kopyalandığı gün yeniden bayatlar.

**Hiçbir flag Claude tarafından açılmadı — açılış bilinçli, gelir/compliance
sonuçlu bir karar (senin el-kararın).** Bu runbook her fazı **güvenli,
geri-alınabilir** biçimde nasıl açacağını tarif eder.

---

## 0. Flip mekanizması (iki yol)

Her fazın açılışı **iki bağımsız anahtar** gerektirir (çift karanlık):
**(A) feature flag** `enabled=true` + **(B) içerik** `active=true`.

### (A) Feature flag açma

**Yol 1 — Admin API (tercih; cache otomatik temizlenir):**
```
PUT /config/flags/admin
Authorization: Bearer <ADMIN-rollü Firebase ID token>
Body: { "key": "OFFERS_ENABLED", "enabled": true, "rolloutPercent": 10 }
```
`upsertFlag` içeride `invalidateCache()` çağırır → redis `feature-flags:all` otomatik
düşer. (Endpoint `authenticator` + `ensurePermission('featureFlag/WRITE', ADMIN)`
arkasında — ADMIN rollü bir kullanıcı gerekir.)

**Yol 2 — DB-direct + manuel cache-del (SSH):**
```sql
UPDATE "FeatureFlag" SET enabled = true, "rolloutPercent" = 10 WHERE key = 'OFFERS_ENABLED';
```
sonra **mutlaka**: `redis-cli del feature-flags:all` (yoksa 60 sn'ye kadar eski set
servis edilir).

> **Not:** `QUESTS_ENABLED` ve `FIGHTARENA_ENABLED` flag satırları henüz DB'de YOK
> (PHASE_FLAG_SEED'de değiller). `upsertFlag` upsert olduğu için açarken satırı
> oluşturur — sadece `PUT .../admin { key:'QUESTS_ENABLED', enabled:true }` yeter.

### (B) İçerik aktifleştirme (faz başına farklı, aşağıda)

### Kademeli açılış (canary → ramp)
`rolloutPercent` deterministiktir: `hash(userId+key) % 100 < rolloutPercent`. Bir
kullanıcı ramp boyunca **tutarlı** biçimde içeride/dışarıda kalır. Önerilen eğri:
**10% → (24-48h guardrail izle) → 25% → 50% → 100%**. Geri-alma anında: flag
`enabled=false` (cache invalidate → tüm kullanıcılar için kapanır).

---

## 1. Faz-faz açılış adımları

### FAZ-1 — Offers Rail (`OFFERS_ENABLED`) · KONVERSİYON
**Ön-koşullar (senin governance adımın):**
- ASC ürünleri **canlı**: `com.cryptohighway.pack.starter`, `com.cryptohighway.pack.starter099`
  + Gold top-up SKU'ları; StoreKit config eşleşiyor.
- **Anchor/Omnibus doğrulaması (ZORUNLU):** `seed-offer-templates.ts`'teki
  `anchorGold` değerleri (12000 / 900 / 8000) TEMSİLİ — paketin gerçek à-la-carte
  içerik toplamına **ve** AB Omnibus 30-gün en-düşük fiyatına göre elle doğrula.
  Sahte değer = §1.5 aldatıcı pazarlama.
**İçerik (B):** göstermek istediğin `OfferTemplate.active=true` (starter_pack /
starter_099 / gold_best_rate / gold_loyalty). SQL:
`UPDATE "OfferTemplate" SET active=true WHERE code IN ('starter_pack','gold_best_rate');`
**Aç:** `OFFERS_ENABLED enabled=true rolloutPercent=10`.
**Doğrula:** iOS Caravan'da rail görünür; `offers_rail_view/tap/purchase` funnel akıyor;
`spendVelocityFlag`'li kullanıcıda rail boş.

### FAZ-2a — Daily + Quests (`DAILY_ENABLED`, `QUESTS_ENABLED`) · RETENTION
**Ön-koşullar:** yok (IAP yok). Quest/daily içeriği seed'li (active).
**Aç:** `DAILY_ENABLED enabled=true` + `QUESTS_ENABLED enabled=true` (satırı upsert
oluşturur). Düşük risk → doğrudan daha yüksek rollout'la başlanabilir.
**Doğrula:** Activity'de günlük dönüş + quest kartları; claim → Gold + BalanceDelta toast.

### FAZ-2b — Rewarded Ads (`ADS_ENABLED`) · EN AĞIR ÖN-KOŞUL → EN SON
**Ön-koşullar (SDK + hesap — flag TEK BAŞINA HİÇBİR ŞEY YAPMAZ):**
- AdMob hesabı + ad unit ID'leri + **SSV callback URL** kaydı (backend `/caravan`
  public SSV endpoint'i zaten canlı).
- iOS'a **GoogleMobileAds SPM** paketi + gerçek `GADRewardedAdLoader` yaz →
  `RewardedAdManager.shared.loader`'a tak; **ATT/UMP consent** akışı.
**İçerik (B):** yok (placement config kod-sabit — `AD_PLACEMENTS`).
**Aç:** `ADS_ENABLED enabled=true` (SDK bağlıyken). custom_data `userId:placement`
otomatik gider.
**Doğrula:** rewarded kart görünür; izleme → SSV → Gold; günlük cap + abone-suppress.

### FAZ-3 — Highway Pass (`SEASON_ENABLED`) · SEZON DERİNLİĞİ
**Ön-koşullar:**
- Premium pack ASC ürünü + `PackDefinition` (key `season_launch_1__premium_pass`,
  ~$4.99–9.99) + StoreKit.
- Tier ödül eğrisi (Gold) ekonomi-dengesiyle doğrula (seed Gold-only; kozmetik
  item'lar `SeasonRewardTier.itemsJson`'a eklenebilir).
**İçerik (B):** `UPDATE "SeasonDefinition" SET active=true WHERE code='season_launch_1';`
(reconciler cron `status` SCHEDULED→ACTIVE'e çevirir — `startsAt` geçmiş; ya da elle
`status='ACTIVE'` yaz). `getActiveSeason` hem `status=ACTIVE` HEM `active=true` ister.
**Aç:** `SEASON_ENABLED enabled=true rolloutPercent=10`.
**Doğrula:** otoban render; HXP gerçek oyundan akar; claim idempotent; premium satın
alım retro-unlock.

### FAZ-4 — Live Events (`EVENTS_ENABLED`) · SIKLIK
**Ön-koşullar:** rank ödül değerlerini doğrula (`seed-events.ts` rewardConfig).
**İçerik (B):** açmak istediğin event `active=true`:
`UPDATE "LiveEvent" SET active=true WHERE code='lfa_tournament_launch';` — reconciler
(5dk) `status`'u SCHEDULED→ACTIVE yapar; süre bitince SETTLING→settle→ENDED.
**Aç:** `EVENTS_ENABLED enabled=true`.
**Doğrula:** takvim LIVE NOW; enroll → skor gerçek oyundan; leaderboard; süre sonunda
rank-based settlement (Gold).

### FAZ-5 — VIP (`VIP_ENABLED`) · ARPPU (pay-to-win DEĞİL)
**Ön-koşullar:** tier eşik/stipend değerlerini doğrula (`seed-vip-tiers.ts`). YENİ
ürün gerekmez — mevcut abonelik + harcama üstüne biner.
**Önemli avantaj:** `accrueVipPoints` flag'den BAĞIMSIZ (purchase-hook, hep çalışır)
→ FAZ-5 deploy'undan (ebedc4d) beri VipPoints **karanlıkta birikiyor**. Açılışta
mevcut harcayanlar **retroaktif** tier'larını görür.
**İçerik (B):** `UPDATE "VipTierConfig" SET active=true;` (tüm tier'lar).
**Aç:** `VIP_ENABLED enabled=true`.
**Doğrula:** VIP Hub tier + lifetime ladder; aktif abonelikte stipend/kozmetik;
sub-expire sonrası lifetime rank korunur; leaderboard puanı VIP'ten ETKİLENMEZ.

### FAZ-6 — THE ROAD (`STREAK_MILESTONES_ENABLED`) · BAĞ (para YOK — yapısal)
**🟢 AÇILDI — 2026-09-11 01:30 (T23):** canlıda 6 basamak `active=true` · bayrak `enabled=true rollout=100` ·
backfill 3 satır (retro, tören yok). Reçete: `tools/prod-yaz/road-oku.js` (sayım) → `road-yaz.js YAZ` (idempotent).
**Ön-koşullar:** iOS ≥ 361 canlıda (tören `pendingCeremony` + `ceremony-ack` okur; eski
build sessizce hiçbir şey göstermez — alanlar nil). Migration `20260910170000_streak_road`
deploy'la inmiş (`prisma migrate deploy`).
**İçerik (B):** basamaklar `active:false` doğar (seed `active`ı ELLEMEZ):
`UPDATE "StreakMilestoneDef" SET active=true WHERE day IN (7,30,90,365,730,1280);`
**Aç:** `STREAK_MILESTONES_ENABLED enabled=true rolloutPercent=100` (çifte karanlık:
bayrak + satır ikisi de açık olmadan mühür düşmez).
**Backfill (AYRI ONAY — canlıya satır yazar):** `npx tsx scripts/backfill-streak-milestones.ts`
önce KURU (sayar), sonra `--yaz` (retro:true · ceremonyShownAt=now → eski oyuncu tören yemez,
kart "Tanındı" der). Idempotent.
**Doğrula:** 7. gün mührü `UserStreakMilestone`a düşer; iOS töreni basar ve ack'ler;
`streak-road.test.ts` Y1-Y6 canlı davranışın aynası. **Para kolonu YOK** — `deltaGold/deltaP1x`
eklemek migration ister (K-1 korkuluğu, `streak-road.test.ts` Y6).

---

## 2. Önerilen açılış SIRASI (risk-artan, MONEY IN)

Bağımlılık: master plan sırası (Faz-2 Daily, Faz-3 Season'dan önce → XP
pipeline'ları koordine; Faz-5 VIP en son → vitrinler dolu olsun). Her fazın kendi
flag'i olduğu için **bağımsız** açılabilir; önerilen pragmatik dizi:

| # | Faz | Neden bu sıra | Ana ön-koşul |
|---|-----|---------------|--------------|
| 1 | **DAILY + QUESTS** | En güvenli (IAP yok), retention motoru; hemen | — |
| 2 | **OFFERS** | Doğrudan konversiyon; en olgun IAP | Anchor/Omnibus + ASC packs |
| 3 | **VIP** | Yeni ürün yok; retroaktif puan; sub değerini artırır | Değer doğrulama |
| 4 | **SEASON** | Tekrar-satın-alma; premium pass gerekir | Premium pass ASC + değer |
| 5 | **EVENTS** | En yüksek sıklık; en çok altyapı | Ödül değer doğrulama |
| 6 | **ADS** | En ağır dış bağımlılık (SDK+hesap); flag tek başına ölü | AdMob SDK + hesap + consent |

Her fazı **canary %10 → guardrail → ramp** ile aç. İki fazı aynı anda ramp'lama;
bir seferde bir değişken izle.

---

## 3. Her flip'te izlenecek GUARDRAIL'ler

- **Ekonomi:** Gold faucet/sink dengesi; P1X-satılmaz invariant CI **yeşil**;
  `applyMutation` idempotency (çift-grant yok); günlük enflasyon alarmı.
- **Savunmasız koruma:** `spendVelocityFlag` suppress çalışıyor (offer rail boş);
  reşit-olmayan contextual-only.
- **Sağlık:** refund/chargeback oranı, D1/D7 retention, churn, oturum sıklığı.
- **Faz KPI:** offer funnel conversion / daily-return rate / VIP attach / season
  premium attach / event enroll-DAU / ad completion.
- **Compliance:** anchor değerleri gerçek (Omnibus); "SIMULATED" çerçeve bozulmadı;
  pay-to-win yok (VIP kozmetik/konfor; leaderboard puanı değişmez).

**Geri-alma (rollback):** ilgili flag `enabled=false` (API → anında cache-invalidate).
İçerik `active=false`'a da çekilebilir. Grant'ler idempotent olduğu için tekrar
açılışta çift-ödül olmaz.

---

## 4. Kullanıcı governance checklist'i (kod-dışı, açılış ön-koşulu)

- [ ] ASC ürünleri canlı: starter packs, gold top-ups, **season premium pass**,
      abonelik tier'ları.
- [ ] Anchor değerleri à-la-carte + **AB Omnibus 30-gün** ile doğrulandı (offers + season).
- [ ] AdMob: hesap + ad units + SSV callback URL + iOS GoogleMobileAds SDK + ATT/UMP.
- [ ] Season/Event/VIP ödül & eşik değerleri ekonomi-dengesiyle doğrulandı.
- [ ] ADMIN-rollü bir hesap (flag flip API'si için) VEYA SSH DB erişimi hazır.
- [ ] Guardrail dashboard'ları (refund/retention/inflation) izleniyor.

---

*Not: Bu runbook backend flag durumuna karşı doğrulandı (2026-07-21). Değerler ve
ürün ID'leri açılıştan önce ASC/StoreKit ile son kez teyit edilmeli.*

## REFORGE_TRIAL_ENABLED — BLOKER KAPANDI (2026-08-09, iOS bef79f8)

Üç kopuk bağlantı tamamlandı: Try-Train akordiyon pulse parametreleri +
PulseLedger.refresh() trial tazelemesi + MergeMany aboneliği. Açılış artık
İKİ karara bakıyor (ikisi de The Reader'ın):
1. `PulseLedger.showTrialPulse` compile-flag'i (false) — trial pulse'ının
   upsell hunisi sayılıp sayılmayacağı (ekonomi korkuluğu #5). true yapılan
   build cihaza gitmeden flag açılırsa sinyal yine görünmez.
2. `REFORGE_TRIAL_ENABLED` flag flip'i (upsertFlag + cache invalidate).
Sıra: önce compile-flag kararı + build, sonra flag.

## §K1-FLIP — Ultimate 10M→1M senkron reçetesi (2026-08-15)

Karar kaydı: iOS 851c708 + iki `k1-ultimate-1m` branch'i (iOS f0ef2d4 +
server). SIRA İHLAL EDİLEMEZ — hiçbir anda vitrin ile sunucu farklı
konuşmaz (eb34e8e dersi):

1. 1.3 build'i hazırlanırken: iOS `k1-ultimate-1m` çalışma dalına merge
   → build → TestFlight → submission.
2. 1.3 App Store'da **CANLI** olduğu an (Release basıldıktan sonra):
   server `k1-ultimate-1m` main'e merge → `bash scripts/deploy.sh`.
3. Aynı saat: ASC Ultimate abonelik açıklaması 10M→1M (EN+TR) +
   `docs/asc-product-metadata.md:235,264` güncelle.
4. Doğrulama: yeni Ultimate satın alımının grant'ı 1M (prod salt-okur) +
   vitrin karşılaştırma şeridi 1M.
1.2 döneminde satılan her Ultimate 10M sözleşmesiyle ONURLANDIRILIR —
flip yalnız YENİ first-grant'ları etkiler (monthly zaten 1M, değişmiyor).


---

## 🔒 KARAKTER HATTI KORKULUKLARI — şema düzeyinde yapısal (F06 FAZ 0.3 · 2026-09-10)

> Kaynak `docs/skill-doktrin-karakterleri-2026-08-11.md §6`. Kural: bir korkuluk
> **kod incelemesiyle değil, derlenemez/çalışamaz olmakla** uygulanır. Bu blok
> FAZ 2 migration'ı yazılırken okunur; hiçbiri bugün kodda değildir (Regalia şeması yok).
> Uygulama planı + durum: `docs/implementation_doctrine_characters.md`.

| # | Korkuluk | Nasıl yapısal olur | Neyi imkânsız kılar |
|---|---|---|---|
| K-1 | `Regalia` / `UserRegalia` / `UserLoadout` **sıfır sayısal kolon** | `tests/schema/regalia-no-numeric.test.ts` migration SQL'ini tarar; `INTEGER\|BIGINT\|DECIMAL\|DOUBLE\|REAL` bulursa CI kırılır | Karakterin bir gün "stat" taşıması |
| K-2 | `kind='CHARACTER' → acquisition='EARNED'` | migration SQL **CHECK** kısıtı | Karakterin USD'ye bağlanması — kod hatasıyla bile |
| K-3 | Regalia **`Item` DEĞİLDİR** | ayrı tablo; `lfa.drop.ts` ve ödül worker'ı `prisma.item.findMany` çeker, `equipUserItem` `item.game.slug` ister | Drop havuzuna girme · pazarda listelenme · yaldız |
| K-4 | `applyItemEffect` 5-kod listesi **BÜYÜMEZ** | mutasyon testi: 6. kod eklenince test kırılır | Karakterin LFA mekaniğine sızması |
| K-5 | Grant tekilliği | `UserRegalia @@unique([userId, regaliaId])` + grant `upsert` | Çift grant — dağıtım işi yeniden koşsa bile |

**Bayrak notu:** karakter yüzeyi `CH_CHARACTERS_ENABLED` compile-flag'i arkasında **karanlık doğar** (FAZ 1.4);
sunucu bayrağı FAZ 2'de doğar ve iOS yüzeyi onu `RemoteConfigManager` üzerinden OKUR (Rift/Clash emsali,
`uzak_bayrak_guard`). Açılış sırası: sunucu ÖNCE, istemci SONRA — ters sıra 404 alan bir menü üretir.
