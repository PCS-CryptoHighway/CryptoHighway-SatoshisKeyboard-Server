# DURUM — Server

## 2026-09-29 · M4 · S5-f SERVER ENTEGRASYON (dal `sk-m4-birlesim`, worktree `../Server-m4-birlesim`, taban `origin/sk-m4` @ `8a516a31`; Opus 5.5 · High; `sk`ye BİRLEŞMEDİ)
Kaynak: `M4-MIMARI-NOTU.md` §8.1 I5-f/S5-f. `--no-ff` sırası: `origin/sk-lfk` b21cef68 → `origin/sk-merge-fall` 1f26f663 → `origin/sk-arena` 457b2e92 → `origin/sk-btc-fall` 0864d51e.

**Birleşim çakışmaları (iki taraf kaldı):** `DURUM.md` (dört bölüm yan yana) · `sk.kimlikli.route.ts` (lfk + merge-fall + arena import/mount) · `vektorler.test.ts` (KAYIT: `...mfReplayKural, ...laserReplay` + S5-d `KAYIT_BTC_FALL`; **tek `yeniMi` kuralı** = S5-b'ninki; adım izi S5-d'nin `YENI_IZ`i, parantezli ek serbest — lfk/mf `:223 (§7…)` ve btc-fall `:185…190` ikisi de geçer). `run-worker.ts` · `terminal.service.ts` · `kayit.json` kendiliğinden birleşti.

**Birleşim işleri**
1. **Odak köprüsü → S5-c `matchId`:** `lfk.odak-koprusu.ts` açık FOCUS satırlarını terminalin TEK kapanış yoluyla (`mac.service.acikPozisyonlariKapat`) canlı tikten kapatır; equity/nakit S5-c formülü (`mac.rules`: bankrol − Σ teminat + Σ ödeme; `SkFocusSession.bankrollP1x` giriş bankrolü olarak SABİT). Bitiş ödemesi = maç nakdi (`odakNakdi`); DTO `bankrollP1x` = nakit (sözleşmedeki anlam). VOID = S5-c emsali: giriş bankrolü + batarya iade, açıklar arena worker süpürmesinde ödemesiz kapanır (süpürücü artık odak seansını da tanır). **Stub testten kalktı:** F2 iki hesap gerçek emirlerle (`POST /sk/terminal/positions` + `matchId`; MATCH_MARKET · MATCH_NOT_FOUND · POSITION_OPEN · MATCH_OVER; cüzdana pozisyon ödemesi 0; ikinci pozisyonu köprü kapattı), F3 (Fun 1×, fiyat çöker → erken DONE), F4 (OFFLINE VOID + süpürme), F5, F6. Bozma: köprü kapatmazsa 4 kırmızı · ödeme giriş bankrolü olursa F2/F3 kırmızı; geri alındı (cmp).
2. **OpenAPI:** `sk-piyasa/piyasa.route.ts:82` tırnaksız `{id}` akış eşlemini düşürüyordu → tırnaklandı. Tam ağaç `failOnErrors`: **323 yol, hata 0, uyarı 0**; nöbet testi `tests/configuration/openapi-derleme.test.ts` (bozunca kırmızı ölçüldü). BTC Fall v2 uçlarının `@openapi` bloğu YOK (S5-d; ekleme önerisi).
3. **BTC Fall ödeme anahtarı:** `economy.service.ts` yorumu + `M4-MIMARI-NOTU.md` §3.5: `deltaP1x = serverScore`; anahtar `sk-btc-fall:<id>` (1.3 satırı `mergefall:<id>` eski uçtan). Karar S5-d.
4. **Kaynak izi `SZK0XHNC`** (`btc-fall-gec-bitis-payi`, sure_zaman, READER_KARARI, not :194 §4.5): 10 dk geç bitiş payı; kod `kaynak-izi/v1` kuralıyla üretildi (üretici önce mevcut 157 kodu yeniden türetip doğruladı) → **158**; `v2.denetim.ts` atıf taşır.
5. **Vektörler 57/57 koşar, todo 0:** S5-c'nin iki iskeleti saf kurala bağlandı — `mac.rules` `royaleBaslangici` (< 2 gerçek koltuk → CANCELLED) · `macIadesi` · `macFiyatHukmu` (tik `[now − TAZE_MS, now]` dışı → 409 MARKET_OFFLINE); `royale.ts`/`iadeEt`/`canliFiyat` bunları kullanır (davranış aynı, sk-arena 17/17). Bozma → iki vektör kırmızı. Swift harness (I5-0) bu üç fonksiyonun portunu ister.

**Ek onarımlar:** `tests/health` 6 süit kırmızıydı — S5-c `checkSkArenaWorker`ı controller'a ekledi, mock'lar eksikti → eklendi (7/7). Aralıklı iki test: lfk L4 (cuid `z` ile bitince "yanlış kimlik" aynı çıkıyordu) · merge-fall MF9 (drop zarı oyun kimliğine bağlı; sayı karşılaştırması → saf hesapla birebir).

**Kanıt**
- Boş test DB `cryptohighway_sk_m4_birlesim_test` (`migrate deploy` tüm zincir) · Redis 6380 **db 9** (önce 0 ölçüldü; db 10'da başkasının 28 anahtarı vardı).
- `tests/sk tests/jobs tests/configuration tests/health tests/sockets`: **64/64 süit · 810/810 · todo 0** (son koşu). Önceki koşular: #1 health 6 süit kırmızı (onarıldı) · #2 809/810 (lfk L4, onarıldı).
- Zamana duyarlı: `sk-seffaflik` **5/5** · `sk-merge-fall` 5×'te 4/5 (MF9) → onarımdan sonra **12/12** · `sk-lfk` 8/8.
- `tsc` src 0 · tests 0 · `sk_saf_kural_guard` temiz (43 dosya) · pre-push 21 kapı kırmızı 0 · eklenen satırlarda ad taraması 0 · commit kimliği `sk-proto` (17+).
- Göçler: bu dal `origin/sk`e göre **2 göç** ekler, ikisi add-only: `20261008120000_sk_m4` · `20261008130000_sk_lfk` (+ `0_baseline` aynası). **Dev DB M4 günü 2 göç alır** (Reader, Terminal.app `migrate deploy`); dalga 2'nin `20260928224700_coin_qty_e8`i `sk`de, bu dalda yok — Reader'ın ayrı adımı.
- Ölçülemedi / kapsam dışı: `tests/app/apple-hazirlik` 2 kırmızı — worktree'de `SECRETS_DIR/apple-root-ca` yok (ortam; bu dalın koduyla ilgisiz). Dev DB'ye, ana `Server/`e, `sk`ye dokunulmadı.

**`origin/sk` (a0c349b1) ile `git merge-tree`:** çakışan 4 dosya — `DURUM.md` · `src/content/sk/kaynak-izi/kayit.json` (sk 152 kayıt, burada 158) · `src/features/memoryCore/economy.service.ts` (tür birleşimi) · `tests/sk/tr-dil-anahtari.test.ts`. Orkestranın "origin/sk'yi de al" eki denendi; çakışma çözümü izin sınıflandırıcısında durdu ([Modify Shared Resources]) → birleşim geri alındı (`merge --abort`), karar Reader/orkestrada.

**Açık / devir**
- iOS: kaynak izi 158 · vektör 57 (3 yeni saf fonksiyon) · odak DTO `bankrollP1x` = nakit → I5-f aynası (`ayna.py`) bu SHA'dan.
- BTC Fall v2 uçlarına `@openapi` (S5-d).

## 2026-09-29 · M4 · S5-a sk-lfk (dal `sk-lfk`, worktree `../Server-lfk`, taban `origin/sk-m4` @ `8a516a31`; Opus 5.5 · High; `sk`ye BİRLEŞMEDİ)
Kaynak: `M4-MIMARI-NOTU.md` §2.1 · §3 · §4.1 · §4.2 · §4.5 · §7 · §9 D2/D7/D10. Kod commit'i `af2f3633`. Kural kaynağı `sk-arena/lfa.rules.ts` (dokunulmadı).

**Ne var**
- **`sk-lfk/laser-replay.rules.ts` (saf):** prototip `ReflexGame.tsx` döngüsü birebir (hit/spawn/fade/breakCombo/rollForDrop/activate/press), **sürekli zamanda**: hedef tam `nextSpawnAt`te (ya da yer açıldığı an / 15 s · 30 s kademesinde) doğar, tam `bornAt+life`ta söner, combo tam `windowEnd`de kırılır; aynı anda: söner → kırılır → doğar, sonra defter olayı. İlk hedef 250 ms. **İstemci (I5-a) doğum anını kare anından değil bu çizelgeden alır** — yoksa replay tutmaz. Defter `{hits:[{i,tMs}], misses:[tMs] (= yanlış tuş; sönmeleri sunucu sayar), powers:[{itemId,tMs}], endedMs}`; aynı ms: güç → vuruş → yanlış tuş. VOID nedenleri: `DEAD_TARGET` · `PAST_CLOCK` (olay ≥ 45 s ya da `endedMs > runMs+500`) · `WALL_CLOCK` (defter > sunucu `finish−start` + 2 s) · `UNKNOWN_POWER` · `BAD_LEDGER`. `laserCleanLedger` yardımcısı (vektör/test; yalnız tek-hedef evresi).
- **`sk-lfk/focus.rules.ts` (saf):** seans sonucu kapanmış pozisyon defterinden (`focusClose` combo, `balanceBefore = stake + önceki P&L`, Lock-on 30 s, Lucky Strike, drop indeks = kapanış sırası, `focusQuality`/`focusEndPoints`/`runGold`) — prototip `store.ts` 1723-1824 birebir.
- **Uçlar `/sk/lfk/*`** (`SK_LFK_ENABLED`, kapalı doğar; router kendi kapısını taşır, `sk.kimlikli.route.ts`e tek `router.use` + import): `GET me` · `POST laser/start` (201; açık koşu → 200 `resumed`) · `POST laser/finish` · `POST focus/start` · `GET focus/:id` (vadesi geçmişi tembel bitirir) · `POST focus/:id/power` · `POST items/:id/{equip,plus,reforge}`. Gövde **`{ data }` zarfı** (M4 notu §4 başlığı; öteki SK modülleri çıplak döner — I5-a buna göre çözer). Hata ayrıntısı (`details`: VOID nedeni, demirci koşulu/fiyatı) terminal emsaliyle modül içi işleyiciden.
- **LASER:** koşu başı takılı eşyalar `loadoutJson`a donar (koşu içinde takas etkisiz); ilk drop kesin eşya ⇔ hesapta LFK eşyası yok; drop eşyası `SkLfkItem`, boş yuvaya (en çok 3) takılı; ödül `SK_LFK_REWARD` (`sk-lfk-reward:<runId>`, gold 0 olsa da yazılır = streak tetiği); tekrar `finish` aynı sonuç/aynı 422, ödeme bir kez; 10 dk'da bitmeyen → `VOID RUN_EXPIRED` (409; worker da süpürür).
- **LSA:** `focus/start {durationS∈60/180/300, market∈BTC/ETH/SOL/JUP, clientKey?}` → 100.000 P1X MAIN'den (`SK_FOCUS_STAKE`) + batarya `funBataryasi(FUN_KALDIRACI)` = 1 gold TEK transaction (MemoryCore `FOR UPDATE`); `MARKET_OFFLINE` · `FOCUS_OPEN` · `NO_BATTERY` · `NO_FUNDS` (409, gold düşmez). Güç: Lock-on/Lucky Strike, seans başı görüntüdeki eşyadan, eşya başına bir kez (`powersJson`, sunucu saati). Bitiş `endsAt` ya da equity < 1 $: açıklar kapanır → sonuç → bankrol + gold MAIN'e (`SK_FOCUS_PAYOUT`) → `sk:lfk ended` (oda + `to:[sahip]`). Fiyat yoksa bekler; `endsAt+60 s`te `VOID MARKET_OFFLINE` + bankrol + batarya iadesi.
- **Köprü `sk-lfk/lfk.odak-koprusu.ts`** (`kapanmislar · equityP1x · acikKapat · acikIptal`): varsayılan = kapanmış FOCUS `ActiveMission` satırlarını `satirdanKapanis` ile okur; açık FOCUS satırı varken kapatmayı reddeder (409 `FOCUS_BRIDGE_MISSING`, uydurma kapanış yok).
- **Worker `workers/sk-lfk.worker.ts`** (1 s; `run-worker.ts`e 2 satır): `odaklariIsle` + `laserleriSurele`.
- **Göç `20261008130000_sk_lfk`** (yalnız `ADD COLUMN IF NOT EXISTS`, JSONB): `SkLfkRun.loadoutJson/resultJson` · `SkFocusSession.loadoutJson/powersJson/resultJson`. `schema.prisma` +10/−0. Tablo yok → `0_baseline` aynası gerekmedi (kapı tablo sayar).
- **Vektörler:** `lfk.json` 3 iskelet dolduruldu (`tur: saf`, iz M4 notu :223): replay-01 temiz defter (doğum çizelgesi [250,400,550] + Σ`hitPoints` + belirlenimci) · replay-02 sönmüş hedef (canlı ✓ · sınırda `bornAt+life` ✗ · çift vuruş ✗ · doğmamış ✗) · replay-03 saat (45.500 ✓ · 45.000'de olay ✗ · 45.501 ✗ · WALL_CLOCK ✗/✓). `vektorler.test.ts`: S5-b'nin genel `yeniMi` kuralı BİREBİR alındı (`origin/sk-merge-fall` 1f26f663 — orkestra 09-29; doldurulmuş yeni vektörün her adımı vektörün kendi `kaynak`ını taşır, `lfk.json` adım izleri buna göre :223); S5-b'ye göre fark yalnız iki komşu satır: import `laserReplay` + `KAYIT`ta `...laserReplay` (birleşimde ikisi yan yana).

**Kanıt**
- Kabul DB `cryptohighway_sk_lfk_test` (boş → `migrate deploy` tüm zincir): **`tests/sk` 41/41 süit · 625 geçti + 9 todo** (S5-0: 605 + 12 todo → +3 vektör + 17 yeni). Tek koşuda yük 145'te node segfault verdi (30 süit yeşilken); kalanlar ayrı, ilk 30 iki partide yeniden koşuldu — üç koşunun toplamı yukarıdaki sayı.
- `lfk.json` **16/16 koşar** (todo 0): 15 gerçek iddia + `lfk.m7.12` bilinen **KURAL FARKI** (prototip `lfaBoard` bot üretir; gerçek kurul `board.reader.lfkBoard`, `sk-lfk.test` L8'de iki gerçek hesapla ölçüldü — fark kalıcı).
- `sk-lfk.test.ts` **17/17**, üst üste 3 koşu yeşil: L1 bayrak 404 · L2 start/resume · L3 temiz replay + ilk drop eşya + ödeme bir kez · L4 beş VOID nedeni HTTP'de · L5 10 dk + worker · L6 loadout görüntüsü + Overcharge · L7 eşya uçları + FORGE_NOT_OPEN · F1 start hataları · **F2 iki hesap odak seansı** (A Lock-on + iki kazanç, B kayıp; worker; puan `focusResult` birebir; P1X/gold defteri; WS yalnız sahibine) · F3 equity < 1 $ · F4 OFFLINE VOID + iade · F5 güç uçları + tembel bitiş · F6 varsayılan köprü (gerçek terminal aç/kapat + FOCUS etiketi → defter okundu; açık satırda 409) · L8 /me + kurul · S replay/servis · W1 kayıt.
- **Bozma:** sönme sınırı `>=`→`>` yapılınca replay-02 kırmızı · replay'e anlık görüntü yerine o anki takılılar verilince L6 kırmızı; ikisi geri alındı (diff 0).
- Yan süitler (kurulum-tabani · ws-yetki · sockets · dm-abonelik · configuration · jobs): **15/15 · 115/115**.
- `tsc` src 0 · tests 0 · `sk_saf_kural_guard` temiz (41 dosya) · şema↔DB farkı yalnız bilinen `idx_useritem_acquisition_earned` · eklenen satırlarda ad taraması 0. Port 3011 açılmadı (gerekmedi). Dev DB'ye dokunulmadı.
- Ortam: `node_modules` = `cp -c -R ../Server-m4/node_modules` (aynı taban) + `prisma generate`; `.env.test` → `../Server/.env.test` bağı (okunmadı).

**Açık / devir**
- ~~**STUB (S5-c)**~~ **KAPANDI (S5-f, 2026-09-29, `sk-m4-birlesim`):** köprü S5-c'nin `matchId` yoluna bağlandı; F2–F6 gerçek terminal emirleriyle (`POST /sk/terminal/positions` + `matchId`) koşar, stub testten kalktı. Ayrıntı: bu dosyanın başındaki S5-f bölümü.
- **Redis:** orkestranın verdiği db 2'yi S5-c (`test:sk-arena:*`) ve S5-d (`sk_btcfall_player_*`) koşuları da kullanıyordu → paylaşılan `feature-flags:all` önbelleği bir koşuda 404 üretti. S5-a **db 8**e geçti (boş ölçüldü). `.env.test` varsayılanı db 1.
- **Gold tamsayı:** `UserItem.quantity` tamsayı; kural 0,1 gold (`runGold` affix'le kesirli) → ödeme `Math.round`. Sezon ekonomisi tablosu (KARAR 4) kesinleştirir.
- **Kurul penceresi:** `board.reader.lfkBoard` odak seansını `endsAt < now` ile sayar → equity < 1 $ ile erken biten seans kurula planlanan `endsAt`te girer (S5-0 dosyası; dokunulmadı).
- **Demirci:** `plus`/`reforge` M2 `sk-forge` zarı gelince açılır; bugün 409 + koşul/fiyat.
- **iOS I5-a/I5-b:** doğum çizelgesi sözleşmesi (yukarıda); `{ data }` zarfı; Swift harness (I5-0) `lfk.json` replay vektörleri için `replayLaser`/`laserCleanLedger` portu ister.
- Birleşim günü dev DB bu göçü de alır (`migrate deploy`; Reader Terminal.app).
## 2026-09-29 · M4 · S5-b — SK Merge Fall: tohum + tam replay (dal `sk-merge-fall`, worktree `../Server-mf`, taban `origin/sk-m4` @ `8a516a31`; Opus 5.5 · High; `sk`ye BİRLEŞMEDİ)
Kaynak: `M4-MIMARI-NOTU.md` §2.2 · §3.2 · §3.5 · §4.2 · §4.5 · §7 · §9 D5. Kural `sk-arena/merge-fall.rules.ts` yalnız OKUNDU (diff 0).

**Ne var**
- **`sk-merge-fall/replay.rules.ts` (saf):** `mfReplay(seed, moves[{i,col}])` — prototip `MergeFall.tsx` akışı birebir (i. kapak `spawnTier(seed,i)`, kimlik i+1, `dropKeycap`, taşma = oyun sonu; `highest` bırakılan kapakla da büyür; toTier ≥ 2 her birleşme drop adayı). Red: `MOVE_OUT_OF_ORDER` · `MOVE_OUT_OF_COLUMNS` (tamsayı değil / < 0 / ≥ 6) · `MOVE_AFTER_OVERFLOW`. `mfDrops` (prototip `mergeFallDrop` sırası; ilk drop garantisi). `mfSpeed` (her saniye `rangePct` → `fallMsPerRow`, fiyatsız saniye `offlineMs`). `mfMaxDurationMs` = kapak × 10 adım × ölçülen EN YAVAŞ satır süresi + PAL × 2,6 sn + OFFLINE süre + 15 sn pay; ölçüm yoksa 760 ms (oyuncu lehine).
- **Uçlar** (`SK_MERGE_FALL_ENABLED` arkasında, kapalı doğar → 404; `sk.kimlikli.route.ts` +2 satır: ithal + mount):
  | Uç | Gövde |
  |---|---|
  | `POST /sk/merge-fall/start` 201 | `{ id, seed (uint32), startedAt, cols:6, rows:9, market:"BTC", price:{price,at}, abandoned:[id] }` · 409 `MARKET_OFFLINE` (taze BTC tiki ≤ 5 sn yok; satır yazılmaz) · 409 `ACCOUNT_REQUIRED` |
  | `POST /sk/merge-fall/:id/finish` 200 | gövde `{ moves:[{i,col}] }` (1…20.000; öge `strict` — `tier` vb. alan 400; üst düzeydeki `score`/`volPct` YOK SAYILIR) → `{ id, status: DONE\|VOID, seed, startedAt, finishedAt, voidReason, score, merges, chainMax, tierMax, pals, keycaps, overflow, gold, drops:[{index,tier,rarity,pickBps}], dropsGrant: "PENDING_M2"\|null, speed:{volPctMax, fallMsMin, fallMsMax, offlineMs, samples} }` · VOID'de sayılar null, gold 0 · tekrar çağrı kayıtlı sonucu döner · 404 `GAME_NOT_FOUND` (başkasının oyunu dâhil) |
  | `GET /sk/merge-fall/games` | `{ games:[{ id, status, startedAt, finishedAt, score, chainMax, tierMax, gold, dropTier, voidReason }] }` (≤ 50) |
  | `GET /sk/merge-fall/board` | `{ rows, you, total, dayStart }` — `board.reader.mergeFallBoard`, bugün (UTC), yalnız DONE; bot yok, boşsa `{[],null,0}` (D10) |
- **Tek açık oyun:** yeni `start` açık oyunu `VOID ABANDONED` yapar; o oyun sonradan bitirilemez.
- **Ödül:** `SK_MERGE_FALL_REWARD`, anahtar `sk-merge-fall-reward:<gameId>`, `deltaGold = mfGold(score)` (≤ 25), DONE oyunda 0 gold'da da yazılır (§3.6 tek Daily Streak tetiği). Yarışan ikinci finish `updateMany … status:OPEN` ile elenir.
- **Oynaklık örnekleri SUNUCUNUN:** `merge-fall.fiyat.ts` `market:ticks:BTC:1s` kümesini okur (strike/terminal/arcade ile aynı küme + `TAZE_MS`). ⚠ **Ad sapması:** not "Redis `market:price`" diyor; o adla anahtar YOK (ölçüldü) — canlı BTC'nin tek sunucu kaydı bu küme; `proxy:price:*` 60 sn TTL + CoinGecko yazdığı için okunmaz. Küme 10 dk saklar → `start` oyun öncesi 60 sn'yi `volSamplesJson`a yazar, `finish` son 10 dk'yı ekler; arası (10 dk'dan uzun oyunda) ölçülemedi → `offlineMs` sayılır (oyuncu aleyhine yorum yok). Örnekler saniyede bire indirilir.

**Kanıt**
- `tests/sk/vektorler.test.ts`: **merge-fall.json 13/13** (m8 10 port: 9 koşar + `m8.09` bilinen KURAL FARKI testi — bot kurul/`buildCutoffRecord`, gerçek kurul DB'de, MF10 ölçer; + 3 yeni replay vektörü dolduruldu, `tur: saf`, `sahip: S5-b` kaldı). Süit: 46 geçti + 9 todo (S5-a/c/d iskeletleri).
  - replay-01: tohum 777, 20 hamle → 870 (iki koşu `toEqual`; skor = olay puanları toplamı). replay-02: sütun 6 · −1 · 2,5 → VOID; sütun 5 geçerli. replay-03: tohum 12345, 68 hamle (ışın aramasıyla bulundu) → **2 PAL yan yana** (dip satır, sütun 0–1), PAL'dan birleşme olayı 0, skor 48.190.
- `tests/sk/sk-merge-fall.test.ts` **11/11** (MF1–MF10; test DB `cryptohighway_sk_mf_test` boş `createdb` + `migrate deploy`; Redis **db 10** — önce `dbsize` 0 ölçüldü; tikler süreç başına test anahtarına, canlı `market:ticks:*`e yazılmadı). MF4 HTTP'den replay-03 defteri → 48.190 / 2 PAL / gold 25, mutasyon 1. MF5 iki oyuncu aynı tohum+defter → aynı skor 870, ikinci finish aynı gövde. MF6 gövdedeki `score: 999999, volPct: 0` yok sayıldı; hız sunucu tiklerinden (%0,2 → 253 ms). MF8 süre sınırı: sınır içi DONE, 2 sn dışı `TOO_SLOW`, 30 sn tiksiz aralık sınırı uzattı.
- **Bozma:** (1) `spawnTier(seed,k+1)` + taşma sonrası hamle serbest → **10 kırmızı** (vektör + uçtan uca) · (2) `TOO_SLOW` ataması kaldırılınca → **MF8b kırmızı** · ikisi geri alındı (diff 0).
- Geniş koşu `tests/sk` + `tests/configuration` + `tests/jobs`: **51/51 süit · 696 geçti + 9 todo** (aynı test DB, Redis db 10).
- `tsc` src 0 · tests 0 · `sk_saf_kural_guard` ✅ (40 dosya) · swagger bloğu ayrıştı (4 yol). Tabandaki `sk-piyasa/piyasa.route.ts` YAML uyarısı (swagger-jsdoc) bu dilimden değil, dokunulmadı.
- Port 3012 açılmadı (gerekmedi: HTTP supertest ile). Dev DB'ye, ana `Server/`e, `sk`ye dokunulmadı. Ortam: `node_modules` `Server-m4`ten APFS klon; `.env.test` → `../Server/.env.test` sembolik bağ (okunmadı).

**Açık / devir**
- **Kozmetik drop eşya olarak YAZILMAZ** (`dropsGrant: PENDING_M2`): SK kozmetik envanteri (M2) bu tabanda yok. Zarlar tohum + oyun kimliğinden belirli → M2 birleşince aynı drop'lar verilebilir (idempotent anahtar `gameId:index` önerisi). İstemci (I5-c) drop'u "M2 ile gelir" diye göstermeli, "aldın" diye değil.
- **Paylaşılan dosya dokunuşu:** `tests/sk/vektorler.test.ts` (+ `mfReplay` kaydı, doldurulmuş "yeni" vektörün yapı/sayım kuralı — genel, S5-a/c/d aynısını kullanır; birleşimde komşu satır çakışması beklenir, mantık gerekmez) · `sema.json` açıklaması "`sahip` yalnız iskelet" diyor, doldurulan vektörde sahip kalıyor (şema kısıtı yok).
- **Swift harness (I5-0/I5-c):** `mfReplay` Swift karşılığı yazılınca aynı 3 vektör üçlü tüketiciye girer. iOS istemcisi: süre sınırı yüzünden oyun ekranı arka plana düşerken durmamalı ya da finish'i hemen yollamalı (arka planda geçen süre sınırı yer).
## 2026-09-29 · M4 · S5-c ARENA (dal `sk-arena`, worktree `../Server-arena`, taban `origin/sk-m4` @ `8a516a31`; Fable 5.1 · High; `sk-m4`e BİRLEŞMEDİ)
Kaynak: `M4-MIMARI-NOTU.md` §2.3 · §3.1 · §4.2 · §4.3 · §4.5 · §7 · §9 D5 D6 D7; M1-D §3–§4; emsal `clash.matchmaking/socket`, `sk-arcade.worker`, terminal kapanış yolu. Plan: `M4-S5C-PLAN.md` (tur 1, Opus). Onay: çip tıklaması = Reader "ilerle"; sahiplik dışı dokunuşlar orkestraya yazıldı (aşağıda).

**Ne var** (`src/features/sk-arena/` + `workers/sk-arena.worker.ts`)
- **Kuyruk `queue.ts`** (`SkArenaQueue`, clash ikizi): anahtar SÜRE (60/180/300 s; şema piyasa sütunu taşımaz → piyasa sunucu rotasyonu `royaleMarket(now)`, BTC→ETH→SOL 10 dk); pencere `50 × (1 + ⌊bekleme/10 s⌋)` ELO; atomik `deleteMany` count 2; 10 dk'da kendiliğinden düşer (para alınmadı, iade yok); canlı fiyat yoksa kuyruğa giriş 409 `MARKET_OFFLINE` ve **eşleşme kurulmaz**; bankrol/batarya girişte ön sınanır (402/409); kuruluş düşerse ödeyemeyen düşer + haber, öteki `enqueuedAt` korunarak geri.
- **Düello `duel.ts`** (`SkDuel`): kuruluş = iki `SK_ARENA_STAKE` (−100.000 P1X = 1.000 $, D7 cüzdandan) + iki batarya (K1: 1 gold) + satır LIVE tek transaction; tik 1 s: iki equity maç satırları + canlı fiyattan (`aEquityP1x/bEquityP1x`), odaya `sk:arena tick`; bitiş `endsAt`: açık pozisyonlar tik fiyatından **terminalin tek kapanış yoluyla** kapanır → nakitten yüzde PnL → `duelOutcome` · ELO (`dB = −dA`, `rating.ts`) · `duelGold` 10/5/0 · `duelPoints` → `SK_ARENA_PAYOUT` (kalan nakit + gold); yazım tek sefer (LIVE→DONE koşullu + `idempotency`). Pes etme `POST /duel/:id/forfeit`: FORFEIT_X, pes eden kayıp, gold/puan 0 (m9-store.05), nakdi döner; fiyat yoksa 409, maç açık kalır. Kopuş ≥ 60 s → VOID + `SK_ARENA_REFUND` iki tarafa (bankrol + gold); VOID maçın açık pozisyonu ilk canlı tikte worker süpürmesiyle kapanır, ödenmez.
- **Royale `royale.ts`** (`SkRoyale`/`SkRoyaleSeat`): slot `royaleSchedule` (10 dk sınırı, lobi 5 dk önce), satır koltuk alınırken doğar (`slotAt` tekil); koltuk = stake + batarya tek tx, satır kilidi (`FOR UPDATE`) ile 20 sınırı; başlamadan kalk → iade + koltuk satırı SİLİNİR (yeniden oturmak yeni stake; anahtar `sk-arena-stake:<royaleId>:<joinedAt ms>:<uid>` — `<royaleId>:<uid>` replay eder, koltuk bedava olurdu); **başlangıçta < 2 gerçek koltuk → CANCELLED + herkese iade (D6)**; fiyat yoksa bekler (süre uzamaz), 60 s → CANCELLED; elenme `nextOutAt` 60 s: `nextOut` (eşitlikte sonra oturan), çıkanın pozisyonu zorla kapanır, `placeForOut(çıkan, koltuk sayısı)` · `royaleGold` · `royalePoints` · `royaleCosmetic` (M2 yok → yalnız `cosmeticRarity` kaydı) → payout; son kalan 1., DONE; kaçırılan aralıklar art arda aynı fiyatla. Oyun ortası kopuş → CANCELLED: elenmemişlere iade, elenmişler zaten ödendi. ELO oynamaz.
- **Terminal köprüsü (`terminal.service.ts` iki fonksiyon, add-only; `terminal.schema.ts` `matchId?`):** `POST /sk/terminal/positions` + `matchId` → `mac.baglam.ts` (DUEL/ROYALE/FOCUS; S5-a odak aynı köprüyü okur) → piyasa maçın (409 `MATCH_MARKET`), başkasının/bitmiş maç 404 `MATCH_NOT_FOUND`/409 `MATCH_OVER`; maç başına tek açık (409 `POSITION_OPEN`); teminat maç nakdinden (nakit = bankrol − Σ teminat + Σ ödeme, `mac.rules.ts`; < 1 $ ya da aşım → 402 `NO_FUNDS {availableUsd}`); cüzdan ve gold DOKUNULMAZ; satır `matchContext/matchId`. Kapanış (`kapanisTransaction`): `matchId` varsa MAIN ödemesi YOK, `payoutP1x` nakdin kaynağı; imza aynı. **Terminal okumaları `matchId: null`:** `GET /positions`, `GET /trades` (+ ay maliyeti), `/board`, `/lanes` (not §3.1 "listelemez"; aksi maç işlemleri Fun tahtasını kirletirdi). `/flow` ve gözcü dokunulmadı (maç pozisyonu gerçek pozisyondur; likidasyon/TP/SL tek motor).
- **Uçlar `/sk/arena/*`** (`SK_ARENA_ENABLED` arkasında, kapalıyken 404; `sk.kimlikli.route.ts` +1 satır): `GET /me` · `GET/POST/DELETE /queue` · `GET /duel/:id` · `POST /duel/:id/forfeit` · `GET /royale` · `POST /royale/join` · `POST /royale/leave` · `GET /royale/:id` · `GET /board` (S5-0 `board.reader.arenaBoard`, 00:00 UTC). DTO'lar `arena.route.ts` @openapi'de (iOS I5-d sözleşmesi). Rakibin pozisyonu görünmez (yalnız equity/PnL + `hasPosition`).
- **WS:** ikinci mekanizma YOK — S5-0 `skDegisti('sk:arena', {matchId, kind}, yon)`; `matched/ended/royale_lobby/royale_out/royale_cancelled` odaya + `to` oyunculara, `tick` yalnız odaya (≤ 1 kare/s), `queued`/kuyruk düşmesi `matchId: queue-<süre>` `to` oyuncuya. Kare gizli veri taşımaz.
- **Worker `sk-arena.worker.ts`** (`run-worker.ts` +1 satır): eşleşme 2 s, tik 1 s, kopuş belleği piyasa başına (süreç açılışından sayar), nabız `health:heartbeat:skArena` → `/health` `workers.skArena` (raporlanır, üst `status`u boyamaz; `health.*` +2 satır). Fiyat terminalin okuyucusu (≤ 5 s, yedek yok).
- **Saat `arena.saat.ts`:** presenter hızlı mod prototipteki gibi sunucu eylemi DEĞİL (bir oyuncu ötekinin zamanını hızlandıramaz); yalnız `SK_CLOCK_OFFSET_MS` (üretim dışı) — uçlar ve worker aynı saati okur.

**Kanıt** (kendi ortam: `node_modules` APFS klonu `Server-m4`ten + `prisma generate`; `.env.test` → `../Server/.env.test` bağ, okunmadı; DB **`cryptohighway_sk_arena_test`** boş `createdb` + `migrate deploy` tüm zincir "up to date"; **Redis db 2** — db 14 DOLU ölçüldü (20 anahtar `sk:token:*`), boş 2/10 → 2; port 3013 açılmadı, gerekmedi)
- `tests/sk/sk-arena.test.ts` **R1–R12 · 17/17**: kapalı doğar · OFFLINE 409 + fiyatsız eşleşme yok (**vektör `arena.yeni.offline-409-01`**) · kuruluş (stake/batarya/matched) · matchId köprüsü (201, cüzdan sabit, liste boş, tek açık, yanlış piyasa, yabancı 404, aşım 402) · tik · bitiş (**ELO +16/−16 toplam 0**, gold 10/0, puan 100/10, **para korunumu Σ MAIN farkı = Σ(ödeme − teminat)**, derece/lig, board, geçmiş, ikinci tik ödemez) · pes etme (FORFEIT_B, 0/0, ELO toplamı 0, fiyatsız 409) · kopuş 61 s VOID + iade + süpürme · **royale 1 koltuk CANCELLED + iade (vektör `arena.yeni.royale-iptal-01`)** · **2 koltuklu royale** (kalk/iade/yeniden otur ikinci stake → LIVE → 60 s → A 2. 30/400/rare, B 1. 50/600/epic, DONE, korunum, ikinci tik ödemez) · nabız alive · saf kurallar.
- **`arena.json` okuması:** 19 vektör = 12 m9 + 5 m9-store + 2 iskelet. 12 m9 → 6 kural yeşil + 6 KURAL FARKI sabit (m9.03/04/05/07 bot ister, m9.10 görünüm, m9.11 board+cutoff store) — **bot yok kuralıyla kalıcı**, `vektorler.test.ts` dokunulmadı; 2 iskelet gerçek iddia olarak bu süitte; 5 store senaryosu (01 bütün royale · 02 iade · 03 startNow/fast sunucu eylemi değil, saat kaydırması · 04 streak = mutasyon kaynağı §3.6 · 05 pes etme) uçtan uca karşılık.
- Komşu süitler kendi DB'mde: `tests/sk/{sk-terminal, sk-terminal-gozcu, sk-m4-sozlesme, sk-m4-ws, vektorler, sk-akis, sk-seffaflik, sk-bayrak-kapisi, sk-bayrak-tohumu}` **9/9 · 157 geçti + 12 todo** · `tests/{jobs, configuration, sockets, core/ws-yetki}` **13/13 · 102/102**.
- `tsc` src 0 · tests 0 · `sk_saf_kural_guard` ✅ (40 dosya; `mac.rules.ts` yeni saf) · eklenen satırlarda ad taraması 0.
- **Mutasyon** `tools/nobet/sk_arena_mutasyon.py` (koşucu `SK_MUTASYON_KOSUCU`) → karne `sk-arena-mutasyon-karnesi.txt`: **15/15 — 14 mutasyon kendi testini kırdı (M1 stake · M2 VOID iadesi · M3 royale eşiği · M4 kapanış MAIN'e sızar · M5 elenme yönü · M6 kopuş 600 s · M7 pes etme sonucu belirlemez · M8 pes edene puan · M9 terminal listesi · M10 pencere · M11 ELO korunumu · M12 bayrak · M13 teminat aşımı · M14 royale gold), kontrol yeşil.** İlk koşuda 3 sorun bulundu ve düzeltildi: M4 derlenmiyordu (`&& false` TS daraltması → `Tests: 0 total` + jest takılması; çapa `r.matchId.length < 0`), M6 testi sabiti okuyordu (`ilerle(KOPUS_VOID_MS + 1000)` → literal 61 s, sabit R12'de 60.000 iddiası), M7 anlamsızdı (pes eden = kayıp → `duelGold(0)` zaten 0; yerine "pes etme sonucu belirlemez" — R7 kırıyor). Not: macOS'ta `timeout` yok, sınav python `communicate(timeout)` ile sınırlı.
- OpenAPI (`swagger-jsdoc failOnErrors`): `sk-arena` + `sk-terminal` + `sk` dosyaları temiz, `/sk/arena/*` **9 yol**; tam ağaç taraması tabandaki `sk-piyasa/piyasa.route.ts:22` YAML hatasında düşüyor (S4-C `7a26a815`, bu dalın değil, dokunulmadı — orkestraya yazıldı).
- **Ölçülen sapmalar (plan G-notları):** (G1) `positions.service.ts` yok — köprü `terminal.service` 2 fonksiyon; (G4) ELO yuvarlama ayrışması yalnız tam ½ kesirde (1000–1400 tamsayıda 0 vaka ölçüldü) — korunum yine kodda; (G6) kuyruk piyasa sütunu yok → süreye göre eşleşme, piyasa rotasyon (prototipte oyuncu seçerdi; şema S5-0'ın; istenirse add-only göç); (G7) `SK_CLOCK_OFFSET_MS` kodda yoktu → `arena.saat.ts`.

**Açık / devir**
- iOS I5-d: `RealTimeService` `sk` konusu + `sk:match:<id>` odası; DTO'lar bu bölüm + `arena.route.ts`; iki simülatörde iki hesap elle deneme (orkestra) — jest'te uçtan uca yeşil, telefonda ölçülmedi.
- Kozmetik drop: `SkRoyaleSeat.cosmeticRarity` kaydedilir, eşya M2 birleşince basılır (idempotent geriye dönük — S5-f).
- Batarya iadesi `MAC_BATARYASI_GOLD` sabitinden (K1: 1,0× → 1 gold); M2 klavye kaldıracı değişince koltuğa ödenen gold sütunu gerekir (add-only), bugün uydurulmadı.
- Kuyruk düşmesi/kuruluş reddi WS karesi `kind: ended` + `matchId: queue-<süre>` (S5-0 `SkArenaOlayi` türüne yeni ad eklenmedi); iOS bunu "sıradan çıktın" okur.
- Streak (§3.6): `SK_ARENA_PAYOUT` satırı yazılıyor; M2/M3 streak servisi bu kaynağı okuyor mu ölçülmedi (bu dilimin işi değil).
- Birleşim (S5-f): `sk-m4`e `--no-ff`; çakışma beklenen: `sk.kimlikli.route.ts` (+1 import/+1 mount), `run-worker.ts` (+1/+1), `terminal.service.ts` yalnız S5-a odak dokunursa. `economy.service.ts`, `schema.prisma`, `wssOnline.ts`, `sk.yayin.ts` DOKUNULMADI.
## 2026-09-29 · M4 · S5-d BTC FALL v2 (dal `sk-btc-fall`, worktree `../Server-btcfall`, taban `origin/sk-m4` @ `8a516a31`; Opus 5.5 · High; `sk`ye BİRLEŞMEDİ)
Kaynak: `M4-MIMARI-NOTU.md` §2.4 · §3.2 · §4.4 · §4.5 · §7 · §9 D2 · D8. Kod commit'i `1f9b45c3`; ⓘ + DURUM bu commit.

**Sözleşme — iOS I5-e için (bayrak `SK_BTC_FALL_ENABLED` + şemsiye `PHOTON_ENABLED`, ikisi kapalı doğar; kapalıyken 404)**
| Uç | Gövde |
|---|---|
| `POST /photon/mergefall/v2/start` | 201 `{ data: { id, seed (32 hex, sunucu), rulesVersion:"SK_2", startedAt, stock:{TOKEN_BURN, PUMP_IT, P2P_SWAP, DUST_SWEEP} } }` · kullanıcının yarım SK_2 koşusu `CANCELLED` + `voidReason "ABANDONED#-"` (ödülsüz) |
| `POST /photon/mergefall/v2/:id/finish` | gövde `{ events }` · 200 `{ data: { id, status:"FINISHED", rulesVersion, valid, serverScore\|null, voidReason\|null, payoutP1x, powersUsed, summary:{drops, merges, powers, tierMax}, finishedAt } }` · 400 biçim bozuk (koşu ACTIVE kalır) · 403 başkasının · 404 yok · 409 `MERGEFALL_RACE` (zaten bitti) · 409 `MERGEFALL_RULES` (1.3 koşusu) |
| Olay defteri (`v2.denetim.ts`) | `t` = başlangıçtan ms, **floor** tamsayı · `['d', i, tier, x, t]` düşürme (i sıra 0,1,2…; tier = istemcinin `dropTier(seed,i)`; x 0…1, kaydedilir) · `['m', tier, t]` iki `tier` → bir `tier+1` · `['p', güç, t]` P2P_SWAP · `['p', güç, t, tier]` TOKEN_BURN/PUMP_IT · `['p','DUST_SWEEP', t, tier, n]` (kutu boşsa tier/n yok) |
| VOID kodları | `voidReason = <KOD>#<olay sırası>` (defter dışı `#-`): SPAWN · DROP_INDEX · CONSERVATION · TOP_TIER · TIME_ORDER · DROP_INTERVAL · DURATION · EVENT_RATE · LATE_FINISH · POWER_STOCK · POWER_COOLDOWN · POWER_TARGET |
| Ödeme | geçerli koşu: `SK_BTC_FALL_PAYOUT` `deltaP1x = serverScore` (MAIN; 100 P1X = 1 $), anahtar **`sk-btc-fall:<id>`**, 0 puan da yazılır; `MergefallLeaderboard` kuyruğu (1.3 ile aynı tablo). VOID: ödeme yok, sıralama yok, güç düşmez, `eventsJson` + `voidReason` kalır |
- **1.3 uçları AYNEN** (`mergefall.service/controller/schema` dokunulmadı): UNITY_13 satırı eski `/score` `/finish` ile oynar, `mergefall:<id>` + `MINIGAME_REWARD` öder (B10 ölçtü). **Yeni:** eski `/:id/score` `/:id/finish` SK_2 satırına 409 `MERGEFALL_RULES` (istemci skoru + denetimsiz ödeme yolu kapalı); bulunamayan/UNITY_13 satır eski işleyiciye aynen geçer. Tek dokunuş `mergefall.route.ts`: import + `router.use(btcFallV2Router)` (eski uçlardan önce).
- **Güç stoğu sunucuda düşer** — ölçüldü: 1.3 Unity stoğu yalnız cihazda düşürüyordu (`UserInventorySO.ConsumePowerUp`, sunucuya çağrı yok). Eşya kodları Unity varlığından: `ITEM_TOKEN_BURN · ITEM_PUMP_IT · ITEM_P2P_SWAP · ITEM_DUST_SWEEP` (seviye 0; kullanılabilir = quantity − etkin mağaza/pazar rezervi). Düşüm koşullu (`quantity ≥ n + rezerv`); yarışta tutmazsa koşu `POWER_STOCK#-` VOID, yapılan düşümler geri alınır.
- **Unity'den ölçülenler (salt okur):** bekleme GÜÇ BAŞINA (`PowerUpSO.lastUsedTime`); Burn/Pump/Swap tepe kademeyi seçemez (`PowerUpManager.HandleInput` `!IsMaxTier`); Sweep tahtadaki en düşük kademenin HEPSİNİ siler, tepe en düşükse hiçbir şey (`DustSweepPowerUpSO.cs`); Swap iki seçim ister.

### Anahtar öneki — KARAR (KARAR 16; Reader'a sorulmadı): **A — v2 anahtarı `sk-btc-fall:<id>`**, rollup genişletilmedi
- **Seçenekler:** (A) v2 ödemesi `sk-` önekli anahtar · (B) `mergefall:<id>` kalır, şeffaflık rollup'ı iki öneki okur.
- **Neden A:** (1) Şeffaflığın kuralı TEK: "SK defteri = `sk-` önekli anahtar" (`SEFFAFLIK_ONEKI`, DTO `scope.keyPrefix:"sk-"` web K10 + iOS'a yayımlı sözleşme). B bu kurala bir istisna ekler, `seffaflik.service.ts`in 5 önek sorgusunu (4 ham SQL + 1 Prisma) ve yayımlı DTO'yu değiştirir, üstelik `mergefall:` önekinde 1.3'ün `MINIGAME_REWARD` satırları da var → tür süzgeci gerekir. Tek doğruluk kaynağı ilkesi — AI `/Users/Shared/Masters/ai-automation/Live-Captions&Screens/AI Automation/5. Previous AI Awareness Cycles/AI Workshops/Weekly Workshop/AI Agents/02-ALTYAZI-ASR-SES.vtt` [00:16:46–00:17:05]. (2) "Öneki değiştirmek 1.3 idempotency'sini böler" kaygısı ölçüldü ve karşılandı: çift ödemeyi anahtar değil **satır** keser — bitişin ilk yazısı koşullu `ACTIVE → FINISHED` (K-15), SK_2 satırı eski uçla bitirilemez (B10), eşzamanlı iki bitişten biri 409 (B5); anahtar yalnız aynı yolun tekrarını keser. Çift tık iki oturum açmaz ilkesi — AI `…/AI Automation/4. Installing The Current AI Awareness Cycle/Processing Payments/Stripe/Stripe Plan/02-ALTYAZI-ASR-SES.vtt` [00:03:18–00:03:29]. (3) Eski adres yeni yapıda kaybolmaz: 1.3 satırı 1.3 anahtarıyla ödenmeye devam eder (`mergefall:<id>` dokunulmadı) — AI `…/5. Previous AI Awareness Cycles/Previous AI Awareness Cycles/Previous AI Awareness Cycles/Legacy Systems Transfer/02-ALTYAZI-ASR-SES.vtt` [00:03:30–00:04:00]. (Üç pasaj bu oturumda diskten açıldı.)
- **Kanıt:** B3 — ödeme satırı `sk-btc-fall:<id>`, `seffaflik(now).today.trace` `SK_BTC_FALL_PAYOUT` `rows 1 · usd = serverScore/100`.
- **Bayatlayan yorum (S5-0'ın dosyası, dokunulmadı):** `economy.service.ts:173` "anahtar 1.3 ile AYNI `mergefall:<id>`" ve M4 notu §3.5 aynı cümle → birleşimde orkestra düzeltir (öneri metni rapordadır).

### Yorum kararları (not ↔ ölçüm; gerekçe kodda)
- **EVENT_RATE yalnız düşürmeyi sayar** (§4.4 "olay sayısı ≤ süre / 0,58 s", SUNUCU saatine karşı). Birleşme korunumla sınırlı (≤ düşen + 11), güç bekleme + stokla sınırlı; ikisini saymak dürüst hızlı oyunu VOID ederdi — hesap: 650 ms'de 20 düşürme + 5 güç ≈ 12,35 s; 25 × 580 = 14,5 s > 12,35 + 2 s. Düşürme sayımıyla dürüst oyun hiç düşmez (650 > 580).
- **"10 dk" oyunun süresi değil, bitişin payı** (§4.5): son olaydan sonra `finish` en geç 10 dk içinde gelmeli. Oyun süresine tavan koymak Unity kuralını değiştirirdi (§9 D8 kolaylaştırma/zorlaştırma yok). Sabit `BTC_FALL_GEC_BITIS_MS`.
- **Bekleme/aralık toleransı:** floor'lu `t` ile b − a ≥ X ⇒ ⌊b⌋ − ⌊a⌋ ≥ X; güç beklemesi toleranssız 5.000 ms, düşürme aralığı S5-0'ın `dropIntervalMs × 0,9` = 585 ms.
- **Gövde:** global `express.json()` 100 KB → dizi biçimi (olay ≈ 20 B ≈ 5.000 olay); şema tavanı 12.000 olay (sınırı gövde koyar).

### ⓘ (ev Server, prototipte yok) — `src/content/sk/info/btcfall.icerik.json` + `info-tr/btcfall.icerik.tr.json`
- 5 sayfa `btcfall.page · tiers · powers · gameover · score`, EN + TR, kendi cümlemiz; coin marka adı / motor adı YOK (yalnız oyunun adı "BTC Fall"; B13 ölçer). Sayılar kural tablosundan (B13): 0,65 s · 0,2 + 2 s · 5 s · 12 coin · 5/3/2 · 4/3/2/1 · 2…256 · 100 puan = $1 · T9 $2,56 · 10 dk. Sınır oyuncuya yazılı: "konum denetlenmez, hamlelerin mümkün olduğu denetlenir".
- **TR `pending`** (yazan onaylamaz — AI L245 "kendi işini puanlayan"): `index.json › tr.bekleyen = [btcfall, terminal]` (`cikar.mjs` yeniden üretti; öteki 34 grup bayt bayt aynı, `--denetle` fark 0). `tr-dil-anahtari` 34 → 35 grup, D4 bekleyen `[btcfall, terminal]`. TR denetimi onaylayınca D4'ten çıkar.
- iOS: Server ⓘ değişti → iOS `sk` pre-push aynası (`tools/sk-bilgi/ayna.py --yaz`) bu dal birleşince; I5-e kendi dalında `SK_SUNUCU_WORKTREE=Server-btcfall`.

**Kanıt**
- `btc-fall.json` **9/9** (korunum 4 · zaman 2 · güç 2 · void 1; `vektorler.test.ts` yeni-vektör izi `M4-MIMARI-NOTU.md:<satır>` + dosya başına kayıt — `tierPoints` adı merge-fall ile çakışıyordu; toplam 52 → 57).
- `tests/sk/sk-btc-fall.test.ts` **15/15** (B1–B12 uçlar/DB/para + B13 ⓘ 3).
- **Bozma sınavı (6, hepsi geri alındı, diff 0):** birleşme korunumu söküldü → korunum-02 kırmızı · güç beklemesi → guc-01 · Sweep puanı → korunum-01 + guc-02 · EVENT_RATE → zaman-02 · eski uç koruması → B10 · ⓘ'ye marka adı + yanlış süre → B13 ×2.
- Geniş koşu (dilim DB; `tests/{sk,photon,leaderboard,memoryCore,icerik,configuration,ops,jobs,schema,statistics}`): **106 süit · 1.849 geçti · 8 todo · 4 kırmızı** — 4'ü (`icerik/envanter-haritasi-nobet` · `icerik/hat-derinligi-nobet` · `icerik/paralel-kulvar-nobet` · `schema/okunmayan-alan-guard`) **tabanda da kırmızı**: temiz `origin/sk-m4` @ `8a516a31` geçici worktree'de aynı 4 süit 4 kırmızı / 170 geçti (okudukları `feature-flag.service.ts` + S5-0 şema alanları bu dalda değişmedi). `sk-seffaflik` ilk geniş koşuda 1 kez kırmızı, tek başına 11/11, `sk-btc-fall` ile birlikte 26/26, ikinci geniş koşuda yeşil → aralıklı; ilk hatanın ayrıntısı yakalanamadı (ölçülemedi). `photon/oda-paylasimi` benim yorumumdaki `` `/v2/*` `` dizisini blok yorum sandı → yorum düzeltildi, 6/6.
- `tsc` src 0 · tests 0 · `sk_icerik_guard` temiz (196 sayfa) · `sk_tr_parite_guard` 196/196 · `cikar.mjs --denetle` fark 0 · eklenen satırlarda ad taraması 0.
- Ortam: test DB **`cryptohighway_sk_btcfall_test`** (boş `CREATE DATABASE` + `migrate deploy` tüm zincir, `migrate status` up to date) · Redis **db 2** (koşu anında ölçüldü boştu; orkestra sonradan dağıttı: 2 = S5-a, 8 = S5-c, 10 = S5-b, **9 = S5-d** → sonraki koşular db 9. db 2'de kalan 18 süresiz `sk:token:*` anahtarının kaynağı ölçülemedi — S5-a da yazıyor olabilir — silinmedi) · `node_modules` APFS klon `../Server-m4`ten (aynı taban) · `.env.test` → `../Server/.env.test` sembolik bağ (okunmadı) · **port 3014 açılmadı** (supertest yeterli) · dev DB'ye dokunulmadı.

**Açık / devir**
- `economy.service.ts:173` yorumu + M4 notu §3.5 anahtar cümlesi bayat (yukarıda) — orkestra birleşimde.
- 10 dk bitiş payı ⓘ'de oyuncuya görünen bir sayı; kaynak izi kaydı YOK (`kayit.json` S5-0/orkestranın) → ölçülemedi: iz kodu yok.
- Aynı kullanıcı 1.3 uygulamasında `POST /photon/mergefall` çağırırsa ve o an ACTIVE bir SK_2 koşusu varsa, eski `createMergefall` onu döndürür (eski koda dokunulmadı); eski `/score` 409 alır. İki uygulamada eşzamanlı oyun gerekir; SK_2 koşusu yeni `start` ya da bitişle kapanınca çözülür.
- Swift harness (I5-0) `btc-fall.json`ı okursa `btcFallDenetle` yoktur → sunucu tüketicisine özgü; tohum iddiaları (`openingTier`/`dropTier`) Swift önizleme çekirdeğiyle paylaşılır.
- `vektorler.test.ts` S5-a/b/c ile ortak dosya: yeni-vektör desteği genel yazıldı (kimlikte `.yeni.`), birleşimde sayım satırları elle toplanır.

## 2026-09-29 · M4 · S5-0 SÖZLEŞME (dal `sk-m4`, worktree `../Server-m4`, taban `origin/sk-m3-birlesim` @ `d78199df` — orkestra kararı; Opus 5.5 · Medium; `sk`ye BİRLEŞMEDİ)
Kaynak: `M4-MIMARI-NOTU.md` §3 · §4.3 · §7 · §8.1 S5-0. Tabana iki birleşme: `origin/sk-m4-vektor` (52 vektör, `45beeb22`) + `origin/sk-inis-kapisi` (pre-push kapı onarımı, `d554d22a`). Kod commit'i `2868143e`.

**Ne var**
- **Göç `20261008120000_sk_m4`** (yalnız ekleme, idempotent; `0_baseline` aynası da yazıldı — `kurulum-tabani` kapısı): 8 enum · 9 tablo (`SkLfkItem SkLfkRun SkFocusSession SkMergeFallGame SkArenaRating SkArenaQueue SkDuel SkRoyale SkRoyaleSeat`) · `ActiveMission` +`matchContext` +`matchId` +indeks `[matchId,status]` · `Mergefall` +`rulesVersion` (DEFAULT `UNITY_13`) +`seed` +`eventsJson` +`serverScore` +`voidReason`. **Ad sapması:** not `20261001…` diyordu; M3 20261001–07'yi aldı, zincir sırası için 20261008. `schema.prisma` diff **+304 / −0**; `User`a 9 geri ilişki. `SkArenaRecord` doğmadı (not §3.2).
- **Bayraklar** (kapalı doğar): `SK_LFK_ENABLED` · `SK_MERGE_FALL_ENABLED` · `SK_ARENA_ENABLED` · `SK_BTC_FALL_ENABLED` (not `SK_LFK` diyordu; repo kalıbı `_ENABLED`).
- **Mutasyon türleri (8):** `SK_LFK_REWARD` · `SK_FOCUS_STAKE/PAYOUT` · `SK_MERGE_FALL_REWARD` · `SK_ARENA_STAKE/PAYOUT/REFUND` · `SK_BTC_FALL_PAYOUT`; anahtar kalıpları tür yorumunda.
- **WS — İKİNCİ MEKANİZMA KURULMADI:** M3 (S4-A) `'sk'` konusu + `sk:update` kanalı zaten vardı. M4 üstüne: soket başına `skRooms` (`sk:match:<id>`, desen `[A-Za-z0-9_-]{1,64}`, soket başına 4), `subscribe {topics:['sk'], skRooms:[…]}` ile giriş, `unsubscribe {skRooms}` ile çıkış, `sk` konusundan çıkış odaları boşaltır; `subscribed` yanıtı `skRooms` döndürür. Not'un Redis `sk:change` dürtmesi = `sk.yayin.ts` › `skDegisti(tur, {matchId, kind}, yon)`: aynı `sk:update` kanalına zarf + `yon {room?, to?}`; `wssOnline` `yon`u kareden ÇIKARIR, yalnız alıcılara yollar; `yon`suz (M3) kareler eskisi gibi bütün `sk` abonelerine. Türler `sk:arena` (`queued|matched|tick|ended|royale_lobby|royale_out|royale_cancelled`) · `sk:lfk` (`ended`; `matchId` = `SkFocusSession.id`).
- **`sk-arena/btc-fall.rules.ts`** (saf): Unity tablosu aynen — 9 kademe (T1 DOGE … T9 PIX tepe, `art` alanı), puan 2^(k−1) (1.3 `MERGEFALL_TIER_SCORES` ile test eşit), düşüş 5/3/2, açılış 12 top 4/3/2/1 (0,02 s), aralık 650 ms, taşma 200 + 2.000 ms, güç bekleme 5.000 ms; güç puanı (Burn/Pump (k+1), Sweep n×(k+1), Swap 0 — Unity `PowerUps/*.cs`'ten ölçüldü); tohumlu `dropTier`/`openingTier`; denetim toleransları ayrı sabitte (`BTC_FALL_DENETIM`, Unity değeri değil). **Kaynak izi 5 yeni kayıt** (READER_KARARI, Unity dosya:satır): `EOK5SZ3D` puan · `EO8HTRNH` ağırlık · `SZ8VNN6W` aralık · `SZJR136R` taşma · `SZ6R7HA6` güç; `kayit.json` 152 → **157**, `kaynak-izi.test.ts` sayısı güncellendi.
- **`sk-arena/board.reader.ts`:** `lfkBoard` / `mergeFallBoard` / `arenaBoard({dayStart, now, viewerId?, top?})` → `{rows, you, total}` (prototip imzası); yalnız DONE gerçek satırlar (LFK en iyi LASER+LSA puanı · MF en iyi skor · Arena düello+royale puan toplamı); bot yok, boşsa `{[], null, 0}`; satır `userId` taşır; `tier`/`plus` = **null (ölçülemedi: M2 `SkKeyboard` bu tabanda yok)**.
- **MODULE_BUILT → bayrak:** `sk.config.ts` › `MODULE_FLAG` (lfa → SK_LFK · mergeFall → SK_MERGE_FALL · duel/royale → SK_ARENA) + `modulAcikMi(id, bayraklar)`. `MODULE_BUILT` ve argümansız `visiblePath()` prototip paritesi için AYNEN (m7/m8/m9 vektörleri bunu sınar); `trial.rules.ts`e (sk-ilerleme) dokunulmadı — çalışma anı tüketicisi `modulAcikMi` kullanır.

**Kanıt**
- Kabul komutu (boş `cryptohighway_sk_m4_test`, `migrate deploy` tüm zincir): **`tests/sk` 40/40 süit · 605 geçti + 12 todo** (todo = S5-a/b/c/d'nin vektör iskeletleri). Şema↔DB farkı yalnız tabandaki bilinen `idx_useritem_acquisition_earned` (M3'te de aynı).
- Yan süitler (`tests/ops/kurulum-tabani` · `tests/core/ws-yetki-ve-hiz-siniri` · `tests/sockets` · `tests/chat/dm-abonelik` · `tests/configuration` · `tests/jobs`): **15/15 · 115/115**.
- Yeni nöbetler: `sk-m4-sozlesme` 13 (C1 göç add-only + VAKUM · C2 DB sütun/tablo · C3 bayrak kapalı · C4 modül↔bayrak + prototip paritesi · C5 tür · C6 tur-dönüşü + `idempotency` tekil · C7 kurul · C8 BTC Fall) · `sk-m4-ws` 8 (üretim `initWebSocketServer` + gerçek `sk:update` işleyicisi, sahte soket). **Bozma:** fanout "bütün sk abonelerine" yapılınca W1+W5 kırmızı · `dropWeights` 5→6 yapılınca C8'de 2 kırmızı; ikisi geri alındı (diff 0).
- `tsc` src 0 · tests 0 · `sk_saf_kural_guard` temiz (39 dosya) · pre-push **21 kapı kırmızı yok** · eklenen satırlarda ad taraması 0.
- Ortam: kendi `node_modules` (`cp -c -R ../Server/node_modules`) + `prisma generate` burada; `.env.test` → `../Server/.env.test` sembolik bağ (okunmadı). Port 3010 açılmadı (gerekmedi). Dev DB'ye dokunulmadı.

**Açık / devir**
- `SK_BTC_FALL_PAYOUT` anahtarı not gereği `mergefall:<id>` (1.3 ile aynı) → şeffaflık rollup'ı (`sk-` öneki) bu ödemeyi SAYMAZ. S5-d karar verir (öneki değiştirmek 1.3 idempotency'sini böler).
- Dev DB birleşim günü bu göçü de alır (`migrate deploy`; Reader Terminal.app — sınıflandırıcı tuzağı).
- iOS: `kayit.json` 157 satır → iOS `kaynak_izi` aynası I5-0'da `SK_SUNUCU_WORKTREE=Server-m4` ile (kardeş klasör adı, `../` yok).
- S5-a/b/c/d `sk-m4`ten dallanır; vektör iskeletlerini sahipleri yazar (lfk 16 · merge-fall 13 · arena 19 · btc-fall 4).

## 2026-09-29 · ACİL — `inis_maliyeti_kapisi` takvim bombası (dal `sk-inis-kapisi`, worktree `../Server-inis`, taban `origin/sk` @ `50ed00f1`; Fable 5.1 · High; `sk`ye BİRLEŞMEDİ — Reader "birleştir")
- **Olay (orkestra ölçtü 00:5x):** pre-push 21 kapıdan 1 KIRMIZI — "ENTEGRASYON DALI YAŞLANDI — ortak ata 31 gün (eşik 30)". Kapı 1.3'ten devralınmış anatomi hattını ölçer (`~/Documents/CryptoHighwayIOS-anatomi` = IOS deposunun worktree'si · `feat/ev-ekrani` → `feat/simulated-framing-compliance`). Bugünden itibaren HER Server dalının push'u reddediliyordu.
- **Kök neden (ölçüldü, salt-okur):** hat 2026-09-11'de İNDİ — `merge(inis/anatomi-1)` `7248457c`: dalın 18 commit'inin **15'i cherry-pick** ile canlıda (yazar tarihi + başlık birebir), **3'ü salt-defter** (`DURUM/CEVAPLAR/HUKUM-DEFTERI/THE_NEW_READER/CLAUDE.md`) bilerek atlandı. Cherry-pick soy kurmaz → `rev-list` 18'i "inmemiş" saydı, inişin kendi dosyalarını "ÇAKIŞMA 23 KOD" diye büyüttü; ortak ata 30 günü geçtiği gün inmiş hat için kapı kırmızı. Anatomi hattında 09-11'den sonra commit yok; SK programında bu hat için açık iniş maddesi yok (plan §0 / arşiv / EL-KITABI grep: yalnız arşiv "Dallar" satırı, 1.3 dönemi; EL-KITABI "eski ajanın anatomi belgeleri girdi değildir").
- **Karar (KARAR 16 → `DERSLER.md` KARAR 26; Reader'a sorulmadı):** kapı susturulmadı, eşik büyütülmedi. **Y4 eklendi:** "inmemiş" = canlıda **aynı yazar tarihi + aynı başlıkla** karşılığı olmayan **KOD** commit'i; yalnız defter dosyasına dokunan commit KOD değildir (ayrı raporlanır); inmemiş KOD 0 ise Y1 uyur, kapı `✅ HAT İNDİ (Y4)` bilgi satırı basar. **Kendiliğinden kapanır:** dala canlıda karşılığı olmayan tek KOD commit'i gelirse yaş kuralı yeniden ölçer. Yöneltme seçeneği (kapıyı `origin/sk` ↔ `sk-*` dallarına çevirme) SEÇİLMEDİ: o ayrı bir kapı olur, bu kapının olayı yanlış "done" tanımıydı.
- **Kanıt:** gerçek depoda kapı `rc=0` — "15 inmiş (cherry-pick) · 3 inmemiş defter · 0 inmemiş KOD" · YENİ `tools/plan/inis_maliyeti_mutasyon.py` **9/9** (KONTROL salt-okur + M1 yaşlı KOD kırmızı hükmü basar · M2 cherry-pick iniş yeşil · M3 iniş sonrası KOD kırmızı · M4 aynı başlık farklı tarih kırmızı · M5 yalnız defter yeşil · M6 genç ata yeşil · M7 vakum rc=2 · M8 dal=canlı; kapı sha256 önce=sonra) · **sabotaj:** Y4 eşleşmesi `if False` yapılınca sınav 3 kırmızı yakaladı, geri alındı · `kapilar.sh` (pre-push kümesi) **✅ 21 KAPI, KIRMIZI YOK** (5,3 s) · `--kapsam-sinavi` ✅ · ad taraması eklenen satırlarda 0 · `--no-verify` kullanılmadı.
- **`--tam` notu (pre-push'ta değil, önceden kırmızı, bu işten değil):** `indeks_kapisi` (her kod commit'inden sonra kırmızı, doğası), `kapi_test` T0 (aynı damgaya bağlı), `atif_kapisi` (kırık 122 / taban 86; `.md` adı indeksi, bu dalda `.md` eklenmedi). Mutasyon sınavı `--tam` listesine bağlandı (2,4 s; depo ölçmez, kapının kendi sınavı — `kapi_test.py` sınıfı).
- **Diğer dallar nasıl alır:** düzeltme `sk`ye girene dek her açık `sk-*` Server dalı `git merge origin/sk-inis-kapisi` (2 dosya değişti + 1 yeni; `DURUM.md` çakışırsa iki bölüm de kalır). `sk`ye ff girince gerekmez.
- **Gerçek anatomi deposuna ve ana `Server/`e yazılmadı.** Kapı ortam değişkeni `INIS_ANATOMI_DEPO` yalnız mutasyon sınavı içindir.

## 2026-09-28 · M3 BİRLEŞİM (dal `sk-m3-birlesim`, worktree `../Server-m3-birlesim`, taban `origin/sk` @ `50ed00f1`; Opus 5.5 · High; `sk`ye BİRLEŞMEDİ — Reader)
- **Sıra (`--no-ff`):** `sk-m3-arcade` (S4-A) → `sk-m3-efsane` (S3-B) → `sk-m3-events` (S4-B) → `sk-m3-piyasa` (S4-C) → `sk-m3-buyume` (S4-E). Her adımdan sonra `prisma generate` (kendi `node_modules`, `Server-tbirlesim`den APFS klon) + `tsc` src 0 / tests 0.
- **Çakışmalar (hepsi blok ekleme, mantık gerekmedi):** `schema.prisma` + `0_baseline` (dilim sırasıyla dosya sonu + `User` geri ilişkileri; ekleme-yerleştirme betiğiyle, her dalın eklediği blok birleşimde bitişik — ölçüldü) · `economy.service.ts` tür birliği (M1-D → M3-B → S4-B → M3-C → M3-E) · `sk.kimlikli.route.ts` mount sırası terminal → arcade → efsane → events → piyasa → invite/gift · `scheduler.ts` (M3-B 3 cron → S4-B 1 → M3-E 1) · `run-worker.ts` (arcade → etkinlik) · `sk_saf_kural_guard.py` (S3-B + M3-C K4 adları tek demette; S4-B `SERVISE_GIRMEZ` + M3-C `SAHTE_KALABALIK_SABITI` ikisi de) · `dogruluk.mjs` (M3-E bloğu öteki M3 bloklarının ardında) · `info/index.json` her adımda `cikar.mjs` ile yeniden (`--denetle` fark 0, bayat 0, `duzeltilenAlan` 179) · `DURUM.md` bölümlerin hepsi kaldı.
- **Birleştirenin ekledikleri (ayrı commit):** (1) S3-B `yayinla('sk:legend', {no})` devirde, `yayinla('sk:vote', {proposalId})` oyda — commit sonrası, en iyi çaba · (2) `wssOnline.ts`: S4-C `sk:piyasa` kanalının `sk:token`/`sk:manip` mesajı `sk:update` karesine sarılıp yalnız `sk` abonelerine · (3) Redis db çakışması: `sk_piyasa_mutasyon.py` db 7 → `SK_PIYASA_TEST_REDIS_DB` (vars. **10**; 7 S4-A'nın, 8/9/12 dolu).
- **Bilerek dokunulmadı:** `efsane.kaynaklar.ts` üç kaynak `null` kalır — KEYS façade + `SkLaneEntry` S3-A'nın (`sk-m3-kesim`), `SkKeyboard` M2'nin; ikisi bu birleşimde yok. S4-B `sk:event` yayını yok (dal yayınlamıyor; ayrı iş).
- **Kanıt:** test DB `cryptohighway_sk_m3_birlesim_test` (boş `createdb` + `migrate deploy` 26 göç, `migrate status` up to date; DB→şema farkı yalnız tabandaki `idx_useritem_acquisition_earned`, M3'ten değil) · Redis db 11 · `tests/sk` **34/34 süit · 516/516** · `tests/jobs` + `tests/configuration` **10/10 · 77/77** · ad taraması 0.
- **Göçler (add-only; DROP/ALTER COLUMN/RENAME/UPDATE 0):** `20261001000000_sk_m3_arcade` (2 kolon + 1 indeks) · `20261002120000_sk_m3_efsane` (7 tablo, 3 enum) · `20261004120000_sk_m3_events` (2 tablo, 1 enum) · `20261005120000_sk_m3_piyasa` (8 tablo, 4 enum) · `20261007120000_sk_m3_buyume` (3 tablo, 2 enum).
- **Dev DB (`cryptohighway_sk`, yalnız okundu) birleşim günü `migrate deploy` ile 8 göç alır:** `20260927120000_sk_terminal` · `20260927180000_sk_terminal_close_key` · 6 M3 göçü (arcade · efsane · events · piyasa · **akis** · buyume; son uygulanan: `20260926120000_sk_arcade`).
- **+ S4-D (`origin/sk-m3-akis` @ `73856662`, orkestra isteği):** `--no-ff`; çakışmalar blok ekleme (şema + `0_baseline` `SkTreasuryDaily` · bayrak tohumu `SK_FLOW_ENABLED`/`SK_TRANSPARENCY_ENABLED` · `/flow` + `/transparency` mount piyasa'nın ardında · `sk.treasury.rollup` cron 00:10) · `kaynak-izi/kayit.json` `sayim` elle birleştirilmedi, 152 kayıttan **yeniden sayıldı**: UYUSMUYOR 25 · DOGRULANDI 55 · DOGRULANAMADI 52 · READER_KARARI 20 · `sk.yayin.ts` S4-A ile bayt bayt aynı (`cmp`) · S4-D dosyaları (`sk-akis`, `sk-seffaflik` ham SQL `AT TIME ZONE 'UTC'` düzeltmesi, `terminal.service.ts` kancası, ⓘ perps/transparency) dal ucuyla bayt bayt aynı · göç `20261006120000_sk_m3_akis` (1 tablo `SkTreasuryDaily`, yıkıcı 0) · **kanıt:** boş test DB yeniden kuruldu + `migrate deploy` 27 göç · `tests/sk` (37 süit) + `tests/jobs` + `tests/configuration` **47/47 süit · 618/618** · tsc src 0 / tests 0. S3-A (`sk-m3-kesim`) bu dala girmez (M2 H2O'ya bağlı).

## 2026-09-28 · M3 · S4-D — perps akışı + şeffaflık (dal `sk-m3-akis`, worktree `../Server-m3-akis`, taban `origin/sk` @ `50ed00f1`; Opus 5.5 · High; `sk`ye BİRLEŞMEDİ)
Kaynak: `M3-MIMARI-NOTU.md` §3 (S4-D) · §4.1 sk-akis/sk-seffaflik · §5.6–5.7 · §7 · §8 · §9 D9; orkestra ilk mesajı (§8 S4-D bloğu). Commit'ler: `630d6c43` kod+test · `060ef9b8` ⓘ+kaynak izi+saflık · bu bölüm.

**Ortam (ölçüldü):** kendi `node_modules` (APFS klon `cp -c`; Prisma istemcisi buraya üretildi, paylaşılan `../Server/node_modules`e DOKUNULMADI) · `.env.test` → `../Server/.env.test` sembolik bağ (sır kopyalanmadı; `DATABASE_URL`/`REDIS_URL` süreç ortamından ezilir) · test DB **`cryptohighway_sk_m3_akis_test`** (`createdb -T cryptohighway_sk_test`; göç `migrate deploy` 2× — ikincisi "No pending") · **Redis db 11**: 6380'de dolu db'ler 0·1·3·4·5·6·7·8·9·12·15 (dbsize ölçüldü); planın db 8'i DOLU (1 anahtar) → boş olan 11 seçildi · port 3016 kullanılmadı (canlı sunucu açılmadı). ⚠ Pub/sub Redis db'sinden bağımsızdır (sunucu geneli): testler `publisher.publish`'i casusla yakalar, `sk:update` kanalına test karesi ÇIKMAZ (başka oturumların canlı sunucularına sızmasın).

### D-akış · eşik KARARI (DERSLER KARAR 16; Reader'a sorulmadı)
- **Karar:** büyük pozisyon = boyut **≥ 1.000 $** (100.000 P1X). Tek değişken `sk-akis/akis.rules.ts` › `AKIS_ESIK_USD = BASLANGIC_PAKETI_DOLAR (10.000 $, h.34) × FUN_KALDIRACI (1,0×, K3) × 1/10`. Kaynak izi **`EPMAMFDP`** DOGRULANAMADI → **READER_KARARI** (`kayit.json` sayım: DOGRULANAMADI 53→52, READER_KARARI 18→19).
- **Dayanak (a) — kapasiteden geri hesap, tek değişken:** `/Users/Shared/Masters/ai-automation/Live-Captions&Screens/AI Automation/1. Building Your First AI System/The Lean Mean Lead Finder Machine/Lean Mean Lead Finder Machine: Finding Persons/Batch runs/02-ALTYAZI-ASR-SES.vtt` [00:01:35–00:02:53] (oturum diskten açtı: sınır kapasiteden geriye hesaplanır, güvenli pay bırakılır, tek değişkende tutulur; kapasite değişince tek sayı değişir). Bugünkü kapasite = yeni oyuncunun açabileceği en büyük pozisyon (10.000 $); kaldıraç açılınca eşik kendiliğinden büyür.
- **Dayanak (b) — eşik metinde ve kodda AYNI karşılaştırma:** `…/AI Automation/1. Building Your First AI System/The Lean Mean Lead Finder Machine/Lean Mean Lead Finder Machine: Using Google To Find Business/Cap Results/02-ALTYAZI-ASR-SES.vtt` [00:01:54–00:02:15] (AI S8 karşı örneği: anlatım "eşit ya da büyük", kod "büyük"). Kod, ⓘ ve test `≥`.
- **Neden eski değerler değil (ölçüldü):** M1-D kodu **1.000.000 $** (Fun 1,0× ve 10.000 $ bakiyeyle ULAŞILAMAZ → panel sonsuza dek boş, kurulmamış şey kurulmuş gibi — AI S9 L084) · ⓘ **100.000 $** (kodla uyuşmuyordu) · prototip `bigUsd` 1.000.000 $ (üretilmiş kalabalık için) · M3 notunun önerisi 1.000 $ "ölçülmedi" idi.
- **Gerçek dağılım (ölçüldü 2026-09-28, salt okur):** dev `cryptohighway_sk`de `rulesVersion` sütunu yok (terminal göçü dev DB'ye birleşmeden sonra); `cryptohighway_sk_terminal` kopyasında SK_1 = **5 pozisyon, 10–30 $, 1,0×**, hepsi FUN/CLOSED → bugün hepsi eşiğin altında → **dürüst boş hâl**. Gerçek dağılım birikince eşik veriyle yeniden ölçülür (AI S2-c).

### Sözleşme — web K10 + iOS için TEK DTO (bayrak `SK_FLOW_ENABLED`, kapalı doğar; kapalıyken 404)
| Uç | Gövde |
|---|---|
| `GET /sk/flow` | `{ threshold:{usd:1000, op:"gte", sourceCode:"EPMAMFDP"}, items: FlowItem[] (≤ 20, en yeni önce: şu an AÇIK büyük pozisyonlar + son 10 dk'nın büyük likidasyonları), liq10m:{longs, shorts, count}, windowMs:600000, at }` |
| `GET /sk/flow/totals` | `{ threshold, open:{count, longs, shorts}, byMarket:[{marketId, longs, shorts}], liq10m, windowMs, at }` — açık pozisyonlar için yalnız **SAYI** (tutar tek pozisyonlu odada bandın sakladığını açardı) |
| `GET /sk/flow/liquidations` | `{ threshold, items: FlowItem[] (kind "liquidation", son 24 saat, ≤ 20), sinceMs:86400000, at }` — sohbet sistem satırlarının geçmişi |
| `FlowItem` | `{ id (16 hex, pozisyon kimliğinin tek yönlü özeti), kind:"open"\|"liquidation", marketId:"BTC"\|"ETH"\|"SOL"\|"JUP", side:"long"\|"short", mode:"fun"\|"ranked", leverage (1 ondalık), band:{minUsd, maxUsd\|null}, at (ISO) }` — **kimlik alanı YOK** (userId/ad/pozisyon id/tam boyut); bantlar onluk: [1k,10k) · [10k,100k) · [100k,1M) · [1M,∞) |
| `liq10m` | son 10 dk'da likide olan **her** SK pozisyonunun boyut toplamı ($, cent) + adet — küçükler dâhil (M1-D başlık sözleşmesi) |
| WS | konu `sk`, kare `{ type:"sk:update", payload:{ tur:"sk:flow", kind:"open"\|"close"\|"liquidation", id, large, marketId, side, leverage, band\|null, chat:"world"\|null, at } }`. Ne zaman: büyük açılış · büyük kapanış · **her** likidasyon. `chat:"world"` yalnız BÜYÜK likidasyonda → istemci dünya sohbetine **sistem satırı** çizer (metni kendi dilinde kurar). `ChatMessage`a YAZILMAZ (gönderen FK bir kullanıcı; "sistem" kullanıcısı = sahte oyuncu). |
- **Yayın yolu:** `src/features/sk/sk.yayin.ts` S4-A'nınkiyle **bayt bayt aynı** (`cmp` ✓) → birleşimde çakışmaz. `wssOnline.ts`e bu dalda dokunulmadı: `sk:update` kanalını `sk` abonelerine ileten satır **S4-A ile gelir**; S4-A birleşmeden kare aboneye gitmez (REST çalışır). Kanca TEK yer: `terminal.service` › `terminalOlayiYayinla` (manuel · gözcü · "hepsini kapat" aynı yoldan; `terminal.gozcu.ts`e dokunulmadı).
- **Eski uç `/sk/terminal/flow` (M1-D, iOS I-d `SKAkisPaneli`) KALIR**, şekli aynı (`{items[{id,kind,side,marketId,sizeUsd,at}], liq10m{longs,shorts}}`); eşiği artık aynı tek değişken (1.000.000 $ → 1.000 $). Kendi anlamı M1-D'deki gibi: son 10 dk'nın açılışları + büyük likidasyonları; `sizeUsd` tam. **I4-D** paneli `/sk/flow`a bağlar; eski ucun emekliliği ayrı karar.
- **Web K10 (`PerpsFlowPanel`, `sk-w3-fiyat`):** `/sk/flow` + `sk:flow` gelince OFFLINE'dan LIVE'a geçer; rozet OFFLINE kuralı (≤ 8 sn) akışa uygulanmaz — akış fiyat değil defter okur; sunucu yoksa OFFLINE doğru kalır.

### Sözleşme — şeffaflık (bayrak `SK_TRANSPARENCY_ENABLED`, kapalı doğar)
| Uç | Gövde |
|---|---|
| `GET /sk/transparency` | `{ scope:{ledger:"EconomyMutation", keyPrefix:"sk-", timezone:"UTC", days:30}, today: DayDTO (partial:true, imzasız, canlı), days: DayDTO[] (≤ 30, en yeni önce, imzalı), at }` |
| `GET /sk/transparency/day/:day` | `{ scope, day: DayDTO }` · 400 `DAY_INVALID` · 404 `DAY_NOT_FOUND` (gelecek ya da satır yok) · bugün → partial |
| `DayDTO` | `{ day:"YYYY-MM-DD", partial, rows, netUsd, mintedUsd, burnedUsd, arcade:{stakedUsd, paidUsd, refundedUsd, paidPct\|null}, positions:{marginUsd, paidUsd}, events:{stakedUsd, paidUsd}, launch:{feesUsd}, keysMinted\|null, h2oPaid, goldPaid, trace:[{kind, rows, usd, gold, h2o}], signature\|null, signatureKeyId\|null, signatureVersion\|null }` |
- Kaynak TEK: `EconomyMutation`, kapsam `idempotencyKey` öneki `sk-` (tüm M3 dallarının anahtarları ölçüldü: `sk-arcade-*`, `sk-event-*`, `sk-token-trade`, `sk-launch-fee`, `sk-manip-*`, `sk-legend-*`, `sk-vote-*`, `sk-invite-reward`, `sk-gift-*` — hepsi öneki taşıyor). **Tek istisna** `burnedUsd`: maliyetler mutasyona değil pozisyon satırına yazılır → o günün `SK_POSITION_CLOSE` mutasyonlarının `refId`'siyle bağlanan `ActiveMission` altı maliyet sütunu.
- `paidPct` = (arcade ödeme + iade) ÷ yatırılan × 100 ("havuzun %x'i ödendi"); kazanan tarafı kimse seçmediyse %100'ün altına düşer (D1). Yatırılan 0 → null.
- `keysMinted` **null = ölçülmedi**: bu yapıda `EconomyMutation.deltaKeyUnits` yok; rollup sütunu `information_schema`dan arar, S3-A ekleyince `SK_CUTOFF_REWARD` satırlarını **kendiliğinden** okur (kod değişmeden).
- Tablo `SkTreasuryDaily` (göç `20261006120000_sk_m3_akis`, yalnız ekleme, `0_baseline` aynası; `@@unique([day])`). Tutarlar Decimal(36,6); kurallar `bigint` mikro-P1X (kayıpsız). Cron **`sk.treasury.rollup`** `10 0 * * *` UTC, `olcumlu()`: dünü + son 30 günün EKSİK günlerini yazar; yazılmış güne dokunmaz; bugünü yazmaz; ilk SK kaydından önceki güne satır açmaz; sessiz gün `rows:0`. Bayraktan bağımsız (defter ekran açılmadan tutulur). İmza: terminal Ed25519 anahtarı (`GET /sk/terminal/signing-key` aynı), sürüm `sk-treasury-v1-ed25519`, kanon `seffaflik.rules.ts › gunKanonu`; anahtar yoksa üç alan null (K4 emsali).
- ⚠ **Bulunan kusur (düzeltildi):** ham SQL'de dilimsiz `timestamp` sütunu JS `Date` parametresiyle OTURUM saat dilimiyle karşılaştırılıyordu; test DB'si `Europe/Istanbul` → gün sınırı 3 saat kaydı (14 satırın 1'i sayıldı). Her ham karşılaştırma `AT TIME ZONE 'UTC'` taşır; mutasyon S2 bunu tutar. **Aynı sınıf başka yerde olabilir** (repo'da dilimsiz sütuna ham `$queryRaw` tarih karşılaştırması) — bu dalda taranmadı.
- Buyback / USDC rezerv / stok / hazineler / yönlendirme / kilitli KEYS / adresler **Faz 3**: uçta YOK, ekranda çizilmez.

### ⓘ (EN + TR, `tools/sk-icerik/dogruluk.mjs` + elle TR)
- `perps.flow` (iOS `SKAkisPaneli`in ⓘ'si; notun "terminal.feed" dediği sayfa budur — `terminal.feed` fiyat beslemesi sayfasıdır, M1-D'de zaten doğru, dokunulmadı): başlık "Perps flow"; gerçek oyuncular, **$1,000 or more** (koddan), bant, ad/hesap yok, büyük likidasyon dünya sohbetinde; Jupiter Perps akışı "Design, not in the game yet:" ile KALDI; "IN-GAME DATA … generated" satırı düştü.
- `transparency.page` + `.history`: bugünkü oyun içi defter (30 gün, 00:00 UTC, imzalı gün, tür başına iz), `zincir` → off-chain; tasarım cümleleri işaretli kaldı (eksiltme yok). Öteki 8 sayfa (buyback · reserve · stock · treasuries · referral · locked · emission · addresses): `nedir` başı tasarım işareti, "IN THIS GAME" satırı "Not in this game yet: …" (tohumlu/oyun içi rakam iddiası düştü).
- `cikar.mjs --denetle` fark 0 · bayat 0 · `duzeltilenAlan` 87 → **114** · `sk_icerik_guard` ✅ · `sk_tr_parite_guard` ✅ 191/191 · `tr` durumu değişmedi (perps/transparency `onayli` kaldı; TR metni bu oturumun, ayrı TR denetimi istenirse orkestra).
- **iOS aynası** (`python3 tools/sk-bilgi/ayna.py --yaz`) bu dalda KOŞULMADI — birleşimde.

### Kanıt
- Yeni süitler: `tests/sk/sk-akis.test.ts` **F1–F4 10/10** · `tests/sk/sk-seffaflik.test.ts` **T1–T4 11/11** (T2'de saf tutar kuralları) · `tests/sk/akis-bilgi-dogrulugu.test.ts` **B1–B4 4/4** (ⓘ sayıları koddan).
- Komşu koşu (kendi DB + Redis db 11): `tests/{sk,leverage,configuration,jobs,sockets,chat,economy,schema,memoryCore}` → **60 süit / 648 test yeşil** (M1-D `sk-terminal` T10 akış testi yeni eşikle de yeşil).
- **Mutasyon** `python3 tools/nobet/sk_akis_mutasyon.py` (koşucu `SK_MUTASYON_KOSUCU`) → karne `tools/nobet/sk-akis-mutasyon-karnesi.txt`: **24/24 kendi testini kırdı, kontrol yeşil** (A1–A12 akış · S1–S12 şeffaflık). İlk koşuda A7 derlenmedi (nesne literaline bilinmeyen alan) → sayılmadı; mutasyon derlenen biçime çevrildi, ikinci tam koşu temiz.
- `tsc` src 0 · tests 0 · scripts 0 · **pre-push ✅ 709 src + 111 scripts, 21 kapı, kırmızı yok** (21 s) · OpenAPI `failOnErrors` temiz, `/sk` 27 → **32** · `sk_saf_kural_guard` ✅ (32 dosya; ilk hâlde `crypto`/`@prisma/client` ithali kırmızıydı → saflaştırıldı) · `sk_icerik_guard` ✅ · `sk_tr_parite_guard` ✅ 191/191 · `cikar.mjs --denetle` fark 0 · kişisel ad taraması (eklenen satırlar) **0**.

### Birleşim notları (orkestraya)
- Sıra (§8): … piyasa → **akış** → büyüme. Göç damgası `20261006120000`.
- Bilinen çakışmalar, hepsi satır ekleme: `schema.prisma` (dosya sonu `// M3-S4-D`), `0_baseline` sonu, `feature-flag.service.ts` (iki bayrak `SK_KAYNAK_IZI_ENABLED` bloğunun ALTINDA — öteki dilimlerden ayrı yer), `sk.kimlikli.route.ts` (+2 import, +2 mount), `scheduler.ts` (+1 import, +1 cron), `dogruluk.mjs` (girdiler `terminal.costs`un ÜSTÜNDE), `index.json` → `node tools/sk-icerik/cikar.mjs` yeniden üretir.
- **`kayit.json` `sayim`:** S4-C (`sk-m3-piyasa`) da sayımı değiştiriyor (UYUSMUYOR −1, READER_KARARI +1) → iki dal birleşince sayım satırları çakışır: doğru değer yeniden SAYILARAK yazılır (iki dal birlikte: UYUSMUYOR 25 · DOGRULANAMADI 52 · READER_KARARI 20 · DOGRULANDI 55).
- `sk.yayin.ts` S4-A ile aynı bayt → add/add temiz. S4-A önce birleşirse bu dalın kopyası özdeş kalır.
- Dev DB (`cryptohighway_sk`) göçü birleşmeden sonra (Reader); bayrakları açmak testçiye `allowUserIds`.

### Açık / ölçülemedi
- Canlı sunucu probu (ikinci sunucu, gerçek token) **yapılmadı**: akış fiyat okumaz, uçlar test süitinde supertest'le gerçek app üzerinden koşuldu; canlı WS iletimi S4-A birleşmeden ölçülemez.
- Gerçek eşik dağılımı: bugün 5 pozisyon (hepsi eşik altı) — veri yok, "ölçülemedi".
- `burnedUsd` pozisyon dışı maliyetleri (ör. launch'ın eğri ücreti) içermez: onlar kendi türleriyle (`launch.feesUsd`) görünür.

## 2026-09-28 · M1-D BİRLEŞİM HAZIRLIĞI (dal `sk-terminal-birlesim`, worktree `../Server-tbirlesim`, taban `origin/sk` @ `13a91769` + `--no-ff origin/sk-terminal` @ `50ba9ddd`; Opus 5.5 · High; `sk`ye DOKUNULMADI — ff'i Reader "birleştir" deyince orkestra/Reader yapar)
- **Çakışmalar:** `DURUM.md` → iki bölüm de kaldı (sk-tr-bilgi önce, sk-terminal sonra) · `src/content/sk/info/index.json` → elle çözülmedi, `node tools/sk-icerik/cikar.mjs` ile yeniden üretildi. `dogruluk.mjs` otomatik birleşti.
- **Kanıt:** `cikar.mjs --denetle` **fark 0 · bayat 0** · `duzeltilenAlan` 87 · `tr` kismi 33/34 (bekleyen: terminal) · `tsc` src 0 / tests 0 · `pre-push` ✅ **21 kapı, kırmızı yok** (26 s) · jest `tests/sk` **25 suite / 355 test** yeşil (kendi DB kopyası `cryptohighway_sk_tbirlesim_test`, `-T cryptohighway_sk_test`; `migrate deploy` "No pending migrations" — terminal göçleri şablonda zaten vardı) · `node_modules` APFS klonu (`cp -c`) + `prisma generate` (paylaşılan `../Server/node_modules`'a DOKUNULMADI).
- **Açık (bu dilimde değil):** `terminal.icerik.tr.json` hâlâ `pending` → TR denetimi + `onayli` + `tr-dil-anahtari` D4 beklenen `[]` (sk-tr-bilgi notu) · `landing.price` düzeltmesi "15 s" (iOS `SKBeslemeTazeligi.bayatlikMs` hâlâ `15_000`; 5 s'ye geçiş YAPILMADI → iki taraf aynı turda) · dev DB (`cryptohighway_sk`) göçü birleşmeden sonra.
## 2026-09-28 · M3 · S4-A · Arcade genişleme — 22 havuz · D1 iade · worker · WS `sk` · results/board (dal `sk-m3-arcade`, worktree `../Server-m3-arcade`, taban `sk` @ `13a91769`; `sk`ye BİRLEŞMEDİ — orkestra)

**Yapıldı.** `M3-MIMARI-NOTU.md` §8 "S4-A" bloğu birebir. Reader'ın tıkı = "ilerle". Fable 5.1 · High.

- **Modül taşındı:** `sk-onboarding/arcade*` → **`src/features/sk-arcade/`** (`arcade-tur.rules.ts` · `arcade.service.ts` · `arcade.controller.ts` · `arcade.route.ts` · `arcade.fiyat.ts`). Eski üç dosya **takma ad** (`export *`); `/sk/onboarding/arcade/*` uçları aynı handler'lara gider, uyanış beat'i (`SKUyanisArcadeServisi`) kırılmaz; `sk-onboarding.test.ts` yeşil.
- **22 havuz config'ten (D2):** `ARCADE_POOLS` 22 satır DURUR (eksiltme yok); yayına `YAYIN_HAVUZLARI` çıkar = **16** (SIM: SPCX · KEYS · H2O 6 havuz **hiç listelenmez**; gerçek akış geldiği gün kendiliğinden görünür). Sıra piyasa → süre, BTC-1m ilk. Her havuz kendi saat hizasında; `callLeadMs` 12 s aynen. Tur kimliği **`<poolId>-<lockAt>`** (`BTC-1m-1790460000000`); eski `BTC-60s-<lockAt>` okunur, yeni yazılmaz.
- **Canlı/OFFLINE:** fiyat `arcade.fiyat.ts` → strike okuyucusu piyasa başına (`market:ticks:<MARKET>:1s`, ≤ 5 s taze). Tiki akmayan piyasa `live:false`, giriş 409 `PRICE_OFFLINE`. **Bugün sunucuda tik yazılan piyasalar BTC · ETH · SOL** (`binance.service` SYMBOL_MAP + CoinGecko cron); JUP · GOLD(PAXG) · AAPL · NVDA havuzları listede ama **OFFLINE doğar** (PAXG E-S ile, bStocks akışı yok). Hisse havuzları ek olarak yalnız ABD seansı kilit→kapanış açıkken tur açar (`us-market.rules.ts`).
- **D1 (KARAR 16, §9):** kazanan tarafta giriş yoksa **bahis kurulmamıştır** → her giriş `outcome:'refund'`, `winningSide` dolu, stake iade (`SK_ARCADE_PAYOUT`, payout = stake), **gold KALIR** (`refundedGold:false`); beraberlik aynı kural. VOID (tur koşmadı) stake + gold (`SK_ARCADE_REFUND`, `refundedGold:true`). `settle()` bayt bayt aynı (S4-B okur); D1 `arcade-tur.rules.ts › uzlas` sarmalar. Kasa/hazine/devir yok.
- **Worker:** `src/workers/sk-arcade.worker.ts` (1 s, `tikle()`; iş yapan tik `sk.arcade.tick.duration` loglar), `run-worker.ts` +1 satır. Denetleyicideki süreç içi `setTimeout` **kalktı** (tek kanonik yol); okuma yolu tembel `turleriIsle` YEDEK.
- **WS:** `src/features/sk/sk.yayin.ts` (`SK_YAYIN_KANALI = 'sk:update'`, konu `sk`, `yayinla(tur, alanlar)`); `wssOnline.ts` `'sk'` konusu allowlist + kanal aboneliği (S4-A'nın tek dokunuşu; öteki dilimler yalnız `yayinla()` çağırır). Kare: `{type:'sk:update', payload:{tur:'sk:arcade', poolId, roundId, status: OPEN|LOCKED|SETTLED|VOID, at}}` — gizli veri yok.
- **Göç (add-only, `// M3-A`):** `20261001000000_sk_m3_arcade` — `SkArcadeRound.poolId TEXT DEFAULT 'BTC-1m'` + `@@index([poolId,status,lockAt])` · `SkArcadeEntry.refundedGold BOOLEAN DEFAULT false`; `0_baseline`a ayna. **Yalnız** `cryptohighway_sk_m3_arcade_test` ve dilim kopyası `cryptohighway_sk_m3_arcade`ye uygulandı; dev DB'ye birleşmeden sonra (Reader).
- **Bayrak:** `SK_ARCADE_ENABLED` (mevcut, kapalı doğar) `/sk/arcade/*` kökünü kapatır; takma ad ayrıca `SK_ONBOARDING_ENABLED` şemsiyesi altında. Yeni mount `sk.kimlikli.route.ts`'de **tek satır**.
- **ⓘ arcade (10 sayfa):** `tools/sk-icerik/dogruluk.mjs` (EN) + `info-tr/arcade.icerik.tr.json` (TR elle, aynı anlam): `arcade.page` ve `arcade.stocks` "Design, not in the game yet" işareti **düştü** (bugün: 16 havuz, OFFLINE kuralı, board ödülsüz); `arcade.round` (her piyasa, 1/5/15 dk) · `arcade.pool` (D1 cümlesi) · `arcade.running` · `arcade.history` (entries ucu) · `arcade.streak` (gerçek sonuçlar) · `arcade.board` (UTC günü, ödül tasarım) bugüne uydu; `arcade.feed` ve `arcade.thin` **tasarım işaretli** (canlı giriş akışı ucu yok; SIM listelenmez). `cikar.mjs` yeniden üretti: bayat 0 · fark 0 · `duzeltilenAlan` 82 → 91. `tests/sk/erisilen-bilgi-dogrulugu.test.ts` listesi buna göre (arcade.page/stocks → `ZINCIR_KURULMUS`; D1 cümlesi).

### S4-A sözleşme (I4-A `SKArcadeServisi` birebir; `tests/sk/sk-arcade.test.ts` anahtar kümelerini alan alan ölçer)

| Uç | Gövde |
|---|---|
| GET `/sk/arcade/pools` | `{ pools:[HavuzKarti], entryGold:1, stakes:[10,50,100,500], defaultStake:100, callLeadMs:12000 }` · 404 bayrak · 409 ACCOUNT_REQUIRED |
| HavuzKarti | `{ id, market, name, symbol, source, roundMs, stock, live, round:{id,openAt,lockAt,closeAt}, pools:{up,down}, entries, myEntryId }` — 16 kart, BTC-1m ilk |
| GET `/sk/arcade/round?pool=` | `{ id, poolId, market, openAt, lockAt, closeAt, roundMs, callLeadMs, entryGold, stakes, defaultStake, pools:{up,down}, entries, live, myEntryId }` · pool yoksa BTC-1m · 404 POOL_NOT_FOUND (SIM dâhil) |
| POST `/sk/arcade/entry` `{roundId? \| poolId?, side:up\|down, stake}` | 201 `{ id, round, poolId, side, stake, lockAt, closeAt }` · `roundId` = görülen tur (kaydıysa 409 ROUND_LOCKED) · yalnız `poolId` = havuzun şu an çağrılan turu · 400 side/stake/ikisi de yok · 409 `ROUND_LOCKED · ALREADY_IN · NO_GOLD · NO_FUNDS · PRICE_OFFLINE` |
| GET `/sk/arcade/entry/:id` | ortak `{ status, poolId, market, side, stake, lockAt, closeAt, remainingMs, live }` + OPEN `multiple` · LOCKED `lockPrice, price, multiple, streakDays` · SETTLED/VOID `lockPrice, finalPools, multiple, outcome, winningSide, payout, profit, jackpot, closePrice, refundedGold, streakDays` · 404 ENTRY_NOT_FOUND |
| GET `/sk/arcade/entries?cursor=&limit=` | `{ entries:[{ id, roundId, poolId, market, side, stake, status, lockAt, closeAt, outcome, payout, profit, jackpot, createdAt }], nextCursor, winsInARow }` · yeni → eski, 20/sayfa (≤ 50), imleç `<createdAtMs>_<id>` |
| GET `/sk/arcade/results?pool=&limit=` | `{ poolId, results:[{ roundId, lockAt, closeAt, lockPrice, closePrice, result: up\|down\|flat\|void, pools, entries }], streak:{side,count}\|null }` · yalnız gerçek uzlaşmış/VOID turlar (girişsiz tur satır bırakmaz) · 20 (≤ 100) |
| GET `/sk/arcade/board?window=today` | `{ window:'today', windowStart, rows:[{ rank, userId, handle, profit, rounds, you }], me, players }` · UTC günü · ilk 100 · yalnız hesaplar, yazmaz; ödül YOK (S3-A) |
| Takma ad `/sk/onboarding/arcade/{round,entry,entry/:id}` | aynı gövdeler (+`poolId`); `entry` gövdesi `roundId` zorunlu (C5d sözleşmesi) |
| WS konu `sk` | `{ type:'sk:update', payload:{ tur:'sk:arcade', poolId, roundId, status, at } }` — istemci REST'ten yeniden okur |

Sonuç okuma kuralı (iOS): `outcome:'refund'` + `winningSide:null` = beraberlik · `refund` + `winningSide` dolu = **tek taraflı tur (D1)** · `status:'VOID'` = fiyat ölçülemedi (`refundedGold:true`). Gold yalnız VOID'de döner.

**Kanıt (bu oturum, dilim test DB'si `cryptohighway_sk_m3_arcade_test` · Redis db 7):** `tests/sk/sk-arcade.test.ts` **A1–A16 · 17/17** (A11 D1 tek taraflı · A12 beraberlik gold kalır · A13 22/16 havuz + kimlik · A14 OFFLINE + hisse seansı · A15 worker `tikle` + WS · A16 entries/results/board) · komşu 13 suite **230/230** (sk-onboarding 7 · m5 · arcade · erisilen/uyanis/strike-bilgi · kaynak-izi · sk-uclari · sk-bayrak-kapisi · sk-cuzdan · sk-strike · tr-dil-anahtari) · **mutasyon 22/22 kırmızı, kontrol yeşil** (`sk_arcade_mutasyon.py` 17 → +5: M15 D1 sökülür · M16 gold da iade · M17 SIM listelenir · M18 hisse seans dışı · M19 setTimeout geri; karne `tools/nobet/sk-arcade-mutasyon-karnesi.txt`) · `tsc` src 0 / tests 0 · `pre-push` ✅ 21 kapı (34 s) · `sk_saf_kural_guard` ✅ 30 dosya · `sk_icerik_guard` ✅ · `sk_tr_parite_guard` ✅ 191/191 · `cikar.mjs --denetle` bayat 0 / fark 0 · `migrate deploy` test DB + dilim kopyası "up to date" · ad taraması: eklenen satırlarda 0. Commit `a033f114`, `origin/sk-m3-arcade`.

- **Ölçülemedi / yapılmadı:** tam süit (≈ 500) koşulmadı (4 GB OOM kaydı; yalıtılmış tam koşu birleşimde) · gerçek Firebase token'ıyla canlı uç denemesi: aşağıdaki "Canlı 3013" satırı · JUP/GOLD/AAPL/NVDA tik akışı sunucuda yok → bu havuzlar canlıda OFFLINE ölçülür, giriş yolu yalnız testte (enjekte kaynak) · iOS DTO çapraz denetimi yok (`SKArcadeServisi` I4-A'da doğacak; tablo yukarıda) · `sk_saf_kural_guard` K4 listesine arcade adları EKLENMEDİ: `crowdPools`/`jackpotPools`/`simulatedResults` tanımları `arcade.rules.ts`te durur (prototip vektörleri `tests/sk/arcade.test.ts`), K4 tanımı da yakalar — servise girmemesi A10 kaynak-metin testiyle ölçülür · sk-onboarding O5 bir karma koşuda bir kez kırmızı düştü (`startedAt` zamanlama), tek başına ve son 13'lü koşuda yeşil — kaydedildi, sebebi ölçülmedi · `economy.service.ts`e yeni mutasyon türü GEREKMEDİ (D1 iadesi `SK_ARCADE_PAYOUT`, payout = stake) · Redis db 5 başkasının canlı tik anahtarlarını taşıyor (ölçüldü: 21 anahtar) → bu dilim test db 7, canlı db 8.

- **Canlı 3013 (ölçüldü, kısmi):** yalnız `app` + Redis + SK arcade worker, `PORT 3013`, `DATABASE_URL → cryptohighway_sk_m3_arcade` (dilim kopyası, göç uygulandı), `REDIS_URL → db 8`, `FIREBASE_AUTH_MOCK` YOK — "Firebase Admin initialized successfully" (`secrets` → `../Server/secrets` salt okunur bağ, değer okunmadı) · `[SkArcadeWorker] started {periyotMs:1000}`, `tick_failed` 0 · `GET /sk/time` **200** · `GET /sk/arcade/pools` · `round` · `/sk/onboarding/arcade/round` token'sız **401 INVALID_CREDENTIAL** (kimlik kapısı önde) · `/health` 503 (düzenekte Binance akışı/WS yok; ana sunucunun kapısı değil) · kapatınca `lsof :3013` boş, `:3000` yalnız ana sunucu (pid 79543), Redis db 8 temizlendi. **Gerçek token'la kimlikli uçlar ölçülemedi** (token yok; mock yasak) — I4-A simülatörde `allowUserIds` ile ölçer.

- **Birleşim notları (orkestra, 2026-09-28 akşam):** (1) S3-B (`origin/sk-m3-efsane` @ `759084a6`) `sk:legend` ve `sk:vote` bekliyor — `wssOnline.ts`e satır GEREKMEZ: `sk:update` kanalı kareyi `payload.tur` ne olursa olsun `sk` abonelerine olduğu gibi iletir; S3-B yalnız `yayinla('sk:legend', {...})` / `yayinla('sk:vote', {...})` çağırır (`SkYayinTuru` birliğinde ikisi de var). (2) iOS I4-K `ws_sozlugu` istisnası **#12 (`.sk` BEKLEYEN)**: bu dal `sk`ye girince sunucuda `sk` konusu var → istisna kırmızı yanar; **birleştiren** iOS tarafında BEKLEYEN satırını siler (sözlük: konu `sk`, kare `sk:update`, alt tür `payload.tur`).

**Sıradaki:** orkestra `sk-m3-arcade → sk` (çakışma: `schema.prisma` + `0_baseline` + `run-worker.ts` + `wssOnline.ts` + `sk.kimlikli.route.ts` + `economy.service.ts` dokunulmadı + `dogruluk.mjs`/`index.json` yeniden üretim) → dev DB'ye `migrate deploy` (Reader) → I4-A bu tabloyla `SKArcadeServisi` yazar (uyanıştaki servis taşınmaz) → S4-B `arcade.rules.ts settle`ı okur, `uzlas`a dokunmaz.
## 2026-09-28 · M3 · S3-B efsane · konsey · oy · hall (dal `sk-m3-efsane`, worktree `../Server-m3-efsane`, taban `sk` @ `13a91769`; Opus 5.5 · High; `sk`ye BİRLEŞMEDİ)
Not: `M3-MIMARI-NOTU.md` §3 (S3-B) · §4.1 sk-efsane · §5.8 · §7 · §9 D6–D8. Ortam: kendi `node_modules` (APFS klon; paylaşılan `../Server/node_modules`e prisma üretilmez) · test DB `cryptohighway_sk_m3_efsane_test` (`-T cryptohighway_sk_test`) · canlı kopya `cryptohighway_sk_m3_efsane` (pg_dump) · Redis **db 12** (notun önerdiği db 4 dolu: 27 anahtar, başkasının) · env değerleri basılmaz (`ortam.sh` yol kısmını değiştirir).
- **B1 · göç + şema + bayrak + tür (commit 1).** `20261002120000_sk_m3_efsane` yalnız ekler: 3 enum (`SkKeeperDurumu` · `SkOneriDurumu` · `SkSezonDurumu`) · **7 tablo**: `SkKeeper` (tek ACTIVE kısmi tekil `SkKeeper_one_active`; hesap silinirse satır kalır, `userId` SET NULL — "hiçbir satır silinmez") · `SkCouncilSeat` (günlük konsey fotoğrafı; **notun 6 tablosuna ek** — `sk.council.snapshot` cron'unun yazacak yeri yoktu; canlı konsey her okumada hesaplanır, bu tablo koltuk değişimlerinin tarihi) · `SkProposal` (`authoredBy` 'reader' + `kararRef` kaynak izi, `@@unique(weekStart,topic)`) · `SkProposalOption` (kapanışta ağırlık/oy veren dondurulur) · `SkVote` (`@@unique(proposalId,userId)`) · `SkSeason` · `SkChampion` (`@@unique(seasonId,lane,rank)`, SET NULL). `0_baseline`a ayna. `User` +4 geri ilişki (`// M3-B`). Bayrak `SK_LEGEND_ENABLED` kapalı doğar. `economy.service.ts` +4 tür (`SK_LEGEND_CLAIM/SHIELD` · `SK_VOTE_LOCK/RETURN`; KEYS façade'ı M3-A'nın — o gelene dek yazan yol yok).
  - **Kanıt:** kopya test DB'de `migrate deploy` → uygulandı, ikinci koşu "No pending" · `psql -f` 2. koşu hatasız, yalnız "already exists, skipping" · `migrate diff` DB → şema: M3-B nesnelerinde fark **0** · **boş DB'de `0_baseline`** → hatasız, 162 tablo (DB düşürüldü) · `prisma validate` ✓ · `tsc --noEmit` 0 · jest `kurulum-tabani` + `sk-bayrak-kapisi` **10/10**.
- **B2 · saf kurallar + prototip vektörleri (commit 2).** `community.rules.ts`ten tohum üreticileri SÖKÜLDÜ: `proposals(seed)` · `pastResults(seed)` (uydurma `botKey` ağırlığı) · `DESIGNS` tablosu + ölü tohum sabitleri; `legend.rules.ts` kullanılmayan `createRng` ithali. `sk_saf_kural_guard` K4 +5 ad (`proposals` · `pastResults` · `hallOfChampions` · `seatChanges` · `rivalHandle`). YENİ `sk-efsane/efsane.rules.ts` (saf): `liveStreak` (CH serisi eylemde güncellenir → son eylem < dün ise 0; CH `kirilmaGercegi` ölçüsü) · `seatHandovers` · `councilSeats` (eksik koltuk BOŞ) · `tallyVotes` (en ağır iki seçenek eşitse kazanan yok) · `seasonWindow` (`DEMO.seasons.lengthDays` = **60 gün**) · `chainIntact` · `claimCheck` (KEYS kaynağı yoksa önce `NO_KEYS`).
  - **Not (nota sapma, gerekçeli):** mimari not §5.8 sezonu "aylık" yazıyor; taşınan ayar `sk.config` `seasons.lengthDays: 60` ve ⓘ `hall.season` "two or three months" diyor → KARAR 10 (ayar oynatılmaz) gereği **60 gün**; `sk.season.roll` günlük koşar, vadesi gelen sezonu kapatır.
  - **Kanıt:** YENİ `tests/sk/m4-efsane.test.ts` **13/13** — prototip m4'ün efsane 3 + konsey 3 + oy 2 = **8 vektörü** beklenen değerler aynen, girdi tohum yerine elle yazılmış fikstür (25 PAL sahibi, 3 bekçilik zincir) + 5 servis adımı · `sk_saf_kural_guard` ✅ 29 dosya; `pastResults` elle geri eklenince 🔴 K4 (geri alındı) · `tsc` src 0 · tests 0.
- **B3 · servis + uçlar + cron'lar (commit 3).** YENİ `src/features/sk-efsane/`: `efsane.kaynaklar.ts` (üç dış kaynak arayüzü — KEYS **M3-A**, PAL/forge KEYS **M2**, sezon kulvarı **M3-A**; üretimde üçü `null`, birleşimde tek satır dolar) · `efsane.service.ts` · `efsane.controller.ts` · `efsane.route.ts` (`sk.kimlikli.route.ts`e **tek** mount satırı + ithal). `jobs/sk-efsane.job.ts` + `scheduler.ts` +3 cron (`olcumlu`; modül kapalıyken hiçbir şey yazmaz, düşerse "failed" loglar). `scripts/sk-oy-onerisi.ts` (Reader'ın öneri listesi; kuru koşu varsayılan, `--yaz` ile yazar; `kararRef` boşsa bütün dosya reddedilir).

  **Sözleşme (iOS I4-C `SKEfsaneServisi` birebir okur; anahtar kümeleri G10'da ölçülür):**
  | uç | cevap |
  |---|---|
  | GET `/sk/legend` | `{keeper: null \| {no, handle, since, until, daysHeld, how, palSerial, you, protected, protectedUntil}, price:{keyUnits:21000000, keys:0.21}, shield:{maxKeyUnits:100000000, source:'craft-reward', rule}, nextCutoffAt, record:[{no, handle, since, until, daysHeld, how, palSerial, you}] (yeni→eski), claim:{requirements:{pal, keys, shieldDown, wallet}, block, canClaim, haveKeyUnits\|null, needKeyUnits, reason}, sources:{keys, keyboards}}` |
  | POST `/sk/legend/claim` `{keyboardId?}` | 201 `{no, since, paidKeyUnits, palSerial, fromNo}` · 409 `NO_KEYS` (KEYS oyunda yokken HERKESE) · `WALLET_REQUIRED` · `KEEPER_PROTECTED` · `NOT_PAL_OWNER` · `ALREADY_KEEPER` · `ACCOUNT_REQUIRED` |
  | POST `/sk/legend/shield` | 409 `SHIELD_FROM_CRAFT_ONLY {nextCutoffAt}` — kalkan satın alınamaz (kural ucu); kesim `kalkanUygula(tx,{userId,cutoffAt,craftRewardKeyUnits})` çağırır → ödülden düşülecek keyUnits |
  | GET `/sk/council` | `{available, condition, seats[21]: {seat, empty:true} \| {seat, empty:false, handle, streak, you}, filled, waitlist[≤6]:{handle, streak, you}, changes[]:{day, seat, lost, to, toStreak}}` |
  | GET `/sk/council/me` | `{available, condition, eligible:false, reason}` \| `{available, condition, eligible:true, rank, seated, streak, gap}` |
  | GET `/sk/vote` | `{week:{opensAt, endsAt}, empty, message ('No proposal this week.'\|null), advisory, proposals[]:{id, topic, title, body, appliedBy, kararRef, endsAt, options[]:{id, key, label, detail, by, weightKeyUnits, voters}, myVote\|null}, myWeight:{forgeKeyUnits, keysAvailable, keyboardsAvailable}}` |
  | POST `/sk/vote` `{optionId, lockKeyUnits?}` | 201 `{id, proposalId, optionId, weightKeyUnits, lockedKeyUnits, lockedUntil}` · 400 · 404 `OPTION_NOT_FOUND` · 409 `VOTE_CLOSED` · `ALREADY_VOTED` · `NO_KEYS` · `NO_WEIGHT` |
  | GET `/sk/vote/results` | `{advisory, results[≤20]:{id, topic, title, weekStart, endsAt, kararRef, appliedBy, voters, totalWeightKeyUnits, tie, winner:{id, label, share}\|null, options[]:{id, label, weightKeyUnits, voters}}}` |
  | GET `/sk/hall` | `{live:{no, from, to, daysLeft}\|null, message, lanes:['tradeAvg','account'], seasons[] (kapalı, yeni→eski):{no, from, to, note, champions[]:{lane, rank, handle, score, you}}}` |

  - **Kurallar:** devir tek transaction + danışma kilidi, koşullar kilit içinde yeniden okunur; eski bekçi HANDED (`until` = yeninin `since`'i) + `efsaneyiDusur`; ağırlık = forge (klavye kaynağı) + kilit + **bekçinin 0,21 KEYS'i** (ⓘ `legend.weight`); ağırlığı 0 olan oy veremez (`NO_WEIGHT`, ⓘ `vote.weight` "KEYS'siz yeni oyuncunun oyu yok"); kapanışta sayım seçeneklere dondurulur, en ağır iki seçenek eşitse kazanan yok; kilit iadesi `sk-vote-return:<voteId>` bir kez; sezon ilk koşuda (cron ya da `GET /sk/hall`) UTC gün başında açılır, kaçan sezonlar sırayla kapanır, kaynak yoksa `championsNote`. Okuma uçları oy kapanışını ve sezon devrini tembel de yapar (cron kaçsa da iade kaybolmaz).
  - **WS yok (bilerek):** `'sk'` konusu ve `yayinla` yardımcısı **S4-A**'nın (`wssOnline.ts` yalnız S4-A); `sk:legend`/`sk:vote` S4-A birleşince tek satırla eklenir.
  - **Kanıt:** YENİ `tests/sk/sk-efsane.test.ts` **G1–G10 · 10/10** (ilk koşuda yeşil; güç ölçümü B4 mutasyonunda) · komşular `tests/sk` + `tests/jobs` + `tests/configuration` + `tests/memoryCore` + `kurulum-tabani` = 36 süit / 391 test: ilk toplu koşuda **2 kırmızı** — `jobs-are-scheduled` (scheduler işi referansla geçiyordu, çağrı istiyor → `() => processSk…()`; düzeldi) ve `sk-arcade` (bu dala dokunmayan süit; tek başına 3 koşu yeşil — toplu koşuda bir kez düştü, çıktısı yakalanmadı, sebep **ölçülemedi**) · `tests/ops` 9 süit / 76 yeşil (`betik-yazma-kapisi` dâhil) · `tsc` src 0 · tests 0 · scripts 0 · eslint yeni dosyalar 0 · `tools/plan/kapilar.sh` ✅ 21 kapı · OpenAPI `failOnErrors` temiz, `/sk` **16 → 24** yol · betik kuru koşu: `kararRef` boş satır bütün dosyayı reddetti.
- **B4 · mutasyon + ⓘ bugüne (commit 4).** YENİ `tools/nobet/sk_efsane_mutasyon.py` (varsayılan `test:izole`; `SK_TEST_DB`/`SK_TEST_REDIS_DB` verilirse o DB — bu koşu kendi test DB'sinde, Redis db 12) → karne `sk-efsane-mutasyon-karnesi.txt`. ⓘ **21 sayfa** (legend 7 · council 3 · vote 6 · hall 5): `dogruluk.mjs` BAŞINA 20 girdi / 25 alan (`legend.vault` doğru kaldı, dokunulmadı) — "IN THIS GAME" satırı artık sunucuyu anlatır (boş taht, gerçek devir, kalkan yalnız Ranked ödülünden, 21 boş koltuk + koşul, 00:05 UTC fotoğraf, Reader listesi + tavsiye, 60 günlük sezon, şampiyonsuz kapanışın nedeni); kurulmamış parçalar "Design, not in the game yet:" (KEYS, PAL, zincir, sezon ödülü, diskalifiye) · 4 `nasil` satırı (council.seats "hep dolu" → boş kalabilir · vote.page/vote.results piyasa takımı kodla · hall.page zincir · hall.season ödül) · TR eşleri elle (`info-tr/{legend,council,vote,hall}`, durum `onayli` korundu — metni bu oturum yazdı, sığma 1,30 altı). `duzeltilenAlan` 82 → 107. Servis koşul metni "Craft reward" → **"Ranked reward"** (canlı dil nöbeti İ2 ⓘ'de yakaladı; aynı rol servis metninde de düzeltildi).
  - **Kanıt:** mutasyon **17/17 kırmızı, her biri kendi testini** (E1 KEYS yokken devir açık → G2 · E2 ödülsüz kalkan · E3 aynı kesim iki kez · E4 tavan kalkar · E5 kalkanlıdan alınır → G4 · E6 eski bekçi efsaneyi kaybetmez → G3 · E7 boş konsey kurulu görünür → G5 · E8 bayat seri → G6 · E9 ağırlıksız oy · E10 kilit düşülmez · E13 kararRef sökülür → G7 · E11 iade işaretlenmez · E12 beraberlikte ilk kazanır → G8 · E14 nedensiz kapanış · E15 30 gün → G9 · E16 bayrak sökülür · E17 cron kapısı sökülür → G1), kontrol yeşil · YENİ `tests/sk/efsane-bilgi-dogrulugu.test.ts` B1–B4 (21 sayfa prototip iddiası EN+TR · sayılar koddan: 60 gün, `'5 0 * * *'` ↔ 00:05 UTC, 21 koltuk, 0,21 KEYS, 1 KEYS, `'0 0 * * 1'` ↔ Pazartesi 00:00 · işaret sayfa sayfa eşit · koşul metinleri canlı dil) · `tests/sk` **22 süit / 278 test yeşil** (sk-arcade dâhil, bu kez yeşil) · `cikar.mjs --denetle` bayat 0 · fark 0 · `sk_icerik_guard` ✅ · `sk_tr_parite_guard` ✅ 191/191.
  - **Dev kopyası (gerçek veri, `cryptohighway_sk_m3_efsane`, 16 hesap):** `migrate deploy` uygulandı · şemsiye açık, `SK_LEGEND_ENABLED` satırı yok → `efsaneAcikMi` false, `sk.season.roll` **null**, `SkSeason` 0 satır (kapalı modül sezon başlatmadı) · bağlı bir gerçek hesapla servis: bekçi null, kayıt 0, bedel 21.000.000 key, `block NO_KEYS` + "KEYS are not in the game yet…", konsey 21 boş + koşul, oy haftası 09-28→10-05 boş "No proposal this week." (`hallOku` bilerek çağrılmadı: okuma Sezon 1'i açardı).
  - **Ölçülemedi — canlı HTTP:** `firebase.ts` `secrets/firebase-admin-key.json`u koşulsuz ister; worktree'de yok, `secrets`e bağ kurulmaz, `FIREBASE_AUTH_MOCK` yasak → `app` bu worktree'den ayağa kalkamaz. Uçların HTTP davranışı jest'te (supertest, test ortamının kendi mock'u) ölçüldü; canlı HTTP denemesi `sk`ye birleşince ana `Server/`de. 30xx'te dinleyen: yalnız ana `*:3000` (bu oturum port açmadı).
- **B5 · kapanış.** Dal `origin/sk-m3-efsane`e itildi (`2ada6141`; pre-push ✅ 21 kapı, 23 s). Ağaç temiz. `sk`ye BİRLEŞMEDİ (Reader).
  - **Birleşimde (3-yol, blok ekle):** `schema.prisma` sonundaki `// M3-B` bloğu + `User` 4 geri ilişki (`seferler` altı) · `economy.service.ts` 4 tür · `feature-flag.service.ts` `SK_LEGEND_ENABLED` · `sk.kimlikli.route.ts` 1 ithal + 1 mount · `scheduler.ts` 1 ithal + 3 cron (cron sayaç tabanı birleşimde) · `dogruluk.mjs` başındaki M3-B bloğu · `info/index.json` `duzeltilenAlan` → `node tools/sk-icerik/cikar.mjs` yeniden üretir · `sk_saf_kural_guard` K4 +5 ad · göç `20261002120000_sk_m3_efsane` (sıra: A → **B** → …).
  - **Kaynak açılışları (tek satır, `efsane.kaynaklar.ts` › `URETIM_KAYNAKLARI`):** `keys` ← M3-A façade (`deltaKeyUnits` + `SkWallet.keyUnits`; `dus` yetmezse 409 `NO_KEYS`) · `klavye` ← M2 `SkKeyboard` (tier 'pal', deneme/efsane değil; `forgeKeyUnits` Master hariç, yakılan PAL dâhil) · `sampiyon` ← M3-A `SkLaneEntry` (tradeAvg · account, rank). Kesim (M3-A) ödül göndermeden önce `kalkanUygula(tx, {userId, cutoffAt, craftRewardKeyUnits})` çağırır ve dönen keyUnits'i ödülden düşüp `SK_LEGEND_SHIELD` yazar.
  - **Bu dalda YOK (bilerek):** WS `sk:legend`/`sk:vote` (konu S4-A'nın) · iOS ⓘ aynası (`IOS/tools/sk-bilgi/ayna.py --yaz` birleşimde) · canlı HTTP (yukarıda, ölçülemedi) · dev DB göçü (Reader) · oy öneri İÇERİĞİ (Reader; `scripts/sk-oy-onerisi.ts --dosya … --yaz`).
## 2026-09-28 · M3-S4-B events parimutuel (dal `sk-m3-events`, worktree `../Server-m3-events`, taban `origin/sk` @ `13a91769`; `sk`ye BİRLEŞMEDİ)

Kaynak: `M3-MIMARI-NOTU.md` §3 (S4-B) · §4.1 sk-etkinlik · §5.3 · §7 · §8 · §9 D3; çip "S4-B · Local" (Reader tıkı = "ilerle"). Ortam: kendi `node_modules` (APFS klon; paylaşılan `../Server/node_modules`e prisma üretilmez) · test DB `cryptohighway_sk_m3_events_test` (`createdb -T cryptohighway_sk_test`; göç `psql -f` ile, `test:prepare*` yok) · canlı kopya `cryptohighway_sk_m3_events` (göç uygulandı, satır 0) · Redis db 6 (boş ölçüldü) · env dosyası kopyalanmadı (izin kuralı), `dotenv -e ../Server/.env.test` önde ortamla.

| # | Alt adım | Durum |
|---|---|---|
| B1 | Şema `// M3-S4-B` bloğu (`SkEventMarket`, `SkEventPosition`, enum `SkEventDurumu`) + göç `20261004120000_sk_m3_events` + `0_baseline` aynası; `User` modeline tek ilişki satırı | ✅ göç test DB'de 2× (ikincisi "already exists, skipping") · `migrate status` up to date · `migrate diff` DB→şema S4-B nesnesi 0 · `prisma validate` ✓ |
| B2 | `sk-etkinlik` saf kural (`etkinlik.rules.ts`) + servis + uçlar + bayrak `SK_EVENTS_ENABLED` | ✅ kod · `tsc` 0 · `sk_saf_kural_guard` temiz (30 dosya); testler B4'te |
| B3 | worker `sk-etkinlik.worker.ts` (10 s) + günlük piyasa cron + `run-worker.ts`/`scheduler.ts` +1 | ✅ cron `sk.events.list` `1 * * * *` `olcumlu()` (bayrak kimseye açık değilse satır yazmaz) · worker `setInterval` 10 s, üst üste binmez · `tsc` 0 · jest `tests/jobs` + `sk-bayrak-kapisi` 8 suite/58 test yeşil |
| B4 | `tests/sk/sk-etkinlik.test.ts` E1–E8 + mutasyon ≥ 8/8 + K4 (`demoMarkets`/`demoYesCents`/`lineYesCents` servise girmez) | ✅ E1–E9 **9/9** · `tools/nobet/sk_etkinlik_mutasyon.py` **15/15 kırmızı, her biri kendi testini kırdı, kontrol yeşil** (karne `sk-etkinlik-mutasyon-karnesi.txt`; koşucu `SK_MUTASYON_KOSUCU` ile izole DB) · `sk_saf_kural_guard` K4b (14 servis dosyası; vakum: servise `lineYesCents` ekleyince kırmızı, çıkış 1) |
| B5 | ⓘ `events.page` bugüne (EN+TR), `events.contract` "Design, not in the game yet" kalır | ✅ `dogruluk.mjs` `events.page` (nedir · nasil · prototip · dengeler; dizi boyları korundu) · TR elle aynı anlam · `cikar.mjs --denetle` fark 0, bayat 0, `duzeltilenAlan` 82 → 86 · `sk_icerik_guard` ✅ · `sk_tr_parite_guard` ✅ 191/191 · E9 + ⓘ süitleri 7 suite/186 test yeşil |
| B6 | tsc · pre-push · ad taraması · push · orkestraya rapor | ✅ `tsc` 0 · pre-push ✅ (21 kapı, kırmızı yok; 67 s > 40 s bütçe uyarısı, kapının kendi sorunu) · OpenAPI `failOnErrors` temiz, `/sk/events` 5 yol · komşu jest `tests/sk` + `tests/jobs` + `tests/memoryCore` **31 suite / 348 test yeşil** · ad taraması: eklenen satırlarda 0 (tabanda `DURUM.md` ve `schema.prisma`da 1'er eski isabet var, dokunulmadı) · `origin/sk-m3-events` itildi |

**Canlı deneme (kopya DB, Redis yalnız okundu, `app` açılmadı):** ölçülemedi. İki sebep: (a) bugünün penceresi 12:00 UTC'de kapandı, `piyasalariKur` üç sembolde de `locked` döndü, satır yazılmadı (kural doğru); (b) ana sunucunun Binance akışı **yazmıyor**: `market:ticks:{BTC,ETH,SOL}:1s` son tik 13:14 UTC, ölçüm anında ~90 dk bayat. Okuyucu bunu doğru biçimde `null` saydı (Binance REST aynı anda BTC 82.902,25 veriyordu). İlk gerçek piyasa: birleşim + bayrak + akış ayaktayken 00:01 UTC.
**Sıradaki:** orkestra `sk-m3-events → sk` birleşimi (göç damgası `20261004…`, sıra A → B → arcade → events; `run-worker.ts`/`scheduler.ts` +1'er satır) → dev DB göçü (Reader) → bayrak testçiye (`allowUserIds`) → I4-A `SKEventServisi` bu tabloyu okur.

**Sözleşme (I4-A `SKEventServisi` bunu okur; bayrak `SK_EVENTS_ENABLED` kapalı → 404; para alanları sanal $, 100 P1X = 1 $):**

| Uç | Gövde / sorgu | 200/201 anahtarları | Hata kodları |
|---|---|---|---|
| `GET /sk/events` | — | `markets[]`, `stakes` (`[10,50,100,250]`), `defaultStake` (50) | 409 ACCOUNT_REQUIRED |
| piyasa gövdesi | — | `id` (`crypto-line-<SYM>-<resolvesAt ms>`), `kind` (`crypto-line`), `symbol`, `pair`, `line`, `listPrice`, `listPriceAt`, `openAt`, `lockAt`, `resolvesAt`, `status` (OPEN·LOCKED·RESOLVED·VOID), `pools{yes,no}`, `entries`, `odds{yes,no}` (kazanırsa 1 $ → ×; taraf boşsa null), `live`, `price` (taze tik yoksa null), `resolvePrice`, `outcome` (yes·no·flat·null), `createdBy` (`system`), `sourceCodes` (`FKWJ4FXX`, `EK4RZ0KA`) | — |
| `GET /sk/events/:id` | — | piyasa gövdesi + `myPositions[]` | 404 MARKET_NOT_FOUND |
| `POST /sk/events/:id/position` | `{side: yes\|no, stake: 10\|50\|100\|250}` | pozisyon gövdesi + `added`, `lockAt`, `resolvesAt`, `pools`, `odds` | 400 · 404 MARKET_NOT_FOUND · 409 ROUND_LOCKED · MARKET_RESOLVED · NO_FUNDS · PRICE_OFFLINE · ACCOUNT_REQUIRED |
| pozisyon gövdesi | — | `id`, `marketId`, `side`, `stake` (bu taraftaki toplam), `buys`, `multiple` (kilitte), `outcome` (win·loss·refund·null), `payout`, `profit`, `settledAt` | — |
| `GET /sk/events/positions` | `?limit≤50&before=<ISO>` | `positions[]` (pozisyon + `market{symbol,line,lockAt,resolvesAt,status,resolvePrice,outcome}`), `nextBefore` | 400 before |
| `GET /sk/events/results` | `?limit≤50` | `results[]`: `id`, `symbol`, `pair`, `line`, `resolvesAt`, `status`, `resolvePrice`, `resolvePriceAt`, `outcome`, `pools`, `sourceCodes` | — |

**Kurallar (kod):** piyasa UTC 00:00 listelenir (cron `1 * * * *` eksiği kurar), 12:00 kilit, ertesi 00:00 çözüm (arcade biçimi, pencere 12 s) · çizgi = prototip `cryptoMarket` (canlı fiyatın bir `step` üstü; BTC 250 · ETH 10 · SOL 1) · canlı tik yoksa piyasa KURULMAZ, alım PRICE_OFFLINE, çözümde VOID + iade · bölüşüm arcade `settle()` (YES=up, çizgi=kilit fiyatı) + D1 (kazanan taraf boşsa ya da tam çizgide herkes iade) + tam P1X bölüşümü (kalan en büyük kesire; Σ ödeme = havuz) · aynı tarafa ek alım aynı satıra eklenir · seri `recordActivity('EXECUTE')` alımda (en iyi çaba) · JUP listelenmez (prototip çizgi tablosunda adım yok + canlı akış yok) · spor/ekonomi listelenmez.
**Açık (dar, gerekçeli):** (1) `sk-ilerleme/events.rules.ts` üreticileri (`demoMarkets` · `demoYesCents` · `lineYesCents` · `normCdf`) **silinmedi**: m5 vektörleri onları ölçüyor (eksiltme yasak); `sk_saf_kural_guard` K4b onları servis/uç/worker dosyalarında yasaklar (M3 notu §8'deki "üreticiler silinir" yerine çipin "servise girmez (K4'e ekle)" hükmü uygulandı). (2) Çizgi kuralının kendi kaynak izi satırı yok: `kayit.json` paylaşılan defter (152 satır kilitli, K1) — piyasa satırı mevcut iki kodu taşır (`FKWJ4FXX` akış · `EK4RZ0KA` parimutuel); çizgi adımı için yeni satır defterin sahibine (kaynak izi oturumu) önerilir. (3) `User` modeline tek ilişki satırı (`skEventPositions`, `// M3-S4-B`) — blok dışı tek satır, birleşimde 3-yol.
## 2026-09-28 · M3-C · S4-C · manipülasyon + launchpad GERÇEK OYUNCU PİYASASI (dal `sk-m3-piyasa`, worktree `../Server-m3-piyasa`, taban `sk` @ `13a91769`; `sk`ye BİRLEŞMEDİ — Reader "birleştir")
Kaynak: `M3-MIMARI-NOTU.md` §3 (S4-C) · §4.1 sk-piyasa · §5.4–5.5 · §9 D4–D5 (KARAR 16). Plan §0.3 "kurgusal piyasa yapıcı YOK" (2026-09-21) + h.42 + M1-D K3 (Fun = Standard 1,0×). Model Fable 5.1 · High.
- **Ne oldu (4 commit):** `c96b24c0` şema (8 tablo + 4 enum, add-only, idempotent göç `20261005120000_sk_m3_piyasa`, 0_baseline aynası) · `5cfcddec` kurallar (sentetik piyasa yapıcı çıktı; gerçek defter `manip-defter.rules.ts`; K4 adları) · `7a26a815` servis/uçlar/testler · (bu commit) emir maliyet tabanı, ⓘ 18 sayfa, kaynak izi, mutasyon betiği, DURUM.
- **Karar uygulaması:** enstrüman = gerçek lansman (`SkTokenLaunch` ACTIVE/GRADUATED/RUGGED; EXPIRED listelenmez) · defter = yalnız gerçek OPEN limit emirleri, kimse yoksa `bids:[] asks:[] empty:true` · eşleşme fiyat-zaman, MAKER fiyatından, self-trade yok, ücret yok · pozisyon **long 1,0×** (klavye M2'de), teminat eğriden gerçek alım, kapanış eğriye satış → hiçbir sanal $ basılmaz; likidasyon (teminatın %90'ı) her eğri işleminden sonra AYNI transaction'da, zincirli · **short → 409 `SHORT_NOT_AVAILABLE`** (ödünç token veren yok; kapsam sınırı ⓘ manip.position'da yazılı) · rug = gerçek olay etiketi (`RUG_DROP 0.8`, kurucunun eğriye satışı), `PANIC_SHARE` yok · `ACTIVE_MS` 6 sa işlemsiz → EXPIRED (alım 409, eğriye satış açık: para dondurulmaz) · kurucu ücreti günde bir (`sk-launch-fee:<launchId>:<gün>`) · balina = son 30 dk'nın en büyük 5 gerçek etkisi (eşik yok) · etki/şerit ANONİM · board = günün `SkManipRealized` toplamı (kesim kulvarını S3-A takar; burada yalnız hesaplanır).
- **Replay:** her eğri işlemi `SkTokenTrade(launchId, seq)`; `egriyiOynat` DB sırasından eğriyi yeniden kurar ve satırla karşılaştırır (uyuşmazlık `sk.piyasa.replay_mismatch` uyarısı). Redis `sk:token:<id>` akışı (MAXLEN ~10000) sıcak kopya; yoksa/kısaysa GET onarır. **Kanıt L5:** akış silindi → aynı eğri, aynı mumlar, akış 3/3 geri geldi.
- **Para (P1X, façade `MAIN`/`GAMEPLAY`):** `SK_LAUNCH_FEE` (20 gold iz, `sk-launch:<id>`) · `SK_TOKEN_TRADE` (alım −, satış + AŞAĞI yuvarlı; `sk-token-trade:<tradeId>`) · `SK_CREATOR_FEES` · `SK_MANIP_OPEN` (BUY rezervi `ceil(price×size)`, pozisyon teminatı) · `SK_MANIP_CLOSE` (dolum geliri, rezerv iadesi, pozisyon kapanışı). Ücret %1 (anti-sniper dakikasında `feeBpsAt`), yarısı kurucuya birikir, yarısı oyundan çıkar (S4-D `SkTokenTrade.feeP1x`ten sayar).
- **Bayraklar (kapalı doğar, `allowUserIds`):** `SK_LAUNCH_ENABLED` (`/sk/launch*`) · `SK_MANIP_ENABLED` (`/sk/manip*`); `sk.kimlikli.route.ts`te tek mount satırı (`skPiyasaRouter`). Kapalı = 404.
- **WS:** servis Redis kanalı `sk:piyasa`ya (`piyasa.channel.ts`) `{tur:'sk:token', launchId, seq}` / `{tur:'sk:manip', instrument}` yayınlar; `wssOnline.ts` `'sk'` konusunu **S4-A açar** (çakışma haritası) — o birleşene dek mesaj abonesizdir, istemci REST'ten okur.
- **Kanıt:** `tests/sk/sk-piyasa.test.ts` **L1–L10 + M1–M8 18/18** · `tests/sk/m6.test.ts` **18/18** (prototip m6: bonding curve 5/5 + likidasyon 1/1 1:1; launchpad 4 vektör uyarlandı; sentetik piyasa 6 + tohum/sunum 4 vektörü KARAR'la düştü, cetvel dosya başında; yerine gerçek defter D1–D5) · `tests/sk/piyasa-bilgi-dogrulugu.test.ts` **67/67** · komşu SK süitleri (arcade · onboarding · uçlar · bayrak · m5 · perps · kaynak-izi · erişilen-bilgi · tr-dil) yeşil · **mutasyon `sk_piyasa_mutasyon.py` 12/12 + kontrol** (karne `tools/nobet/sk-piyasa-mutasyon-karnesi.txt`) · `tsc` 0 · `sk_saf_kural_guard` ✅ (30 dosya; K4 + K4b yeni adlar) · `sk_icerik_guard` ✅ · `sk_tr_parite_guard` ✅ 191/191 · pre-push (tip) ✅ · ad taraması 0.
- **⓵ ⓘ (18 sayfa bugüne, `dogruluk.mjs` + TR elle):** manip.* 8 (copies → "Instruments": sKEYS ailesi "oyunda yok"; market/book/position/whale gerçek; records + board ödülü "Design, not in the game yet"), launch.* 10 (kalabalık/sniper botu/panik çıktı; EXPIRED, günde bir ücret, 24 karakter ad). iOS aynası `python3 tools/sk-bilgi/ayna.py --yaz` → I4-B/kabul.
- **Kaynak izi:** `EKT800A0` UYUSMUYOR → **READER_KARARI** (olgu/kanıt/kullanım/balon bugüne) · `EP9TJWWG` launchpad satırları (#242 #243 #322 #472) kapandı, kayıt arena (M4) · strike/terminal sayıları · perps akışı (S4-D) için UYUSMUYOR kaldı. Başlık `sayim` 19/25; `../icerik/kaynak-izi/kayit.json` aynı (cmp AYNI). `tests/sk/kaynak-izi.test.ts` K1 sayımı dosyadan okur.
- **Ölçülemedi — canlı 3015:** `app` bu worktree'de AÇILAMADI: `src/core/middlewares/auth.ts` → `core/config/firebase.ts` `secrets/firebase-admin-key.json` ister (git dışı, worktree'de yok; `secrets`e bağ kurulmaz) ve `FIREBASE_AUTH_MOCK` yasak → import hatası, süreç çıkıyor (`Cannot find module '../../../secrets/firebase-admin-key.json'`; scratchpad `canli-probe.ts` ile ölçüldü). Ana `*:3000` dokunulmadı (`lsof` yalnız ana sunucu). Canlı deneme birleşme sonrası `../Server`de (secrets var) ya da Reader'ın açacağı düzenekle. Ayrıca ölçülemedi: 7 dilim `schema.prisma` birleşim provası (orkestra) · cihaz perf (iOS I4-B).
- **Ortam:** DB kopyaları `cryptohighway_sk_m3_piyasa` (pg_dump) + `_m3_piyasa_test` (`-T cryptohighway_sk_test`), göç yalnız bunlara uygulandı; jest koşusu `../Server/.env.test` + `DATABASE_URL`→`_m3_piyasa_test`, `REDIS_URL`→db 7 (kökte `.env.test` yok; mutasyon betiği aynı yolu izler, değer basmaz).
- **Reader'da:** `sk-m3-piyasa` → `sk` birleştirme (şema sırası A → B → arcade → events → **piyasa** → akış → büyüme; `prisma generate`) · dev DB göçü · bayrak yazması · Manipulation v2 mekanikleri "ilerle" kapısı (§11, ayrı not).

### S4-C sözleşme tablosu (I4-B okur; `tests/sk/sk-piyasa.test.ts` › `SOZLESME` birebir)
| Uç | Gövde / anahtar kümesi | 409/404 |
|---|---|---|
| `GET /sk/launch/feed` | `{ windowMs: 5400000, launches: [Kart] }` — **Kart** = `id ticker name glyph mine status launchedAt lastTradeAt priceUsd marketCapUsd graduation change5m holders volumeUsd antiSniper vestPct trades`; `status ∈ new·pumping·dumping·bonding·graduated·rugged·expired`; son 90 dk + kendi lansmanların; kimse yoksa `[]` | ACCOUNT_REQUIRED |
| `POST /sk/launch {name ≤24, ticker A-Z0-9 2–8, devBuy ∈ 0·250·1000·5000, antiSniper, vestPct ∈ 0·10·20·50·80}` → 201 Detay | ücret 20 gold + devBuy $ tek transaction | TICKER_INVALID (400) · TICKER_TAKEN · NO_GOLD · NO_FUNDS |
| `GET /sk/launch/:id` → **Detay** = Kart + `creatorIsYou curve{priceUsd marketCapUsd raisedUsd graduationUsd graduation graduated feeBpsNow supply} candles[{time open high low close}] tape[{seq at side kind quoteUsd tokens price mine}] rug{ruggedAt drop} graduatedAt expiredAt bag{amount devAmount costUsd valueIfSoldNowUsd pnlUsd}|null creatorFees{unpaidUsd totalUsd claimedToday}|null replay{dbTrades streamLength}` | tape son 60, ad yok; `kind ∈ dev·trade·rug·position-open·position-close·liquidation` | LAUNCH_NOT_FOUND (404) |
| `POST /sk/launch/:id/trade {side buy|sell, amount ($ ya da token), dev?}` → 201 `{tradeId seq side kind tokens quoteUsd feeUsd priceBefore priceAfter rug status}` | `status ∈ ACTIVE·GRADUATED·RUGGED·EXPIRED` | NO_FUNDS · NO_TOKENS · LAUNCH_EXPIRED |
| `POST /sk/launch/:id/claim-fees` → `{claimId amountUsd day claimedAt}` | günde bir | NOT_CREATOR (403) · NOTHING_TO_CLAIM · ALREADY_CLAIMED_TODAY |
| `GET /sk/manip/instruments` → `{ instruments: [Enstrüman] }` — `id ticker name glyph status priceUsd marketCapUsd change1h volumeUsd openOrders bestBid bestAsk emptyBook myOpenOrders myPosition` | EXPIRED yok; kimse yoksa `[]` | — |
| `GET /sk/manip/:inst/book` → `{instrument ticker bids[{price size orders}] asks[…] curvePriceUsd bestBid bestAsk spread empty openOrders}` | 8 kademe, boşsa `[]` | INSTRUMENT_NOT_FOUND (404) |
| `POST /sk/manip/:inst/order {side BUY|SELL, price, size}` → 201 `{ order: Emir, fills:[{fillId price qty quoteUsd makerOrderId}] }` — **Emir** = `id instrument side price size filled remaining status reservedUsd createdAt`, `status ∈ OPEN·FILLED·CANCELLED` | BUY rezerv ceil(price×size) | NO_FUNDS · NO_TOKENS · LAUNCH_EXPIRED |
| `DELETE /sk/manip/order/:id` → Emir (CANCELLED) | rezerv/token geri | ORDER_NOT_FOUND (404) · ORDER_NOT_OPEN |
| `POST /sk/manip/:inst/position {side long|short, margin ∈ 100·500·1000·5000}` → 201 **Pozisyon** = `id instrument side marginUsd leverage qty entry liq gold status openedAt closedAt closePrice pnlUsd markPrice unrealizedUsd`, `status ∈ OPEN·CLOSED·LIQUIDATED` | leverage 1, gold 1 | SHORT_NOT_AVAILABLE · POSITION_OPEN · NO_GOLD · NO_FUNDS |
| `POST /sk/manip/position/:id/close` → Pozisyon | | POSITION_NOT_FOUND (404) · POSITION_NOT_OPEN |
| `GET /sk/manip/positions` → `{ positions: [Pozisyon] }` | kendi, en yeni başta | — |
| `GET /sk/manip/:inst/tape?limit` → `{instrument rows[{at side kind price tokens quoteUsd venue mine}]}` | `venue ∈ curve·book`, ad yok | — |
| `GET /sk/manip/:inst/whales` → `{instrument windowMs: 1800000 whales[{at kind sizeUsd priceBefore priceAfter movePct}]}` | ≤ 5, anonim, yoksa `[]` | — |
| `GET /sk/manip/board` → `{day rows[{rank username pnlUsd trades}] me|null}` | UTC gün, gerçekleşen | — |
| `GET /sk/manip/:inst/me` → `{instrument bag|null openOrders[Emir] position|null markPrice}` | | — |
WS (S4-A bağlayınca): `sk:token {launchId, seq}` · `sk:manip {instrument}` → istemci ilgili GET'i yeniden okur (≤ 4 Hz, `M3-MIMARI-NOTU.md` §6).
## 2026-09-28 · M3-E davet + hediye (dal `sk-m3-buyume`, worktree `../Server-m3-buyume`, taban `origin/sk` @ `13a91769`; `sk`ye BİRLEŞMEDİ)
M3-MIMARI-NOTU §3 (S4-E) · §4.1 sk-buyume · §5.9 · §9 D10 · §10 #3. Opus 5.5 · Medium. DB: kopya `cryptohighway_sk_m3_buyume` (dev'den pg_dump), test `cryptohighway_sk_m3_buyume_test` (`-T cryptohighway_sk_test`); jest `scripts/test-izole.sh`. `node_modules` kardeşten APFS klonu (`cp -Rc`) — Prisma istemcisi paylaşılan `../Server/node_modules`e ÜRETİLMEDİ.
- **E1 · şema + göç + tür + bayrak** ✅ — göç `20261007120000_sk_m3_buyume` (yalnız ekleme: 2 enum + `SkInviteCode` · `SkInvite` · `SkGift`), `0_baseline`a ayna; yalnız dilim test DB'sine `migrate deploy` (dev DB'ye yazılmadı). `migrate diff` (DB → şema) yeni tablolarda fark 0 (tabandaki `ActiveMissionCloseReason` farkı önceden var, bu işten değil). Tür `SK_INVITE_REWARD · SK_GIFT_SEND · SK_GIFT_CLAIM · SK_GIFT_RETURN`; bayrak `SK_INVITES_ENABLED` · `SK_GIFTS_ENABLED` kapalı doğar. **Sapma (gerekçeli):** not §3 iki tablo sayıyor; `inviteCode(uid)` özetten türer, geri çözülemez → kabul ucu kodu sahibine yalnız kayıttan bağlar → üçüncü tablo `SkInviteCode`. Not'un `@@unique([code])`u hediyede; davette kod davet edene aittir, tekillik davetlide (`inviteeId`: bir hesap ömründe bir davet kabul eder).
- **E2 · uçlar + kural + servis + test** ✅ — `features/sk-buyume/{davet,hediye}.{rules,service,controller,route}.ts` (streak/görev M2'nin `sk-ilerleme/`inde, dokunulmadı — §10 #3). `sk.kimlikli.route.ts`e iki kapı + iki router satırı. Bildirim şablonları `sk_invite_playing` · `sk_gift_received` · `sk_gift_returned`, üçü de `deepLink: '/invite'` (deep link Server seed'i; gövde gönderen adı taşımaz). `tests/sk/sk-buyume.test.ts` **12/12** (I1–I6 + I5b · H1–H5). İlgili nöbetler yeşil: `sk-bayrak-kapisi` · `sk-uclari` · `sk-arcade` · `sk-onboarding` · `sk-cuzdan` · şablon sözleşmesi · varışsız şablon cırcırı · sayı yasağı; `sk_saf_kural_guard` 31 dosya temiz.
- **E3 · zamanlayıcı** ✅ — `scheduler.ts` +1 cron `sk.buyume.tick` (`7,37 * * * *`, `olcumlu`): hediye iadesi (not §4.2 `sk.gift.expiry` bu işin ilk adımı) + bekleyen davet ilerletmesi. Doğruluk kapısı değil: alma ucu süreyi okumada denetler, iki tarafın okuması da ilerletir. `jobs-are-scheduled` 8/8.
- **E4 · ⓘ invite/gift (3 sayfa, EN+TR)** ✅ — `tools/sk-icerik/dogruluk.mjs` başına (sk-terminal sona ekliyor) `invite.page` · `gift.page` · `gift.code`: prototipin demo zamanları (6 sn / 14 sn / 72 saat) çıktı; "IN THIS GAME" satırı bugünkü sunucuyu söyler (kod bağlı hesaba, JOINED/PLAYING olgudan, 100/100 bir kez, ödeme şartı yok · hediye yalnız eşya, yalnız arkadaşa, kodla, 7 gün, iptal yok); Jupiter Send (zincir üstü H2O, Faz 3) satırları "Design, not in the game yet:" işaretli. `urun` satırlarına dokunulmadı (İ3). TR eşi elle, aynı anlam; grup `durum: onayli` korundu (TR denetimi bu üç sayfayı yeniden okumalı — orkestraya not). `cikar.mjs --denetle` bayat 0 · fark 0 · `duzeltilenAlan` 82 → **92** · `sk_icerik_guard` ✅ · `sk_tr_parite_guard` ✅ 191/191, sığma mandalı 6 (artmadı). YENİ `tests/sk/buyume-bilgi-dogrulugu.test.ts` B1–B3 (eski metin dört dosyada da B1'i kırmızıya düşürür: demo zamanı isabeti 1/1/1/1) · `erisilen-bilgi-dogrulugu` + `uyanis-bilgi-dogrulugu` + `tr-dil-anahtari` → 4 suite **138/138**. **Birleşimde:** `index.json` `duzeltilenAlan` çakışırsa `node tools/sk-icerik/cikar.mjs` yeniden üretir; iOS aynası `ayna.py --yaz` (bu oturumda koşulmadı).

- **E5 · mutasyon + kapılar** ✅ — YENİ `tools/nobet/sk_buyume_mutasyon.py`: **19/19 kırmızı, her biri kendi testini** (D1 misafire kod · D2 kendi kodu · D3 bağlanma şartı · D4 kabul öncesi oyun · D5 JOINED'de ödül · D6 `inviteStage` geri · D7 davet bayrağı · D8 ödül 10 · H1 arkadaş şartı · H2 engel · H3 gold hediye · H4 H2O açık · H5 eşya düşmez · H6 nakit kapısı · H7 iade 3 gün · H8 başkası alır · H9 kazanım sayılır · H10 iade yok · H11 hediye bayrağı), KONTROL yeşil; karne `tools/nobet/sk-buyume-mutasyon-karnesi.txt`. ⚠ İlk tam koşuda KONTROL (yalnız yorum) **10/12 kırmızı** çıktı; tek başına ve ikinci tam koşuda yeşil — sebep **ölçülemedi** (paylaşılan Redis bayrak önbelleği `feature-flags:all` başka oturumların eşzamanlı testleriyle çakışıyor olabilir; kanıtlanmadı). Bilinçli dışarıda: "ödül bir kez" üç katman + idempotent anahtar (tek satırlık mutasyon açamaz). `tsc` src 0 · tests 0 · eslint 0 hata · OpenAPI `failOnErrors` temiz, `/sk` yolu 16 → **21** · `sk_saf_kural_guard` temiz · ad taraması 0.
- **Ölçülemedi:** canlı deneme — `app`i 3017'de açan düzenek (Server-web kalıbı, kopya DB `cryptohighway_sk_m3_buyume` göçlü, Redis db 9 boş) kimlik katmanında çıkış 1 verdi: worktree'de `secrets/` yok ve `FIREBASE_AUTH_MOCK` yasak; `secrets`e bağ kurulmadı. Kimlikli uçlar ancak test (supertest) ile ölçüldü; iki gerçek hesapla elle deneme M3 kabul diliminde (not §7 "davet kodu → PLAYING → 100/100"). 3017 kapandı, yalnız ana `*:3000` dinliyor. Tam jest süiti koşulmadı (ilgili 17 süit koşuldu).
- **Açık (orkestraya):** (1) kaynak izi kaydına iki READER_KARARI satırı (davet ödülü 100/100 · hediye iadesi 7 gün) — kayıt içerik hattının (`icerik/kaynak-izi/kayit.json` + sunucu kopyası), bu dal dokunmadı; I4-D ekrana basmadan önce gerekir. (2) H2O hediye tavanının kaynaklı sayısı yok → `GIFT_H2O_CLOSED`; M2 `Item 'H2O'` + sayı gelince tek satır açılır. (3) `bildirim-varis-guard` iOS yolu bayat (her ağaçta ÖLÇÜLMEDİ). (4) TR denetimi üç ⓘ sayfasını yeniden okumalı. (5) `sk` birleşiminde: `schema.prisma` User bloğu + dosya sonu, `economy.service.ts` tür listesi sonu, `PHASE_FLAG_SEED`, `sk.kimlikli.route.ts`, `scheduler.ts`, `dogruluk.mjs` başı, `index.json` (`cikar.mjs` yeniden üretir) — hepsi ekleme.

**Sözleşme tablosu (I4-D `SKDavetServisi` birebir okur).** Hepsi `/sk` kimlikli router'da, şemsiye `SK_BOOTSTRAP_ENABLED` + kendi bayrağı (kullanıcı-bazlı `allowUserIds`); kapalı → **404**. Hata gövdesi CH sözlüğü: `{…, code}`.

| uç | cevap |
|---|---|
| GET `/sk/invite` (`SK_INVITES_ENABLED`) | `{code, link, linkRequired, reward:{inviterGold:100, inviteeGold:100, stage:"PLAYING"}, invites:[{id, username, stage: SENT\|JOINED\|PLAYING, acceptedAt, joinedAt, playedAt, rewardedAt, goldEarned}] (son 100), totals:{SENT, JOINED, PLAYING, goldEarned}, invitedBy:{username, stage, rewardedAt, goldEarned}\|null}` · misafir: `code:null, link:null, linkRequired:true` · `link` = `cryptohighway://invite/<kod>` · 409 ACCOUNT_REQUIRED |
| POST `/sk/invite/accept` `{code}` | 201 `{id, stage, inviter:{username}}` · 400 INVITE_CODE_INVALID (8 hane base58 değil) · 404 INVITE_NOT_FOUND · 409 INVITE_SELF · ALREADY_INVITED · ACCOUNT_REQUIRED |
| POST `/sk/gift` `{toUserId, itemCode, qty, level?=0}` (`SK_GIFTS_ENABLED`) | 201 `{id, code, toUserId, itemCode, level, qty, status:"WAITING", expiresAt}` · 400 GIFT_BAD_QUANTITY · GIFT_CURRENCY · GIFT_SELF · PURCHASED_ITEM_NOT_TRANSFERABLE · zod · 404 GIFT_ITEM_NOT_FOUND · 409 NOT_FRIEND (engel de aynı cevap) · NO_ITEM · GIFT_H2O_CLOSED · ACCOUNT_REQUIRED |
| POST `/sk/gift/claim` `{code}` | 200 `{id, status:"CLAIMED", itemCode, level, qty, claimedAt}` · 400 GIFT_CODE_INVALID (16 hane) · 404 GIFT_NOT_FOUND (başkasının hediyesi dâhil) · 409 GIFT_CLAIMED · GIFT_RETURNED (süre doldu → o an gönderene döner) · NOT_FRIEND (arkadaşlık bitti/engel → gönderene döner) |
| GET `/sk/gifts` | `{sent:[…], received:[…]} (son 50'şer; kalem: id, code, from:{id, username}, to:{id, username}, itemCode, level, qty, status: WAITING\|CLAIMED\|RETURNED, createdAt, expiresAt, claimedAt, returnedAt), rules:{returnAfterMs: 604800000, currencyGiftable:false, h2oGiftable:false}` |

- **Aşama kuralı:** SENT = kabul · JOINED = davetli hesabı bağlı (CH `isRewardEligible` + misafir değil; `joinedAt` = `User.linkedAt`, kabulden önceyse kabul anı) · PLAYING = bağlı davetlinin kabulden SONRAKİ ilk gerçek oyunu (`SkArcadeEntry.createdAt` · `SkStrike.openedAt` · `ActiveMission.openedAt`; `playedAt` o an). Aşama yalnız ileri gider. Ödül 100/100 gold `SK_INVITE_REWARD` (source GAMEPLAY) yalnız PLAYING'e ilk varışta, `sk-invite-reward:<id>:{inviter,invitee}`. Bildirim davet edene `sk_invite_playing`.
- **Hediye kuralı:** eşya gönderende koşullu cümleyle düşer (nakit kopya düşmez) → `SK_GIFT_SEND` izi · alma `SK_GIFT_CLAIM` (`items`, origin EARNED, kazanım UNKNOWN) · 7 gün (tam sınır dâhil) → `SK_GIFT_RETURN` gönderene. İptal ucu YOK (tasarım yazmıyor; ⓘ "iptal edemezsin" diyor). Bildirim alıcıya `sk_gift_received`, iadede gönderene `sk_gift_returned`.
- **I4-D'ye:** QR içeriği `link`; paylaşım metni istemcide. Davet eden misafirse "önce hesabını bağla" köprüsü (`linkRequired`). Hediye sheet'i CH `GiftSheet`i okur ama uç SK'nınki (`/sk/gift`, emanetli), CH `/gifts` (anında aktarım) değil.
- **I4-K'ya (deep link üç yer):** `PushDeepLinkHost` bugün `case "/invite"` TAŞIMIYOR (ölçüldü: `IOS/…/PushDeepLinkHost.swift` 10 case, `/invite` yok) → üç şablon dokunulunca iOS'ta bir yere açmaz; I4-K ekleyince kapanır. Sunucu nöbeti `bildirim-varis-guard` iOS yolunu `../../../../CryptoHighwayIOS/…` diye arıyor, bu ağaçta yok → iddia **ÖLÇÜLMEDİ** diye uyarıp geçiyor (bu işten önce de böyleydi; ayrı iş, orkestraya).

## 2026-09-28 · M4 S5-0 vektör dilimi — prototip m7/m8/m9/m9-store vektörleri JSON'a (dal `sk-m4-vektor` ← `origin/sk` @ `13a91769`, worktree `../Server-m4-vektor`; `sk`ye BİRLEŞMEDİ)
Kapsam yalnız `M4-MIMARI-NOTU.md` §7 "Vektörler" + §8.1 S5-0'ın **vektör JSON iskeleti** parçası. S5-0'ın geri kalanı (migration `sk_m4`, 4 bayrak, mutasyon türleri, `'sk'` WS konusu, `btc-fall.rules.ts`) `sk-terminal` birleşimini bekler — **bu dilimde yok**. Kural dosyalarına dokunulmadı.

**Ne var**
- `tests/sk/vektorler/{lfk,merge-fall,arena,btc-fall}.json` — **52 vektör**: m7 13 → lfk · m8 10 → merge-fall · m9 12 + m9-store 5 → arena (**birebir**; her `it` bir vektör, her `expect` bir `iddia`, her adımda `sk-prototype/tests/<dosya>:<satır>` izi) + 12 yeni **iskelet** (`tur: iskelet`, iddiası yok, sahibi yazar): LASER replay 3 (S5-a) · MF replay 3 (S5-b) · royale < 2 koltuk iptal+iade 1 + OFFLINE 409 1 (S5-c) · BTC Fall korunum 4 (S5-d). Sayım 16 / 13 / 19 / 4.
- `tests/sk/vektorler/sema.json` — biçim (JSON Schema 2020-12): küçük ifade dili (`$cagir $sabit $d $al $islem $birlestir $dizi $esle $filtre $bul $bulIndeks $kosul`; adımlar bağla/çağır/koy/ekle/her/sürece/eğer/iddia). Swift harness (I5-0) aynı düğümleri yorumlar.
- `tests/sk/vektorler/yorumlayici.ts` — tek yorum, saf (prisma/express/jest yok). Anlam vitest'le aynı (toBe = Object.is, toEqual derin, toBeCloseTo basamak).
- `tests/sk/vektorler.test.ts` — jest tüketicisi (DB istemez). Ad bilerek `sk-{lfk,…}.test.ts` DEĞİL: o dosyalar S5-a/b/c/d'nin sahipliğinde (§8.1).

**Kanıt**
- **Prototip ≡ JSON:** aynı JSON + aynı yorumlayıcı prototipin kendi kaynağına karşı (`src/sim/*`, `src/store/*`, salt okuma, tsx) → **40/40 yeşil, 249 iddia** (döngüler açık sayılır). Mutasyon (JSON'da 5 beklenen değer bozuldu) → **5/5 kırmızı**.
- **Sunucu:** `jest tests/sk/vektorler.test.ts` → **43 geçti · 12 todo** (3 yapı/sayım testi + 27 vektör yeşil + 13 fark sabitlendi). Mutasyon (`lfa.rules.ts` windowStepMs 40→41, `arena.rules.ts` royaleGold(1) 50→51, geçici, geri alındı, diff 0) → m7.02 + m9.09 **kırmızı**.
- Commit'ler: `43fe0a7c` (JSON + yorumlayıcı) · `38da22ee` (tüketici + şema).

**KURAL FARKLARI — 13 vektör, hepsi "sunucuda fonksiyon yok"; yanlış sonuç veren kural 0**
| Vektör | Eksik ad | Neden | Kapatacak |
|---|---|---|---|
| lfk.m7.12 | `lfaBoard` · `buildCutoffRecord` | board sahte oyuncu üretir (09-21 taşınmadı) · kesim kaydı prototip store'u | M3 `board.reader` + S5-a |
| merge-fall.m8.09 | `mergeFallBoard` · `buildCutoffRecord` | aynı | M3 + S5-b |
| arena.m9.03 | `leagueLadder` | merdiven sahte oyuncuyla dolar | S5-c (gerçek ELO satırları) |
| arena.m9.04 · m9.05 | `duelOpponent` | bot rakip (§4 bot yok); `botPnlPct` sunucuda VAR ama rakibi `duelOpponent`ten alır | S5-c eşleşme |
| arena.m9.07 | `royaleBots` | 19 bot lobi (§9 D6 ≥ 2 gerçek koltuk) | S5-c (`arena.yeni.royale-iptal-01`) |
| arena.m9.10 | `fmtOrdinal` | görünüm biçimi (prototip `core/format`), kural dosyasında yok | Swift tüketici; sunucuda kalıcı fark olabilir |
| arena.m9.11 | `arenaBoard` · `buildCutoffRecord` | board + store | M3 + S5-c |
| arena.m9-store.01–05 | `store.*` (joinRoyale, royaleTick, leaveRoyale, startRoyaleNow, setRoyaleFast, royaleTrade, startDuel, duelTrade, finishDuel, markStreak, connectWallet…) | prototipin tarayıcı deposu senaryoları; sunucuda karşılığı uçlar + DB | S5-c iki hesap uçtan uca |

Fark testi **sabitler**: eksik ad kümesi tam bu olmalı ve koşu `KuralFarki` ile durmalı. Bir S5 dilimi farkı kapatınca (fonksiyonu yazınca) test **kırmızıya döner** → o dilim satırı `KURAL_FARKLARI`ndan siler, vektör gerçekten koşar. Board/rakip farkları KARAR "kurgusal piyasa yapıcı YOK" gereği bot ile kapanmaz; S5-c/M3 gerçek oyunculu karşılığı yazınca vektör o fonksiyona bağlanır (anlamı değişen vektör yeni id ile eklenir, port vektörü silinmez).

**Sıradaki / devir**
- S5-a/b/c/d: kendi iskeletlerinin `adimlar`ını yazar (kabul: lfk 16/16 · merge-fall 13/13 · arena 19 · btc-fall 4). S5-0'ın geri kalanı `sk-terminal` → `sk` sonrası; bu dal `sk-m4`e taban olabilir (yalnız `tests/sk/vektorler*` ekler, çakışma yok).
- I5-0 JSON'u bu worktree'den okur (`SK_SUNUCU_WORKTREE=../Server-m4-vektor`) — birleşince `../Server-m4`.
- Birleştirme Reader/orkestra kararı.

## 2026-09-28 · ⓘ doğruluk + TR onayı + dil anahtarı (dal `sk-tr-bilgi`, worktree `../Server-trbilgi`, taban `sk` @ `17ffde24`; **`sk`ye BİRLEŞTİ** — Reader "olur, birleştir", fast-forward, `origin/sk`ye itildi; ana `Server/` klasörü güncellenmedi: yerel `sk` ve canlı sunucu `git pull`/yeniden başlatmayla alır)
Plan §0.6 ⏸ M1-B4 · 1 (orkestra 09-25 KARAR 13: Reader'dan çıktı). Kural KARAR 16 · AI Automation S9 (`../icerik/ders-kararlari/ai-automation.md` › S9: L084 "kurulmamış şey kurulmuş gibi gösterilmez" · L244 "henüz çalışmıyor" işareti · L086 "kapsam ve sınırlar yazılır" · L287 "maliyet en başta").
- **(a) ⓘ doğruluk — EN+TR birlikte.** Önce ULAŞILAN sayfa kümesi ölçüldü (iOS `sk` @ `589d92b8`): `SKBilgiDugmesi(kimlik:)`/`bilgiKimligi:` ile **18 doğrudan** + KAYNAK İZİ balonunun aynı iz kodlu sayfaları (`SKKaynakIziSayfalari`) ile **17 zincir** = 35 aynalı sayfa (6'sı `terminal.*` → terminal oturumunun, dokunulmadı).
  - **Bayatlayan 09-26 cümleleri** (`sk-arcade` birleşti: arcade uçları + h.34 paketi): `arcade.round` · `arcade.pool` ("aren’t on the game server yet" → kurulu tur: BTC 1 dk saat hizalı, kilide ≥ 12 sn çağrı, giriş 1 gold, bahis $10/50/100/500, VOID → bahis + gold iade, kilitte seri; havuz yalnız gerçek girişler, ücret yok) · `bar.usd` (Arcade bugün paylaşıyor; bağlanınca bir kerelik $10.000) · `bar.gold` (Arcade girişi 1 gold; paket gold vermez) · `bar.streak` (Arcade girişi seriyi sürdürür) · `wallet.connect` ("no starter pack" → bir kerelik $10.000) · `wallet.starter` (prototipin "$10.000 + 300 gold + 40 H2O + iki klavye, bakiyeyi $10.000 yapar" → yalnız $10.000, bakiyeye EKLENİR).
  - **Zincirle açılan, modülü kurulmamış 10 sayfa** (`agent.reading/realtx/watch` · `arcade.page/stocks` · `arena.duel` · `events.contract` · `lfa.focus` · `token.card` · `wallet.session`): `nedir` başına "Design, not in the game yet:", "IN THIS GAME" satırı bugünü söyler (tarayıcı, bot rakip, sunum modu, uydurma kalabalık, HMAC yerine imza iddiaları düştü). `craft.mode` (Fun/Ranked pilinin ⓘ'si, TF'de açık): pil bugün rayı değiştirir; pil ücreti/ödül/Ranked ekranı tasarım işaretli.
  - **Sınır yazıldı (L086):** kazanan tarafı kimse seçmediyse kaybeden bahisler kimseye ödenmez (`settle`: `payout 0`, iade yok) — ⓘ bunu söyler. **Orkestraya bulgu:** bu bir ekonomi kararı olabilir (sanal $ yanıyor); kod değiştirilmedi.
  - Araç: `tools/sk-icerik/dogruluk.mjs` (18 girdi; mevcutlar yerinde, yeniler dosyanın BAŞINDA — `sk-terminal` sona ekliyor, çakışmasın) → `cikar.mjs` yeniden çıkarım. `duzeltilenAlan` 54 → 81.
  - **Kanıt:** YENİ `tests/sk/erisilen-bilgi-dogrulugu.test.ts` **44 kırmızı → 82/82 yeşil** (E1 35 sayfa EN+TR yasak iddia · E2 zincir işareti · E3 arcade sayıları `arcade-tur.rules`tan · E4 paket tutarı `para.rules`tan · E5 seri) · `uyanis-bilgi-dogrulugu` bayat iki kuralı güncellendi (U1 paket yasağı → yalnız gold/H2O'lu paket; U3'ten arcade çıktı → E3) · 4 suite / **162 test yeşil** (+ `strike-bilgi-dogrulugu`, `kaynak-izi`) · `cikar.mjs --denetle` fark 0 · `sk_icerik_guard` ✅ · `sk_tr_parite_guard` ✅ 191/191, sığma mandalı **6** (artmadı) · `tsc` src 0 / tests 0 · `pre-push` ✅ 21 kapı.
  - **Birleşimde:** `src/content/sk/info/index.json` `duzeltilenAlan` satırı `sk-terminal` ile çakışır → `node tools/sk-icerik/cikar.mjs` yeniden üretir (iki dalın düzeltmeleri toplanır). **Birleşimde ayna:** iOS `python3 tools/sk-bilgi/ayna.py --yaz` (bu oturumda koşulmadı).
  - **Açık (ölçüldü, dokunulmadı):** `bar.usd` "LFA focus sessions today" — CH'nin LFA'sı (`lfa.config.ts`, kombo oyunu) P1X kullanıyor ama SK odak seansı (`lfa.focus`) kurulu değil; iki şey aynı adla anılıyor. 09-26 cümlesi korundu.
- **(b) TR denetimi — 34 grubun 33'ü `onayli`, `terminal` `pending` (bilerek).** Ölçüm iki katlı:
  - **Makine (191 sayfa · 1.334 dize):** sayı kayması **0** (TR biçimi normalleştirilerek: 1.000 ↔ 1,000 · 0,25 ↔ 0.25) · "Design, not in the game yet:" ↔ "Tasarım, henüz oyunda değil:" sayısı dize dize **0 fark** · olumsuzluk kaybı 0 (17 aday, hepsi yanlış alarm: özel ad, "No. 7", Türkçe olumsuz ek) · çevrilmemiş dize 0 (9 aynı başlık = özel ad) · P1–P4 ✅, sığma mandalı **6** (artmadı).
  - **Okuma (191 sayfanın hepsi, EN–TR yan yana):** düzeltilen **28 TR + 4 EN** yer, rol kuralıyla (aynı roldeki her yer): para biçimi `N $` → `$N` (6; 50'ye karşı azınlık) · margin **teminat** (marj 4 → 0; terminal/strike/manip teminat) · borrow **borçlanma** (profile.chart "ödünç") · session **seans** anahtarı/sırrı (profile.card "oturum") · pil (trial.path "batarya") · düşüş (packs.buyback "Drop'lar") · su bloğu (inventory.slots "Waterblock") · Scroll (bar.h2o "parşömen"; scroll küçük harf 2) · nadirlik adları Türkçe (inventory.cosmetics) · keeper **koruyucu** (social.chat "sahibi") · EN'de olmayan BÜYÜK HARF vurgu 2 (boards.periods, inventory.history) · anlam 5: arena.elo "daha çok" · arena.royale "saat başı" → "saate hizalı" · arena.duel "yüzde puan" · lfa.focus "pay" → "ayırır" · arcade.stocks dengeler "gold" (metal) → "Altın (gold)" · events.page "Prediction API". EN: kendi öneklerimde büyük harf kaybı (arcade.stocks "apple", craft.mode "fun:/ranked:") · süpürücü dilbilgisi `a in-game` → `an in-game` (`cikar.mjs` kuralı; manip.copies, launch.status) · wallet.session "in this in-game" (`dogruluk.mjs`).
  - **`terminal` onaylanmadı:** `sk-terminal` dalı (S1-c) `terminal.icerik(.tr).json`ı değiştiriyor; `sk` sürümünü onaylamak, birleşince okunmamış metni onaylı saymak olurdu. Birleşimden sonra aynı ölçümle (betik: bu oturumun `tr-denetim` yöntemi, DURUM'da) denetlenir. `sk` sürümünde terim kusuru bulunmadı.
  - **Bilerek dokunulmayan:** ulaşılamayan (modülü kurulmamış, zinciri olmayan) sayfaların EN "IN THIS GAME" satırları hâlâ prototipi anlatıyor ("this browser" 27 · "presenter" 11 …); TR onları sadakatle çevirir. Kural `dogruluk.mjs` başlığı: modül 2.0'da kurulduğu gün düzeltilir. `strings/tr.pending.json` (çıkarıcının 09-19 iskeleti, "TR yazılmadı") bayat ama `sk_icerik_guard` İ4 onu `pending` ister — dokunulmadı, orkestraya.
  - **Kanıt:** 4 suite / 162 test yeşil · `cikar.mjs --denetle` fark 0 (`duzeltilenAlan` 82) · `sk_icerik_guard` ✅ · `sk_tr_parite_guard` ✅ 191/191, mandal 6.
- **(c) Dil anahtarı — Server tarafı BAĞLANDI.** `src/content/sk/info/index.json` › `tr` artık `{durum: "kismi", onayli: [33 grup], bekleyen: ["terminal"]}`; `cikar.mjs` (`trAnahtari`) onu TR dosyalarının kendi `durum` alanından üretir, elle yazılmaz. Nöbet `sk_tr_parite_guard` **P5**: durum yalnız `pending|onayli` · onaylı grup EN'in bütün sayfalarını taşır · anahtar dosyalardan türeyenle birebir; özet satırı "onaylı grup 33/34 (bekleyen: terminal)". YENİ `tests/sk/tr-dil-anahtari.test.ts` D1–D4: **2 kırmızı → 5/5**. **Mutasyon 3/3 kırmızı** (elle `tr:"pending"` · üçüncü hâl `onaylandi` · onaylı grupta 1 sayfa eksik), hepsi geri alındı.
  - **Kanıt:** 5 suite / **167 test** yeşil · `cikar.mjs --denetle` fark 0 · `sk_icerik_guard` ✅ · `sk_tr_parite_guard` ✅ (P1–P5) · `tsc` src 0 / tests 0 · `pre-push` ✅ 21 kapı (42 s; bütçe 40 s uyarısı — kapı yavaşlığı, bu işten değil: ilk koşu 27 s).
  - **Birleşimde ayna (bu oturumda KOŞULMADI):** oyuncu TR'yi ancak iOS aynası ve katalog okuyucusu bu anahtarı okuyunca görür. iOS oturumuna yapıştırılacak iş:
    > `IOS/tools/sk-bilgi/ayna.py --yaz` bugün yalnız `info/*.icerik.json` (EN) kopyalar. Ekle: Server `info/index.json` › `tr.onayli` listesindeki grupların `info-tr/<grup>.icerik.tr.json` dosyalarını `CryptoHighway/SK/Bilgi/icerik-tr/`e kopyala, manifeste `aynaliTr` özetleriyle yaz, `--denetle` onları da karşılaştırsın; `bekleyen` grubun TR'si kopyalanmaz. `SKBilgiKatalog.sayfa(_:)`: `AppLocale` TR ise önce kabuk TR'si, sonra aynalı TR (yalnız manifestteki onaylı gruplar), yoksa EN — sayfa hiçbir dilde kaybolmaz. `SKBilgiSayfasi` bölüm başlıkları (`WHAT IT IS` · `HOW IT WORKS` · `IN THIS GAME`) zaten `.strings` anahtarlı. Kanıt: TR simülatörde `bar.gold` ve `arcade.round` ⓘ karesi + M0 aynı ekran; `terminal.*` TR'de EN açılmalı.
  - **Birleşim sırası notu:** `sk-terminal` ile iki çakışma beklenir, ikisi de yeniden üretimle çözülür: `index.json` (`duzeltilenAlan` + `tr`) → `node tools/sk-icerik/cikar.mjs`; `dogruluk.mjs` çakışmaz (yeni girdiler başta, terminal sonda). Terminal birleşince `terminal.icerik.tr.json` bu oturumun ölçümüyle denetlenip `onayli` yapılır, `tr-dil-anahtari` D4 beklenen listesi `[]` olur.

## 2026-09-28 · M1-D Server onarımı — DENETIM-M1D-E2E §B (B1–B4) + Jupiter feragati (dal `sk-terminal`, Opus 5.5 · High; `sk`ye BİRLEŞMEDİ)
- **B2 ✅** `src/server.ts` sabit `3000` → `portOku(process.env.PORT)` (`src/core/config/port.ts`); yok/boş → 3000; geçersiz (sayı değil, 1–65535 dışı) → 3000 + `warn` (sessizce başka porta düşmez). Ölçüldü: ana `../Server/.env` `PORT=3000` (değer yalnız eşitlik sorgusuyla, içerik okunmadı) → ana sunucu yeniden başlarsa port değişmez. **Üretim `.env`'inin `PORT`u ölçülemedi** (sunucuda); `.env.example` 3000 yazıyor, nginx 3000 bekliyorsa deploy'dan önce bakılır. Test `tests/core/port-ortamdan.test.ts` 4/4.
- **B3 ✅** `src/core/config/firebase.ts` sabit `require('../../../secrets/firebase-admin-key.json')` → `require(firebaseAnahtarYolu())` (`src/core/config/firebase-anahtar-yolu.ts`): `FIREBASE_ADMIN_KEY_FILE` (göreli yol çalışma dizinine göre), boş → aynı varsayılan yol. `SK_TRADE_SIGNING_KEY_FILE` deseni. Değer okunmadı; `.env.example`e yalnız yorumlu anahtar adı eklendi. Worktree'de: `FIREBASE_ADMIN_KEY_FILE=../Server/secrets/firebase-admin-key.json` (symlink gerekmez). Kapsam dışı kalan (aynı sabit yol, yalnız elle koşan betikler): `scripts/mint-sim-token.sh` · `scripts/provision-reviewer-account.ts` · `scripts/kapi-lfa-only.sh` — ana `Server/`den koşarlar. Test `tests/core/firebase-anahtar-yolu.test.ts` 3/3.
- **B4 ✅ — seçim: tohum AÇILIŞA bağlandı + "env" yanılgısı belgede kapandı.** Ölçüldü: kodda `process.env.SK_TERMINAL_ENABLED` okuyan yer YOK; kapı baştan beri DB `FeatureFlag` (+ `payload.allowUserIds`). "env" yalnız orkestra kartında (`ORKESTRA-DURUM.md` I-c satırı: "`…/PORT/SK_TERMINAL_ENABLED/…` önekiyle") geçiyor → **orkestra kartını düzeltsin** (benim dosyam değil). Kök kusur: `seedPhaseFlags`in tek çağıranı elle koşan `scripts/seed-faz0-flags.ts` → yeni DB'de satır yok. Onarım: `acilistaBayraklariTohumla()` (`feature-flag.service.ts`) `server.ts` açılışında dinamik import'la; eksik satır `enabled: false`, var olana dokunmaz, asla fırlatmaz (DB yoksa tek `error` log'u). Davranış değişmez: satır yokluğu her okuyucuda zaten "kapalı" (`evaluateFlagsForUser` anahtarı üretmez; `bot.runner`, `sk.service`, `leaderboard` `?.enabled === true`/truthy — ölçüldü). Belge `docs/feature_sk-terminal.md` › Configuration. Test `tests/sk/sk-bayrak-tohumu.test.ts` T1–T5 + `sk-bayrak-kapisi` Y1–Y3 → 8/8.
  - **KARAR 16 (AI Automation; Reader'a sorulmadı):** migration/runbook yerine açılış tetiği. (1) **L290** `/Users/Shared/Masters/ai-automation/Live-Captions&Screens/AI Automation/5. Previous AI Awareness Cycles/Previous AI Awareness Cycles/Previous AI Awareness Cycles/Build A Custom Outreach Tool (Paid) Part 2/02-ALTYAZI-ASR-SES.vtt` `[00:05:48–00:06:14]` (bu oturum okudu): fonksiyon var, onu tetikleyen yok → hiç çalışmaz; çözüm tetiği kurmak — elle adım (runbook) aynı boşluğu insana devreder. (2) **L088** `…/AI Automation/3. Selling The Future/Offer Blueprint/How-to Build An Offer/The Offer/00-ALTYAZI-en.vtt` `[00:04:43–00:05:15]` (okundu): yeniden kurma değil mevcut akışın üstüne ekleme → var olan satıra dokunmayan create-only tohum. (3) **L258/S7 "ortak parçalar tek kaynakta"** (`icerik/ders-kararlari/ai-automation.md` §S7): SQL migration açıklama metnini ikinci kez yazardı; açılış tetiği tek kaynak `PHASE_FLAG_SEED`i okur. (4) **L241 "bozuk şey başarılı gösterilmez"** (§S1-c): başarısız tohum sessiz değil, `featureFlag.seed.boot_failed`.
- **B1 ✅ (belge)** `REDIS_URL …/2` pub/sub ayrımı SAĞLAMAZ → ikinci sunucu runbook'u `docs/feature_sk-terminal.md` › "İkinci sunucu (worktree) — runbook": ayrı `redis-server` (6390, kalıcılık yok) · DB kopyası/test DB · önek (`PORT` · `REDIS_URL` · `FIREBASE_ADMIN_KEY_FILE` · `SK_TRADE_SIGNING_KEY_FILE`) · bayrak adımı · doğrulama · worker notu. Ölçüldü: ana `../Server/.env`de Redis anahtarı yalnız `REDIS_URL` (anahtar adları, değer değil) → `bullmq.ts` `REDIS_HOST` tuzağı bugün tetiklenmez; runbook eklenirse önek ister.
- **Jupiter feragati ✅** `src/features/app/disclaimer.config.ts` `firstLaunch.body` EN + TR: Binance maddesinin hemen ardına TEK madde, metin `MAGAZA-2.0.md` §12.4 Jupiter cümlesi **birebir** (EN `• CryptoHighway is not affiliated with Jupiter or any other crypto project, and it does not sell, hold or transfer any crypto asset.` · TR `• CryptoHighway'in Jupiter ya da başka bir kripto projesiyle bağı yoktur; hiçbir kripto varlığı satmaz, tutmaz ya da aktarmaz.`); KARAR Reader 2026-09-28 (§12.8 bulgu 1). Birebirlik MAGAZA tablosundan regex'le ölçüldü (EN ✓ TR ✓). Madde sayısı 14 → 15 (iki dilde eşit). Test `tests/app/jupiter-feragati.test.ts` 3/3 + disclaimer/site/terms/coin süitleri yeşil. ⓘ (bilgi sayfası) DEĞİŞMEDİ → `ayna.py` gerekmez.
  - **⚠ iOS AYNASI (iOS'a yazılmadı):** `IOS-terminal/CryptoHighway/ViewModel/DisclaimerViewModel.swift` `fallback` + `fallbackTR` bu metnin çevrimdışı kopyası; iOS nöbeti `tools/numbers/disclaimer_ayna_guard.py` sunucuyu `../CryptoHighwayServer` (→ symlink `Server/`) üzerinden satır satır/bayt bayt ölçer. Ölçüldü: nöbetin ayrıştırıcısı bu dalın dosyasında 15 madde + Jupiter satırını okuyor. **Sonuç:** `sk-terminal` `sk`ye birleşip ana `Server/` çekildiği an iOS pre-push bu nöbette KIRMIZI olur ta ki iOS iki yedeğe aynı maddeyi (Binance maddesinin ardına, birebir) ekleyene dek → birleşme ile iOS düzeltmesi AYNI turda. İçerikte başka gözlem: `src/content/sk/info-tr/agent.icerik.tr.json` ("Jupiter üzerinden gerçek swap") ve `arcade.icerik.tr.json` ("Jupiter Prediction Arcade biçiminde") — feragatin "satmaz, tutmaz, aktarmaz" cümlesiyle oyuncu ekranında çelişip çelişmediği **ölçülmedi** (bu ⓘ'ler App Store yapısında görünüyor mu bakılmadı).
- **B3b ✅ — aynı türün süpürmesi (Reader sözleşmesi: bir örnek → her yer):** `src/` altında 6 yer sabit `path.resolve(__dirname, '../../../secrets/…')` taşıyordu → tek taban `SECRETS_DIR` (`src/core/config/sir-klasoru.ts`, varsayılan `<repo>/secrets`, göreli yol çalışma dizinine göre): Firebase Admin (dosyaya özel `FIREBASE_ADMIN_KEY_FILE` öncelikli) · `health.servise` Apple Root CA · `apple.jws-verifier` Root CA · `apple.adapter` AuthKey · `google.adapter` hizmet hesabı · `terminal.imza` (`SK_TRADE_SIGNING_KEY_FILE` öncelikli). Nöbet: `tests/core/firebase-anahtar-yolu.test.ts` `src/`de yeni sabit yol kalırsa kırmızı. `tests/store-provider/apple-jws-butunlugu.test.ts` aynı çözümü okur. **Ölçüldü:** `SECRETS_DIR=../Server/secrets` ile 17 süit / 149 test yeşil; önek olmadan worktree'de 3 süit kırmızı (`apple-hazirlik`, `apple-iki-ortam`, `apple-jws-butunlugu`) — **taban `0fb00c8c`de de aynı 3 süit kırmızı** (worktree'de `secrets/` yok; ana `Server/`de var, orada yeşil). `sk-terminal-imza` birleşik ilk koşuda bir kez FAIL, sonraki 3 koşuda 6/6 yeşil — **sebep ölçülemedi**. Disk 09-28 bu adımda doldu (ENOSPC), orkestra ~9,7 GB açtı, devam.
- **KABUL — ikinci sunucu şimsiz/symlink'siz kalktı ✅ (2026-09-28 03:09):** 3001'i başka bir oturum tutuyordu (pid 90309, 03:03'ten beri, cwd `Server-terminal` — dokunulmadı; ilk denemede curl ONUN 200'ünü aldı → geçersiz sayıldı). Boş portta tekrar: `PORT=3002 REDIS_URL=redis://127.0.0.1:6391 SECRETS_DIR=../Server/secrets FIREBASE_AUTH_MOCK=false npx dotenv -e ../Server/.env.test -- npx ts-node-dev --transpile-only src/server.ts` (ayrı `redis-server` 6391, kalıcılık yok; DB `cryptohighway_sk_test`). Log: `Firebase Admin initialized successfully` (worktree'de `secrets/` YOK) · `Redis initialized` · `Server is running on http://127.0.0.1:3002` · `featureFlag.seed.boot { created: 24, total: 24 }` (test DB, hepsi kapalı). `GET /sk/time` → **200** (45 s). Süreç grubu kapatıldı, 3002 dinleyen 0, Redis 6391 `shutdown nosave`. Ana 3000 pid 79543 önce = sonra; dev DB'ye bağlanılmadı.
- **Kalan / Reader'da:** birleşme (`sk-terminal` → `sk`) + aynı turda iOS `DisclaimerViewModel` Jupiter maddesi (orkestra kartına yazıldı). Üretim `.env` `PORT` değeri ölçülemedi.

## DEVİR — 2026-09-27 · M1-D S1-c Server oturumu (dal `sk-terminal`, Opus 5.5 · High; S1 SERVER TARAFI BİTTİ)
**Bitti (commit'li, İTİLMEDİ — dal `origin`'in 3 önünde):** `de2023b8` gözcü + dağıtım + üç yol + göç + testler + mutasyon · `5539a83d` ⓘ `terminal.feed`/`terminal.costs` + doğruluk testi · bu DURUM commit'i. **Yarım kalan: YOK.**
**Sıradaki:** S1 (Server) tamam → iOS I-c (pozisyon kartı, tetik, karne, Verify) bu satırdaki **SÖZLEŞME DEĞİŞİKLİĞİ 6–10**'u okur. Birleşme (`sk-terminal` → `sk`) ve yerel sunucuda gerçek Binance ile uçtan uca deneme (not §7 iOS-4) orkestranın.
**İmza anahtarı GELDİ (orkestra 22:5x, ölçüldü 2026-09-27):** `../Server/secrets/SK_TRADE_SIGNING_KEY.pem` (600) · tür ed25519 · ham 32 bayt · keyId `68ea863bf1eb1ced` (değer okunmadı/yazılmadı). Ana `Server/`de varsayılan yol; worktree'de `SK_TRADE_SIGNING_KEY_FILE=../Server/secrets/SK_TRADE_SIGNING_KEY.pem`.
**Reader'da:** (2) App Store promotional text'e JUP · (3) itme: `git push origin sk-terminal` (Terminal.app'ten, `Server-terminal/` içinde).

## 2026-09-27 · M1-D S1-c — gözcü + `rulesVersion` dağıtımı + üç yol filtresi + OFFLINE + ⓘ (dal `sk-terminal`; `sk`ye BİRLEŞMEDİ)
- **`terminal.gozcu.ts`:** `market:price_update` olayının `meta.ts`'i > 5 s ya da yoksa **OFFLINE** (tetik yok, çapa yok; geçişte tek log `sk-terminal:feed.offline/online`). Canlı tikte `nextTrailAnchor` → `checkTriggers` → `pozisyonuKapat` (manuel uçla AYNI yol). Çapa bellekte her tikte, DB'ye pozisyon başına ≤ 1 yazma/s, **koşullu** (long yalnız yukarı/short yalnız aşağı); bekleyen çapa ≤ 1 s'de yazılır; yeniden başlatmada DB'den (≤ 1 s ratchet kaybı, belgede). Boot gözlem penceresi SK_1'de de. Nabız `health:heartbeat:skTerminal` = `{ts, feed, open}` 2 s'de bir (olay gelmese de OFFLINE görünür). Bayraktan bağımsız. Değişim olayında satır DB'den okunur.
- **Dağıtım:** `liquidation.watcher` SK_1 satırını CH_13 haritasına almaz → gözcü (boot + pub/sub + fiyat olayı). CH_13 yolu dokunulmadı.
- **Üç yol + bir:** `activeMission.worker` SK_1 atlar (boot `rulesVersion: CH_13`, pub/sub upsert) · harvest + önizleme SK_1'e dokunmaz · **close-all** MARKETPLACE istenince SK_TERMINAL'i de alır, SK_1'i SK formülüyle kapatır (canlı tik; yoksa AÇIK kalır), CH_13 bugünkü toplu yoldan; `processBulkClose` SK_1'i ayrıca reddeder · **Classic tekli kapanış** (HTTP + WS `manualCloseRequest`) SK_1'i terminal kapanışına yönlendirir (tik yoksa 503 `PRICE_FEED_UNAVAILABLE`; MANUAL dışı sebep 409 `RULES_VERSION_MISMATCH`). *Not dışı ama ölçülen delik:* Classic tekli kapanış SK_1 satırını CH_13 formülüyle (ücretsiz) kapatabiliyordu; kapatıldı.
- **Olaylar:** açılış `CREATED`, tetik `UPDATED`, kapanış `CLOSED` (+`skTrade` = `ClosedTradeDTO`) `activeMissions:change`'e; WS `positionClosedDetail` SK_1'de ek alan taşır. Kapanışta `craftedP1x` = net (1.3 okuyucuları aynı neti görür). PATCH trail aynı kalırken çapayı artık yazmaz (gözcünün ileri çapasını geri almasın).
- **Sapma iii KAPANDI — göç `20260927180000_sk_terminal_close_key` (yalnız ekler, `closeClientKey TEXT`):** manuel kapanış tekrarı sebeple değil anahtarla ayrılır. Göç yalnız TEST DB'ye (`migrate deploy`); dev DB'ye YOK. `prisma generate` worktree'nin yerel istemcisine yazdı; paylaşılan `../Server/node_modules/.prisma` `closeClientKey` içermiyor (0 eşleşme, ölçüldü).
- **ⓘ (ev Server):** `tools/sk-icerik/dogruluk.mjs`'e `terminal.feed` (başlık LIVE and OFFLINE · 5 s · OFFLINE'da pozisyon donuk, IN-GAME fiyat yok · sunucu bağlantıyı tutar · 5 s'de yeniden bağlanır) ve `terminal.costs` (%0,1 açılış/kapanış + likidasyon kapanış ücreti; prototip alanı) düzeltmeleri; `cikar.mjs` ile katalog yenilendi (düzeltilen alan 54 → 59, bayat 0); TR eşi elle. Dizi boyları korundu.
- **Kanıt:** `tests/sk/sk-terminal-gozcu.test.ts` **15/15** (G1 SL/TP gerçek kapanış, ödeme = kural · G2 çapa ≤ 1/s + koşullu + yeniden başlatma + TRAILING_STOP · G3 likidasyon payout 0/costs.close/bildirim · G4 OFFLINE 6 s + meta yok + sınır 5 s dahil + nabız + tek log · G5 pencere · G6 CREATED/UPDATED/CLOSED+skTrade · G7 manuel yarışta tek ödeme · G8 bayrak kapalıyken kapanış · G9 anahtar) · `tests/leverage/sk-terminal-uc-yol.test.ts` **11/11** (Y1 aynı tikte CH_13 likidasyon + SK_1 SL, `closeActiveMission` SK_1'e çağrılmaz · Y2 bayat meta · Y3 pub/sub · Y4 close-all SK formülü / offline açık kalır / savunma · Y5 harvest · Y6 worker · Y7 Classic tekli · Y8 FALLBACK açılışa girmez) · `tests/sk/terminal-bilgi-dogrulugu.test.ts` **4/4** (sayılar koddan) · adapter T1b add-only · komşu koşu `tests/{sk,leverage,core,market,mission,economy,memoryCore,ops,icerik,sockets,tpsl,side,workers,health,chat,leaderboard,lfa,schema}` **165/165 süit, 2257/2257 test** · `tsc` src 0 / tests 0 · OpenAPI `failOnErrors` temiz (`/sk` 27) · `sk_saf_kural_guard` ✅ · `sk_icerik_guard` ✅ · `sk_tr_parite_guard` ✅ 191/191 · iOS `ios_sozlesme_guard` ✅ 1429 alan (S1-b.2'de 1432; fark iOS worktree'sinin kendi değişimi, sunucu alan silmedi).
- **Mutasyon — `python3 tools/nobet/sk_terminal_mutasyon.py`** → karne `tools/nobet/sk-terminal-mutasyon-karnesi.txt`: **14/14 kendi testini kırdı, kontrol yeşil** (ücret 0 · OFFLINE 60 s · çapa yazılmaz · çapa koşulsuz · boot dağıtımı · fiyat dağıtımı · worker · harvest · close-all ayrımı · toplu savunma · Classic tekli · kapanış tekrarı sebebe döner · pencere · kapanış olayı).
- **Kararsızlık (ölçülemedi):** aynı komşu koşunun ilki `leverage.worker-flow`'u "süit koşamadı" (0 kırmızı test) diye düşürdü; tek başına 17/17, tekrar tam koşu 165/165. Sebep yakalanamadı; olası sızıntı (watcher testinin açtığı gözcü nabız zamanlayıcısı) `afterAll`'da kapatıldı.

**SÖZLEŞME DEĞİŞİKLİĞİ (S1-c · orkestra → iOS oturumu; hepsi ekleme, iOS kısılmaz):**
6. `POST /positions/:id/close` tekrarı: **aynı `clientKey` → 200 aynı karne**; pozisyonu başka yol kapattıysa → 409 `POSITION_STATE_CHANGED {positionId, reason}` — `reason` artık `MANUAL` da olabilir ("hepsini kapat" / Classic). İstemci 409'da karneyi `GET /trades`ten alır.
7. WS `positionClosedDetail` SK_1 kapanışında eski alanlara ek: `rulesVersion:"SK_1"`, `reason` (manual|take-profit|stop-loss|trailing-stop|liquidation), `costs`, `pnlNetUsd`, `payoutUsd`, `signature`/`signatureKeyId`/`signatureVersion` (üçü birlikte null olabilir, K4), `trade` (= `ClosedTradeDTO` tam). `pnl` = net, P1X dizesi (1.3 ile aynı anlam).
8. Classic "Close All" (`/active-intel/close-all`) artık SK terminalinin açık pozisyonunu da kapatır (SK formülü; canlı tik yoksa o pozisyon açık kalır, yanıtta yer almaz).
9. Classic tekli kapanış SK_1 pozisyonunda SK formülüyle kapatır; tik yoksa 503 `PRICE_FEED_UNAVAILABLE`.
10. ⓘ `terminal.feed` · `terminal.costs` metni değişti (ev Server) → iOS aynası yenilenmeli. **Uyarı:** `landing.price` düzeltmesi hâlâ "15 s" diyor (`SKBeslemeTazeligi.bayatlikMs = 15 s`); iOS not §4.5 gereği 5 s'ye geçince `landing.price` düzeltmesi de aynı turda 5 s'ye çekilmeli (İ1 nöbeti `once`'ı tutar, metin kendiliğinden değişmez).
**Ölçülemedi / yapılmadı:** gerçek Binance akışıyla yerel sunucuda uçtan uca deneme (ana `Server/` canlı; birleşme sonrası orkestra) · WS `positionClosedDetail` dalı birim testle ölçülmedi (yayın yükü `skTrade` G6'da ölçüldü; `wssOnline` iletimi ölçülmedi) · iOS decode testi (iOS oturumu) · dev DB'ye göç YOK.

## DEVİR — 2026-09-27 · M1-D S1-b.2 Server oturumu (dal `sk-terminal`, Opus 5.5 · High; oturum KAPANIYOR — bağlam eşiği; S1-c yeni oturuma)
**Bitti (hepsi itildi):** JUP ilan kümesi + canlı akış (`5c69644a`) · K1–K4 kararları (`4d427ce1`) · içerik nöbeti onarımı (`b317a10a`) · S1-b.2 servis + 10 uç + 33 test (bu commit). **Yarım kalan: YOK** (ağaç temiz).
**Sıradaki oturumun ilk adımı — S1-c:** `terminal.gozcu.ts` (tik işleyici: OFFLINE > 5 s → hiçbir tetik, `nextTrailAnchor` koşullu yazma ≤ 1/s, `checkTriggers` → `terminal.service` › `pozisyonuKapat(id, price, now, reason)` — para/imza yolu HAZIR, yeniden yazılmaz) → `liquidation.watcher` `rulesVersion` dağıtımı (CH_13 bugünkü yol, SK_1 gözcü) → `activeMission.worker` SK_1 atlar · close-all SK_1'i SK formülüyle kapatır · harvest SK_1'e dokunmaz (not §4.4, testler §7.3) → manuel kapanışa ve gözcüye WS `positionClosedDetail` + `activeMissions:change` yayını → heartbeat `health:heartbeat:skTerminal` `feed` → `tools/nobet/sk_terminal_mutasyon.py` (§7.5) → `docs/feature_sk-terminal.md` + ⓘ `terminal.feed`/`terminal.costs`.
**Açık not (S1-c):** close-all MANUAL yazarsa manuel kapanış tekrarının "MANUAL ⇒ 200" ayrımı yetmez (S1-b.2 satırı › sapma iii).
**Orkestraya (iOS oturumuna iletilecek):** S1-b.2 satırındaki **SÖZLEŞME DEĞİŞİKLİĞİ 1–5** + K kararları satırındaki imza sözleşmesi. Özellikle 1 (imza alanları null olabilir) ve 2 (CH_13 satırında SK alanları null) iOS DTO'sunda tip gevşetmesi ister; aksi hâlde decode düşer.
**Orkestra notu (2026-09-27 akşam, `local_5fb790b4`) — ölçüldü:** (a) iOS'un 9 zorunlu tel adı + `/quote` `leverage` sunucuda VAR (`b5b102ce`; `ios_sozlesme_guard` ✅). (b) "Reader imza anahtarını üretti" → **dosya YOK**: `Server/secrets/` içinde yalnız `AuthKey_*.p8`, `apple-root-ca/`, `firebase-admin-key.json`; ad ile disk taraması (`find /` + Spotlight) `SK_TRADE_SIGNING*` bulamadı (izinli alanlar; korumalı klasörler ölçülemedi). Olası sebep: komut başka klasörde koştu ya da `openssl` Ed25519 üretmedi. Değer okunmadı, yazılmadı. **Reader'da:** `Server/` klasöründe `ls -l secrets/SK_TRADE_SIGNING_KEY.pem` — yoksa S1-b.1 satırındaki komut `Server/` içinde yeniden; `openssl version` "LibreSSL" derse Homebrew `openssl@3` ile. Dosya gelince ölçüm: tür ed25519, ham 32 bayt, keyId (değer değil).
**Reader'da:** (1) `SK_TRADE_SIGNING_KEY` üretimi (S1-b.1 satırında komut) · (2) App Store açıklaması / promotional text'e JUP ("Live BTC/ETH/SOL prices…").
**Kurulum:** testler `npx dotenv -e ../Server/.env.test -- node ./node_modules/jest/bin/jest.js <dosya>`; iOS sözleşme nöbeti `cd ../IOS-terminal && SK_SUNUCU_WORKTREE=Server-terminal python3 tools/numbers/ios_sozlesme_guard.py`; OpenAPI denetimi swagger-jsdoc `failOnErrors` (NODE_PATH=node_modules). Apple süitleri worktree'de hep kırmızı (git dışı `secrets/apple-root-ca` yok) — çevre, kod değil.

## 2026-09-27 · M1-D S1-b.2 (2/n) — `/sk/terminal/*` servis + 10 uç + `tests/sk/sk-terminal.test.ts` (dal `sk-terminal`; `sk`ye BİRLEŞMEDİ)
- **Dosyalar:** `terminal.fiyat.ts` (strike deseni, `market:ticks:<SYM>:1s`, TAZE_MS 5 s; test öneki enjekte) · `terminal.rules.ts` (SAF: K1 batarya, K3 kaldıraç, tetik denetimi = prototip `OrderPanel.tsx:23` + trail (0,100), imzalı kayıt, pencere saatleri) · `terminal.schema.ts` (Zod) · `terminal.service.ts` · `terminal.controller.ts` · `terminal.route.ts` (+@openapi 10 uç) · adapter'a `satirdanKapanis` (kayıt, imza ve DTO tek kaynaktan) · imzaya `kaydiImzalaVarsa` (K4) · economy `SK_POSITION_OPEN/CLOSE`.
- **Para yolu (arcade emsali):** açılış TEK `$transaction`: MemoryCore satır kilidi → klavye başına tek açık denetimi → gold (`consumeUserItemByCode`, yoksa 409 NO_BATTERY) → teminat `applyMutationTx` MAIN −P1X `sk-pos-open:<id>` (INSUFFICIENT_USD → **402 NO_FUNDS**) → satır (SK_1 · SK_TERMINAL · FUN · `keyboardRef std-default` · `fee 0`). Kapanış (`pozisyonuKapat`; S1-c gözcüsü de bunu çağıracak): koşullu OPEN→CLOSED sahiplenme → ödeme tamsayı cent `sk-pos-close:<id>` (likidasyonda 0, iz yine yazılır) → satır yeniden okunur → kayıt DEFTERDEN kurulur → imza aynı transaction'da.
- **Kanıt:** `tests/sk/sk-terminal.test.ts` **33/33** (T1 bayrak kapalı 9 uç 404 · T2 markets live/offline/ageMs · T3 kotasyon = kural, K1/K2/K3 · T4 201 + iOS anahtar kümesi birebir + gold −1 + $ −teminat + idempotent clientKey + POSITION_OPEN + eşzamanlı iki açılışta tek düşüm · T5 NO_FUNDS/NO_BATTERY/PRICE_OFFLINE + TRIGGER_INVALID 6 yön · T6 trail çapası = tik, null kaldırır, 422, offline 409 · T7 JUP kapanış, imza DTO sayılarından doğrulanır, bozulunca düşer, tekrar 200 tek ödeme · T8 gözcü yarışında tek ödeme + manuel 409 POSITION_STATE_CHANGED + likidasyon payout 0 / costs.close dolu / net −teminat · T9 K4 imzasız kapanış · T10 trades sayfalama + UTC ay sınırı, flow, board, lanes, token-card 503, tek liste CH_13, ACCOUNT_REQUIRED · T11 saf kurallar) · komşu `tests/sk+leverage+core+market+mission+economy+memoryCore+ops` **80 süit / 762 test** yeşil · `tests/icerik` **825/825** · `tsc` src/tests 0 · OpenAPI `failOnErrors` temiz, `/sk` yolu 17 → **27** · `sk_saf_kural_guard` ✅ · `sk_icerik_guard` ✅ · `sk_tr_parite_guard` ✅ 191/191 · iOS `ios_sozlesme_guard` (`SK_SUNUCU_WORKTREE=Server-terminal`) ✅ **1432 alan** — 9 kilitli tel adı artık sunucuda.
- **Mutasyon (elle, dosyalar geri alındı; hepsi ısırdı):** OFFLINE 5 s→60 s **2 kırmızı** · trail çapası yazılmaz **1** · açılış kilidi sökülür **1** (eşzamanlı açılış) · K1 yukarı yuvarla **2** · imza hiç atılmaz **2** · kapanış anahtarı tekil değil **1** (çift ödeme) · Ranked kapısı sökülür **2**.
- **DÜZELTİLDİ (bu dalın önceki adımlarından; tam süitte ölçüldü):** (a) S1-b.1 bayrak açıklamasındaki terminal yolu "eğik çizgi + yıldız" ile bitiyordu; içerik nöbetlerinin yorum ayıklayıcısı onu blok yorum başı sayıp sonraki bayrakları yutuyordu → `hat-derinligi` · `paralel-kulvar` · `envanter-haritasi` kırmızıydı; metin değişti, uyarı yorumu kondu. (b) S1-a'nın `TRAILING_STOP` enum değeri `deneme-ve-dusus-defteri.icerik.ts` › `KAPANIS_SEBEPLERI` aynasına eklendi (YASA-5).
- **Tam süit:** 504 test dosyası: tek jest süreci 393. dosyada ana süreç bellek taşmasıyla (V8 OOM) düşüyor — özet satırı basılmıyor; düşmeden önce raporlanan 393 dosyada 389 PASS + 4 FAIL, raporlanmayan 111 dosya ayrı koşuda **111/111 süit, 1640/1640 test** yeşil. 4 kırmızı: `apple-hazirlik` · `apple-iki-ortam` · `apple-jws-butunlugu` (worktree'de git dışı `secrets/apple-root-ca` yok; ana `Server/`de var — çevre farkı) ve `category` (tam koşuda düştü, tek başına **20/20** — yük altında kararsız; bu dalın koduna dokunmuyor). Tek süreçte tam süitin toplam sayısı **ölçülemedi** (OOM).

**SÖZLEŞME DEĞİŞİKLİĞİ (S1-b.2 · orkestra → iOS oturumu; yön "alan sunucuya eklenir, iOS kısılmaz" — 1 ve 2 iOS'ta tip gevşetmesi ister):**
1. `ClosedTradeDTO.signature` · `signatureKeyId` · `signatureVersion`: `String?` — üçü birlikte null (K4). iOS `SKKapaliIslemDTO` bugün `String` (zorunlu) → null gelince decode düşer.
2. `GET /positions` tek liste: CH_13 satırı `rulesVersion:"CH_13"`, `mode:"classic"`; `collateralUsd` · `markAtOpen` · `feeSnapshot` · `costsSoFar` · `liqPrice` · `trailPct` · `trailAnchor` **null** (1.3 satırında bu kural alanları yok; uydurulmaz), `qty`/`entryPrice` satırdan türerse dolu. iOS `SKPozisyonDTO`da bunlar zorunlu → CH_13 satırı olan hesapta liste decode düşer; iOS opsiyonel yapmalı ya da CH_13'ü ayrı tipe ayırmalı.
3. **Kanon (Verify):** istemci `canonicalTrade` metnini ClosedTradeDTO sayılarından AYNEN kurar: `margin=marginUsd` · `size=sizeUsd` · `payout=payoutUsd` · `pnlNet=pnlNetUsd` · `costs.total` · `openedAt`/`closedAt` = ISO'nun epoch ms'si · `mode` = `play` (fun) / `craft` (ranked) · `waived=false` · sayılar JS `toFixed(8)` kuralıyla (tam ikili yarımda JS büyüğe yuvarlar, Swift `%.8f` çifte — nadir ama iOS JS kuralını uygulamalı). Bu yüzden ClosedTradeDTO sayıları cent'e YUVARLANMAZ (imzalanan sayılardır); ödeme ve net zaten tamsayı cent.
4. Ek alanlar (iOS okumazsa zararsız): `/quote` → `markPrice`, `priceAt` · hata gövdesinde `details` (yalnız TRIGGER_INVALID `{field}`, MARGIN_TOO_SMALL, POSITION_OPEN `{positionId}`, POSITION_STATE_CHANGED `{positionId, reason}`, NO_BATTERY `{gold}`, PRICE_OFFLINE `{marketId}`) · yeni kodlar `422 MARGIN_TOO_SMALL`, `503 FEED_UNAVAILABLE`.
5. `/markets` `feed.price` offline'da da son görülen tiktir (yaşı `ageMs`); tik hiç yoksa `null`.

**Nottan sapmalar (gerekçeli):** (i) Tahta `pnlPct` = Σ net / Σ teminat (bugün, Fun). Not §4.2 `pnlNet/startBalance` diyor; bakiye anlık görüntüsü tutulmuyor ⇒ startBalance **ölçülemedi**, gerçek ve tanımlı ölçü yazıldı. (ii) Akış yalnız SK_1 satırları (CH_13 `energyP1x` anlamının boyutla aynı olduğu ölçülmedi). (iii) Manuel kapanış tekrarı: kapanış `clientKey`'i sütunda tutulmuyor; satır MANUAL kapanmışsa aynı karne 200, tetikle kapanmışsa 409. S1-c'de close-all da MANUAL yazarsa bu ayrım yetmez — orada ele alınacak.
**Ölçülemedi / yapılmadı:** manuel kapanışta WS `positionClosedDetail` + `activeMissions:change` yayını YOK (gözcüyle birlikte S1-c) · gözcü dağıtımı, close-all/harvest/worker filtreleri S1-c · dev DB'ye göç YOK · gerçek Binance JUP akışıyla yerel sunucuda uçtan uca deneme yok (ana `Server/` canlı sunucu; birleşme sonrası orkestra) · iOS decode testi koşulmadı (iOS oturumu).
**Sıradaki:** S1-c — `terminal.gozcu.ts` + `liquidation.watcher` rulesVersion dağıtımı + üç yol filtresi + OFFLINE heartbeat + testler §7.3–5 + `feature_sk-terminal.md` + ⓘ `terminal.feed`/`terminal.costs`.

## 2026-09-27 · M1-D S1-b.2 (0/n) — K1–K4 KARARLARI (KARAR 16: derslerden, Reader'a sorulmadı; atıflar .vtt'de o aralıkta okundu)
Kök AI = `/Users/Shared/Masters/ai-automation/Live-Captions&Screens/AI Automation/` · Kök SM = `/Users/Shared/Masters/strategic-marketing/Live-Captions&Screens/Strategic Marketing/`.
| # | Karar | Ders (tam yol, aralık) | Gerekçe |
|---|---|---|---|
| **K1** kesirli kaldıraç ↔ tamsayı gold | **Aşağı yuvarla, en az 1:** `gold = max(1, floor(kaldıraç))` (1,3× → 1 gold). Kotasyondaki `battery.gold` = tahsil edilen tamsayı; ondalık gösterilmez. | SM `Live Call Recordings /Top Player Analysis /Top Player Breakdowns/Hello Fresh Breakdown - Experienced Call/00-ALTYAZI-en.vtt` [00:36:00–00:36:50] · SM `Live Call Recordings /Student Q&A/COPY DOMINATION CALLS/COPY DOMINATION CALL - 01/00-ALTYAZI-en.vtt` [02:32:00–02:32:40], [03:56:10–03:57:10] · SM `5 - Advanced Persuasion/Writing for Influence/Create "Effects" In the Mind Of Your Reader/LIVE BEGINNER CALL #13 - ESTABLISH TRUST AND AUTHORITY/02-ALTYAZI-ASR-SES.vtt` [00:30:20–00:31:20] | Fiyat önden ve sabit söylenir, sürpriz ücret yok, fazla tahsil edilmez; yön için doğrudan ders yok, en yakın ilke "az vaat et, fazlasını ver" → yukarı yuvarlama fazla tahsildir. |
| **K2** Ranked'ın H2O'su yok | **Ranked açılışı 409 `RANKED_NOT_OPEN`** ("not yet", sayı yok); kotasyon Ranked'da da aynı 409. Fun açık. | AI L208 `4. Installing The Current AI Awareness Cycle/Backend Booking CRM/CRM = Customer Relationship Manager/User Dashboard/02-ALTYAZI-ASR-SES.vtt` [00:00:38–00:01:18] · AI L238 `4. Installing The Current AI Awareness Cycle/Website Engine Optimizations/WEO/Robots & Sitemap/02-ALTYAZI-ASR-SES.vtt` [00:03:27–00:03:55] · AI L266 `5. Previous AI Awareness Cycles/Build-With-Me Workshops/Daily Workshop/Retell Agents/02-ALTYAZI-ASR-SES.vtt` [00:31:06–00:31:24] | Altyapısı olmayan özellik "henüz yok" diye reddedilir, çalışıyormuş gibi gösterilmez (not §9 D2 emsali). |
| **K3** klavye kaynağı yok (M2'ye kadar) | **Fun kaldıracı Standard +0 = 1,0×** (sunucu sabiti, istemci göndermez). "Deneme Paragon" M2'ye kadar YOK; gelince süre + kullanım sayısı **sunucuda** tutulur. `TRIAL_IN_RANKED` bu yüzden bugün doğmaz. `keyboardRef` = `std-default` (klavye başına tek açık ⇒ bugün kullanıcı başına tek açık SK_1 pozisyon). | AI L242 `5. Previous AI Awareness Cycles/AI Workshops/Weekly Workshop/AI Graph Engineering/02-ALTYAZI-ASR-SES.vtt` [01:19:40–01:20:56] · AI L171 `3. Selling The Future/The Decision Call/Hello, Decision Maker/Commitment Engineering/00-ALTYAZI-en.vtt` [00:02:01–00:02:56] · AI L291 `5. Previous AI Awareness Cycles/Previous AI Awareness Cycles/Previous AI Awareness Cycles/Build An AI E-Commerce Store With Me/02-ALTYAZI-ASR-SES.vtt` [00:20:23–00:21:26] | İlk sürüm en temkinli ayarla başlar, "tam açılış değil pilot"; indirim/deneme koda gömülmez, süresi ve sayısı sunucu tarafında tanımlanır. |
| **K4** imza anahtarı yokken kapanış | **Kapanış + iade olur; `signature`/`signatureKeyId`/`signatureVersion` üçü birlikte null; istemci "unsigned" tek satır; anahtar gelince geriye dönük imzalanmaz.** | AI L021 `1. Building Your First AI System/The Lean Mean Lead Finder Machine/Lean Mean Lead Finder Machine: Finding Persons/Multiple Models Part 1/02-ALTYAZI-ASR-SES.vtt` [00:02:50–00:03:45] · AI L244 `5. Previous AI Awareness Cycles/AI Workshops/Weekly Workshop/Deploy Your Subagents Army/02-ALTYAZI-ASR-SES.vtt` [01:12:05–01:14:28] · AI L084 `3. Selling The Future/Offer Blueprint/How-to Build An Offer/Proof Stack or Proof Proxy/02-ALTYAZI-ASR-SES.vtt` [00:00:00–00:03:08] | Bağımlılık düşünce akış durmaz, eksik parça "not functional yet" diye işaretlenir ve blocker sayılmaz; o anda olmayan anahtarla sonradan atılan imza sahte kanıttır. Kapanışı engellemenin derslerde dayanağı yok. |

**SÖZLEŞME DEĞİŞİKLİĞİ (K4 · orkestra → iOS oturumu):** `ClosedTradeDTO` (not §4.3) ve `positionClosedDetail` WS yükünde `signature: string \| null` · `signatureKeyId: string \| null` · `signatureVersion: "v2-ed25519" \| null` — **üçü birlikte null ya da üçü birlikte dolu**. Null = kapanış anında sunucuda imza anahtarı yoktu; istemci "unsigned" yazar, kısa kod/✓ üretmez, Verify tuşu doğrulama denemez. Alanlar her zaman gövdede bulunur (eksik değil, null). Dev ortamında Reader anahtarı üretirse null hâli görülmez; sözleşme yine geçerli.
**Ek sözleşme notu (K2/K3):** yeni hata kodu `409 RANKED_NOT_OPEN` (`/quote` ve `/positions`, `mode:"RANKED"`); `TRIAL_IN_RANKED` bugün dönmez. `PositionDTO.leverage` bugün her zaman 1.

## 2026-09-27 · M1-D S1-b.2 (1/n) — JUP ilan edilen kümeye girdi, canlı akış açıldı (dal `sk-terminal`; KARAR plan §0.4 h.55, Reader 19:0x "olur")
- **Akış:** `binance.service` WS adresine `jupusdt@trade` + `SYMBOL_MAP` `JUPUSDT → {coin:'jupiter', symbol:'JUP'}` ⇒ `market:ticks:JUP:1s` yazılır, terminal JUP kartı LIVE olur (canlı sunucuda: birleşme + yeniden başlatma sonrası).
- **Uyum metni aynı turda:** `ILAN_EDILEN_COINLER = BTC·ETH·SOL·JUP` · `disclaimer.config.ts` EN/TR ("BTC, ETH, SOL and JUP prices…") · `landing.route.ts` (4 satır) · `site.route.ts` (6 satır). `legal.route.ts` "such as BTC, ETH, SOL" örnek listesi (sayma değil) — dokunulmadı.
- **Classic alt kümesi (yeni, `CLASSIC_COINLER = BTC·ETH·SOL`):** `grid-feed` (proxy fiyat + FALLBACK_PRICES), görev korpusu (`scripts/uret-mission-korpusu.ts`), günlük piyasa teklifi. JUP buraya GİRMEDİ: Classic yolu fiyat yokken yedek fiyata düşer, JUP için yedek fiyat uydurma sayı olurdu (FK6JTC1W). Günlük teklif ucu artık iki kapı: `coinKapsamda` + `classicKapsamda` (JUP → 400).
- **Kanıt:** `coin-kapsami` 6/6 (akış = ilan kümesi birebir; grid-feed = Classic kümesi birebir; uyum cümleleri 4 coini sayar) · `coin-kapsami-yonetim` +1 (JUP teklif 400, satır yazılmaz) · `mission-korpusu-uretec` Y6 Classic kümesi + "ilan edilmemiş coin korpusa giremez" · `tests/app+market+mission+daily-challenge` **54/55 süit, 526/528** — 2 kırmızı `apple-hazirlik` (worktree'de git dışı `secrets/apple-root-ca` yok; ana `Server/`de var; JUP'tan bağımsız, çevre farkı) · `tsc` src/tests/scripts 0.
- **Mutasyon:** feragat EN'den "JUP" silinir → `coin-kapsami` **1 kırmızı** (geri alındı).
- **Reader'da:** App Store açıklaması / promotional text ("Live BTC/ETH/SOL prices…", `tests/app/asc-metadata-drift.test.ts:53/59` aynası) — dokunulmadı; ASC yazması Reader'ın.

## DEVİR — 2026-09-27 · M1-D S1 Server oturumu (dal `sk-terminal`, Opus 5.5 · High; oturum KAPANIYOR — S1-b servis kısmı yeni oturuma)
**Bitti:** S1-a (`31e52956`, itildi) + S1-b.1 (bu commit): bayrak + Ed25519 imza + `GET /sk/terminal/signing-key`. **Yarım kalan: YOK** (ağaç temiz).
**Sıradaki oturumun ilk adımı — S1-b.2:** `terminal.fiyat.ts` (strike deseni, `market:ticks:<SYM>:1s` ≤ 5 s; JUP anahtarı hiç yazılmadığı için kendiliğinden OFFLINE) → `terminal.schema.ts` + `terminal.service.ts` + uçlar `markets · quote · positions (POST/GET) · positions/:id/triggers · positions/:id/close · trades · flow · board · lanes · token-card` (§4.2, DTO §4.3) → `tests/sk/sk-terminal.test.ts` (§7.2). Para yolu arcade emsali: `applyMutationTx` TEK `$transaction`, havuz MAIN, yeni tür `SK_POSITION_OPEN/CLOSE` (economy.service `EconomyMutationKind`e eklenecek), idempotent anahtar `sk-pos-open:<id>` / `sk-pos-close:<id>`; `pozisyondanSatir` + `source: 'SK_TERMINAL'`; kapanışta `kaydiImzala` (anahtar yoksa kapanış YİNE olur, imza alanları null + DTO'da `signature:null`? → önce karar, aşağıda K4).
**Kurulum (bu worktree):** testler `npx dotenv -e ../Server/.env.test -- node ./node_modules/jest/bin/jest.js <dosya>` (`.env.test` bağı izin kuralınca reddedildi). `node_modules` gerçek klasör: paketler `../Server/node_modules`e bağ, `@prisma/client` + `.prisma` YEREL — şema değişince `npx prisma generate` güvenle koşar (paylaşılanı ellemez; S1-a satırındaki hash kanıtı). Mutasyon yardımcısı yoksa: dosyayı kopyala → değiştir → jest `--forceExit` → geri koy (derleme hatası veren mutant jest'i asar, sayılmaz).
**Açık karar noktaları (KARAR 16 — derslerden, Reader'a sorulmaz; S1-b.2 başında):**
- **K1 kesirli kaldıraç ↔ tamsayı gold:** prototip gold'u cent'li düşer (`store.ts:844` `loadBattery`, 1,3× → 1,3 gold); sunucuda gold TAMSAYI eşya (`consumeUserItemByCode`). Yuvarlama yönü (yukarı = oyuncu aleyhine, aşağı = 1,x× bedava) karar ister.
- **K2 Ranked'ın H2O'su sunucuda YOK** (DURUM 09-26 `bar.h2o`: "sunucuda yok"; item yok). Not §9 D2 emsali: gerçek kaynağı olmayan parça yerinde durur, dürüst kapalı ⇒ öneri: Ranked açılışı 409 `RANKED_NOT_OPEN` ("not yet"), Fun açık. Karar dersle yazılmalı.
- **K3 klavye kaynağı:** SK klavyesi M2'ye kadar sunucuda yok; not §3.5 "varsayılan Standard/Paragon deneme". Fun'da hangisi (Standard +0 = 1,0× ya da deneme Paragon +30 = 5,0×) ve deneme süresi kimde tutulur — karar ister. `POSITION_OPEN` (klavye başına tek açık) anahtarı `keyboardRef` olur.
- **K4 anahtar yokken kapanış:** gözcü/manuel kapanış para iadesini imza yüzünden BEKLETMEMELİ ⇒ öneri: kapanış olur, `signature*` null yazılır, DTO `signature:null`, istemci Verify'ı "imzasız" gösterir; anahtar gelince geriye dönük imzalanmaz. Bu bir **SÖZLEŞME DEĞİŞİKLİĞİ** adayıdır (not §4.3 `signature` zorunlu görünüyor) → karar sonrası buraya "SÖZLEŞME DEĞİŞİKLİĞİ" satırı.
**Reader'da:** (1) `SK_TRADE_SIGNING_KEY` — ad + biçim + yol aşağıdaki S1-b.1 satırında; (2) JUP canlı akışı = uyum metni kararı (S1-a satırı).

## 2026-09-27 · M1-D S1-b.1 — `SK_TERMINAL_ENABLED` + Ed25519 imza + `GET /sk/terminal/signing-key` (dal `sk-terminal`)
- **Bayrak:** `SK_TERMINAL_ENABLED` `PHASE_FLAG_SEED`e (açıklama "KAPALI DOĞAR"); `sk.kimlikli.route` → `router.use('/terminal', skModulKapisi(SK_TERMINAL_BAYRAGI), terminalRouter)` (şemsiye `skKapisi` önde). Y1–Y3 (`sk-bayrak-kapisi`) yeni bayrağı kendiliğinden kapsar, yeşil.
- **`sk-terminal/terminal.imza.ts`:** kanon `trade-log` V2 AYNEN, `crypto.sign(null, …)` Ed25519, sürüm `v2-ed25519`; açık anahtar ham 32 bayt base64 (iOS CryptoKit `rawRepresentation`), `keyId` = sha256(ham)[0:16]. Anahtar yoksa / Ed25519 değilse / SPKI düzeni beklenmedikse → "yok": uç **503 `SIGNING_KEY_MISSING`**, `kaydiImzala` aynı hatayı atar, sunucu çökmez, tek hata günlüğü (yalnız dosya adı + sebep). Uydurma anahtar üretilmez.
- **Uç:** `GET /sk/terminal/signing-key` → `{keyId, publicKey, alg:"ed25519"}` · 404 bayrak kapalı · 503 anahtar yok (+@openapi; `failOnErrors` temiz, `/sk` yolu 16 → **17**).
- **Kanıt:** `tests/sk/sk-terminal-imza.test.ts` **6/6** (I1 bayrak kapalı 404 · I2 anahtarsız 503 ×2 + imza reddi · I3 gövde anahtar kümesi, ham 32 bayt, keyId formülü · I4 doğrulanır; pnlNet/reason/exitPrice/costs.total/mode bozulunca ve başka anahtarla düşer · I5 imzalanan metin = V2 kanonu · I6 diskte EC anahtarı ve olmayan dosya → 503) · komşu `sk-bayrak-kapisi` + `sk-uclari` yeşil (3 süit 14 test) · `tsc` src 0 / tests 0.
- **Mutasyon:** kanon yerine `t.id` imzalanır → **2 kırmızı** · anahtar yokken sahte anahtar döner → **2 kırmızı** · Ed25519 tür denetimi sökülür → **yeşil kaldı = eşdeğer mutant** (SPKI 44 bayt/önek denetimi EC anahtarını aynı yerde reddeder; ölçüldü, bilerek bırakıldı).
- **Reader'da — `SK_TRADE_SIGNING_KEY` (değer istenmez, yazılmaz):** biçim PKCS#8 PEM, Ed25519 özel anahtar; yol **`Server/secrets/SK_TRADE_SIGNING_KEY.pem`** (git dışı; başka yol için ortamda `SK_TRADE_SIGNING_KEY_FILE`). Reader kendi terminalinde, `Server/` klasöründe:
  `openssl genpkey -algorithm ed25519 -out secrets/SK_TRADE_SIGNING_KEY.pem && chmod 600 secrets/SK_TRADE_SIGNING_KEY.pem`
  Dosya yokken uç dürüst 503 döner; birleşme + yeniden başlatma sonrası 200.
- **Ölçülemedi:** gerçek Firebase token'la yerel sunucuda deneme yok (ana `Server/` yasak) · iOS CryptoKit doğrulaması bu oturumda koşulmadı (iOS oturumu; sunucu tarafı ham anahtar biçimi testte sabit).

## 2026-09-27 · M1-D S1-a — add-only göç + 10 bps tablo + PositionRules adapter (dal `sk-terminal`, worktree `../Server-terminal`, taban `17ffde24`; Opus 5.5 · High; `sk`ye BİRLEŞMEDİ)
- **Ücret tablosu (KARAR 3 · h.30 · `UCGHJ635`):** `sk.config` › `SK_UCRET_BPS = 10` tablonun yanında; `MARKETS` dört pazar açılış/kapanış 6 → **10 bps** (impact/borrow/slippage prototip değeri, her biri kaynak izi koduyla yorumda: `UC7ST2CV` · `UC280WX8` · `FNZ6PKMD`/`FNJD63KB` · `UCNYBEXR`). **Strike tabloya döndü:** `STRIKE_PAZARI = MARKET_BY_ID.BTC`; `SK_UCRET_BPS` strike.rules'tan yeniden ihraç (ithal yolları aynı).
- **Göç `20260927120000_sk_terminal` (yalnız ekleme, not §3.2):** enum `PositionRules {CH_13, SK_1}` · `SkMode {FUN, RANKED}` · `DeploymentSource + SK_TERMINAL` · `ActiveMissionCloseReason + TRAILING_STOP` · `ActiveMission` 19 boş-olabilir sütun + `rulesVersion NOT NULL DEFAULT 'CH_13'` · indeks `[userId, rulesVersion, status]`, `[symbol, status, rulesVersion]` · tekil `[userId, clientKey]`. `0_baseline`a ayna YOK (tablo eklenmedi; `kurulum-tabani` yalnız CREATE TABLE sayar, zincir baseline + bu göçle şemaya eşit).
- **`sk-terminal/p1x.ts`** (tek dönüşüm yeri: bakiye tamsayı cent `para.rules`tan · pozisyon Dec(36,6) dize · istemciye cent) + **`terminal.adapter.ts`** (SK_1 satırı ↔ `Position`; CH_13 satırı girerse hata; `feeSnapshot` eksikse hata; kaldıraç `size/margin` tek ondalık, `powerMultiplier` yalnız 1.3 istemcisi için tamsayı izdüşüm; `qty`/`deploymentIndex` hangisi büyükse o okunur, öbürü türer — JUP 0,33 $'da fiyatın 6 ondalığı 1,5e-6 göreli hata taşırdı).
- **JUP akışı EKLENMEDİ → JUP OFFLINE (dürüst).** Ölçüldü: Binance `JUPUSDT` canlı (0,334 $, 18:0x). Ama `coin-kapsami.ts` ilan edilen kümeyi (BTC·ETH·SOL) uyum iddiası sayar ve `tests/market/coin-kapsami.test.ts` WS akışı + feragat/landing/site metinlerini bu kümeye kilitler; `jupusdt@trade` eklemek `disclaimer.config.ts:44/97` ("BTC, ETH and SOL prices come from Binance…") hukuki metnini değiştirmeyi ister ⇒ **Reader'da** (aşağıda). O güne dek terminal JUP kartı `feed: offline`, açılış 409 `PRICE_OFFLINE` (not §3.7 "eklenmezse").
- **Paylaşılan Prisma istemcisi KORUNDU:** worktree `node_modules` artık gerçek klasör — her paket `../Server/node_modules`e bağ, YALNIZ `@prisma/client` + `.prisma` yerel kopya. `prisma generate` buraya yazdı; `../Server/node_modules/.prisma/client/{schema.prisma,index.d.ts}` sha önce/sonra aynı (`7176425d…`/`262b2d6e…`), `rulesVersion` orada 0. (Sebep: ana sunucu yeni sütunlu istemciyle yeniden başlarsa dev DB'de sütun yok → her `ActiveMission` sorgusu kırılırdı.) Testler `npx dotenv -e ../Server/.env.test --` ile (`.env.test` bağı izin kuralınca reddedildi; içerik okunmadı).
- **Kanıt:** `prisma migrate diff` (HEAD şeması → yeni şema) çıktısında `DROP` **0** · göç yalnız **test DB**'ye (`cryptohighway_sk_test @ 127.0.0.1:5433`, db-kilidi ✓) `migrate deploy` → uygulandı · DB ↔ şema farkı yalnız eski `idx_useritem_acquisition_earned` (bu işten değil) · `tsc --noEmit` src **0** · tests **0** · `tests/sk/perps.test.ts` **16/16** (prototip 5 + 10 bps vektör dosyası `tests/sk/vektorler/perps-sk1.json`: 4 pazar × 2 yön; BTC 10× @100 liq **90,4085 / 109,5685**, 1 saat düz net **−22,1218 $**; 6 bps'te 90,33 / 109,65 / −14,12) · `tests/sk/sk-terminal-adapter.test.ts` **29/29** (T1 göç add-only · T2 24 gidiş-dönüş 0,01 cent içinde · T3 CH_13 · T4 feeSnapshot · T5 gerçek test DB: SK_1 yaz/oku, varsayılan CH_13, clientKey P2002 · T6 p1x) · komşu koşu `tests/sk + tests/leverage + tests/core + ops/kurulum-tabani + market/coin-kapsami*` **42 süit / 404 test yeşil** · `sk_saf_kural_guard` ✅ 29 dosya · `sk_icerik_guard` ✅ · `sk_tr_parite_guard` ✅ 191/191.
- **Mutasyon (elle, dosyalar geri alındı):** ücret 10→6 → perps **11 kırmızı** · adapter hep `deploymentIndex` → **5 kırmızı** (JUP) · adapter kaldıraç tamsayı → **9 kırmızı**. Kalıcı mutasyon aracı `sk_terminal_mutasyon.py` S1-c'de.
- **Ölçülemedi / yapılmadı:** dev DB'ye (`cryptohighway_sk`) göç YOK (birleşmeden sonra) · 1.3 istemcisinin yeni sütunlu satırı nasıl okuduğu ölçülmedi (add-only; S1-c close-all/harvest testleri) · `kaynak-izi/kayit.json` `UCGHJ635` durumu güncellenmedi (kod kapandı; defter satırı kaynak izi hattının işi, S1-c'de not) · tam süit (490) koşulmadı.
- **Reader'da:** JUP canlı fiyatı = uyum/hukuki metin kararı: `coin-kapsami.ts` `ILAN_EDILEN_COINLER`e `JUP` + `disclaimer.config.ts` EN/TR · `landing.route.ts` · `site.route.ts` · App Store açıklaması aynı turda. "Olur" gelirse akış tek satır (`jupusdt@trade` + `SYMBOL_MAP` `JUPUSDT → jupiter/JUP`).
- **Sıradaki:** S1-b — `/sk/terminal/*` uçlar + servis + `SK_TERMINAL_ENABLED` + Ed25519 imza + `GET /sk/terminal/signing-key` + testler §7.1–2.

## 2026-09-27 · WORKER `.env` YÜKLEMİYORDU — ortam her süreçte İLK import (dal `sk-worker-env`, worktree `../Server-worker-env`; `sk`ye BİRLEŞMEDİ — Reader "birleştir")
- **Kusur (DENETIM-WORKER-ENV-2026-09-27 §B):** `src/server.ts:1` `import './core/config/env'` taşıyordu, `src/workers/run-worker.ts` hiç taşımadı → worker sürecinde `REDIS_URL` boş, `redis.ts:5` localhost:6379'a düştü (26 Eylül'e kadar başka hattın Redis'i, 27'de bootstrap 4/4 başarısız).
- **Yapıldı:** `run-worker.ts` ilk satır `import '../core/config/env'`. Aynı sınıf: `core/config/redis`i doğrudan import eden 6 betik de ortam yükleyiciyle başlar — `scripts/verify-signup.ts` (`npm run verify:signup`), `scripts/prune-guests.ts`, `scripts/audit-underwater-positions.ts`, `scripts/audit-harvested-open-positions.ts`, `src/scripts/unflag-lfa-user.ts` (`npm run unflag`), `src/scripts/liquidate-underwater-positions.ts`. `core/config/env.ts`: logger artık `dotenv.config`tan SONRA `require` ile yüklenir (import olarak üstte dururken hoisting yüzünden logger `.env`deki `LOG_LEVEL`i göremiyordu — API dâhil her süreçte). Kapı: `tests/core/giris-noktasi-env.test.ts` G1 (package.json `dev:*`/`start:*` dosyaları) · G2 (`scripts/` + `src/scripts/` altında Redis import eden her betik) · G3 (env.ts sırası); kabul edilen yükleyiciler `core/config/env` ve `src/scripts/_bootstrap` (aynı `.env`).
- **Kanıt:** yeni test düzeltmesiz **3 kırmızı → 4/4 yeşil** (G1 `run-worker.ts`, G2 6 betik, G3 env.ts tek tek listelendi) · `npx tsc --noEmit -p .` temiz · `tsc -p tsconfig.scripts.json` temiz · `tsc -p tsconfig.tests.json` 0 hata · `NODE_ENV=test npx jest tests/core/giris-noktasi-env.test.ts tests/core/bullmq-baglantisi.test.ts --runInBand` → **2 suite, 11/11 yeşil** (DB yok; kilit için sahte `…/kilit_test` URL'si) · eslint 0 hata (1 uyarı `initializeJobs` unused, önceden vardı).
- **§D ölçümü (Prisma `.env` okur mu?):** OKUMAZ — üretilen istemcide `relativeEnvPaths.rootEnvPath: null`; `node -e "require('@prisma/client')"` sonrası `process.env.DATABASE_URL` **undefined**, kabuk ortamında da yok. Worker'ın 24–26'daki DB bağlantısı nasıl çözüldü: bağlantı tembel (bootstrap sorgu atmaz), ilk sorguda ne olduğu loglardan **ölçülemedi**. Kapsam dışı bırakılan DB-only betikler (seed, cascade, perf…) aynı boşluğu taşır; Prisma ilk sorguda `DATABASE_URL` yoksa açık hata verir, sessiz yanlış hedef yok.
- **Ölçülemedi:** worktree'de `.env` yok, canlı `npm run dev:worker` bu dalda koşulmadı (canlı dev sunucusu `../Server`de); yükleme mekanizması sıralama deneyi (tsx import'ları başa taşır, tsc korur — ikisinde de import > ifade) ve kapı testiyle ölçüldü. Birleşme sonrası `../Server`de `npm run dev` → `[dev:worker] trading workers started` satırı beklenir.

## 2026-09-27 · TEST DB KİLİDİ (orkestra isteği; dev `cryptohighway_sk` 09-26 22:06–23:10 tohumsuz boşaldı, sebep ölçülemedi)
- `tests/utils/test-db-kilidi.ts`: `DATABASE_URL`nin veritabanı ADI `_test` ile bitmiyorsa test DURUR (kırmızı, mesajda yalnız host + db adı, kimlik bilgisi yok — `dbHedefi`). Dört kapı: jest `globalSetup` (`tests/setup/test-db-kilidi.global.ts`) · her worker `setupFiles` (`test-env.ts`) · `test:prepare` / `test:prepare:light` ilk adımı `npm run test:db-kilidi` (`scripts/test-db-kilidi.ts`, migrate reset / truncate ÖNCE) · `databaseReset.ts` (TRUNCATE · tam sıfırlama · resetTestDatabase). İzole koşu adı `chw-test-izole-<pid>_test` oldu. `.env*` içeriği okunmadı/basılmadı.
- **Kanıt:** `tests/ops/test-db-kilidi.test.ts` K1–K7 **4 kırmızı → 7/7 yeşil** · sahte dev URL ile `scripts/test-db-kilidi.ts` çıkış 1, mesaj `'cryptohighway_sk' @ 127.0.0.1 … Test durduruldu` · `.env.test` ile çıkış 0 (`cryptohighway_sk_test @ 127.0.0.1`) · izole koşuda globalSetup satırı görünür · `db-hedefi` süiti yeşil.
- **Ölçülemedi:** boşalmanın sebebi bu oturumda da ölçülemedi; kilit yalnız test/truncate/migrate yolunu kapatır, elle çalıştırılan `prisma migrate reset`i ya da başka bir süreci değil.

## 2026-09-27 · M1-C arcade uçları + h.34 başlangıç paketi (dal `sk-arcade`, worktree `../Server-arcade`; `sk`ye BİRLEŞMEDİ)

**Yapıldı.** Sözleşme `IOS-m1c/DURUM.md` › C5d tablosu birebir; iş ayrı worktree'de (`../Server-arcade`, `node_modules` + `.env.test` sembolik bağ, kardeş worktree deseni). Önce kırmızı (arcade 4/4 · cüzdan 5/9) → yeşil. Bayraklar kapalı doğdu.

| uç | cevap |
|---|---|
| GET `/sk/onboarding/arcade/round` | `{id, market:"BTC", openAt, lockAt, closeAt, roundMs:60000, callLeadMs:12000, entryGold:1, stakes:[10,50,100,500], defaultStake:100, pools:{up,down}, entries, live, myEntryId}` · 404 modül kapalı · 409 ACCOUNT_REQUIRED |
| POST `/sk/onboarding/arcade/entry` `{roundId, side:up\|down, stake}` | 201 `{id, round, side, stake, lockAt, closeAt}` · 400 side/stake · 409 `ROUND_LOCKED` · `ALREADY_IN` · `NO_GOLD` · `NO_FUNDS` · `PRICE_OFFLINE` |
| GET `/sk/onboarding/arcade/entry/:id` | `{status: OPEN\|LOCKED\|SETTLED\|VOID, side, stake, lockAt, closeAt, remainingMs, live}` + OPEN `multiple` · LOCKED `lockPrice, price, multiple, streakDays` · SETTLED/VOID `lockPrice, finalPools, multiple, outcome, winningSide, payout, profit, jackpot, closePrice, streakDays` · 404 ENTRY_NOT_FOUND (başkasınınki dâhil) |

- **Bayrak:** `SK_ARCADE_ENABLED` (kapalı doğar, kullanıcı-bazlı `allowUserIds`), `/onboarding/arcade` yolu `SK_ONBOARDING_ENABLED` şemsiyesinin ALTINDA — ikisi de açık olmalı. Seed: `feature-flag.service.ts`.
- **Tur:** saat hizalı (`nextRound`, 1 dk'lık tur dakikanın başında kilitlenir), bütün gerçek oyuncular arasında PAYLAŞILIR; `callLeadMs` = kilide en az 12 sn kalmış tur çağrılır, azsa sonraki (KARAR 16 · AI Automation S1-a, tam yol `arcade-tur.rules.ts` başlığında). Oyuncunun kilitlenmemiş girişi varsa `round` o turu döner (`myEntryId` dolu). Satır ilk girişte doğar.
- **Havuz yalnız gerçek girişler:** `crowdPools` / `jackpotPools` / `simulatedResults` servise GİRMEZ (A10 kaynak metni denetler); kimse yoksa 0/0 · `entries` 0.
- **Para (h.34):** stake sanal $ → P1X (`sk-cekirdek/para.rules.ts`: **100 P1X = 1 $**), giriş gold'u 1; ikisi TEK transaction (`consumeUserItemByCode` + `applyMutationTx` `sk-arcade-stake:<id>`, kind `SK_ARCADE_STAKE`, source GAMEPLAY, havuz MAIN). Yetmezse gold DÜŞMEZ (A3/A4). Fiyat yoksa giriş alınmaz.
- **Kilit / kapanış:** fiyat `lockAt`/`closeAt` ANININ tiki (`strike.fiyat` — strike ile aynı kaynak, ≤ 5 sn taze), kim ne zaman işlerse işlesin (süreç içi zamanlayıcı `unref` + her okumada tembel `turleriIsle`; tur satırı `FOR UPDATE`, giriş yazımı ile yarışmaz). Kilitte havuz donar, her girişin `multiple`ı son havuzdan; uzlaşma `arcade.rules.settle` birebir (win/loss/refund, `jackpot` = kazanan küçük havuzda); ödeme geçitten bir kez (`sk-arcade-payout:<id>`).
- **VOID:** kilit ya da kapanış anında fiyat ölçülemezse tur VOID, her girişe stake + gold iade (`sk-arcade-refund:<id>`), sonuç uydurulmaz. Gerekçe KARAR 16 · AI Automation S9 (L278, tam yol `arcade.service.ts` başlığı).
- **Seri:** kilitte CH'nin kendi kapısı `recordActivity('EXECUTE')` (tura para koymak oyuncunun O AN verdiği karar; DERSLER KARAR 9(b) "oynamadan seri yok"); `streakDays` = `UserMissionProgress.currentStreak`; misafire CH kuralıyla P1X ödenmez, bağlıya CH'nin günlük seri P1X'i o kapıda iner (tek defter). Ölçülemezse null.
- **h.34 başlangıç paketi (cüzdan):** ilk bağlanmada **10.000 $ = 1.000.000 P1X**, `applyMutation` `sk-starter-pack:<uid>` (kind `SK_STARTER_PACK`, source SYSTEM, havuz MAIN — **aktarım serbest**, kilit yok), ömür boyu bir kez; "Not now" ve misafir VERMEZ; kalıcı hesapta MemoryCore yoksa açılır. `/sk/wallet*` gövdesine `starterPack: {usd, grantedAt|null}` eklendi (grantedAt = geçit kaydının `createdAt`ı). Prototipin gold/H2O/klavye/Master'ı KARAR'da yok → verilmedi.
- **Göç yalnız ekleme** `20260926120000_sk_arcade` (enum `SkArcadeTurDurumu` + `SkArcadeRound` + `SkArcadeEntry`, tekil `(roundId,userId)`), `0_baseline`a ayna. **Yalnız test DB'ye** uygulandı: `migrate status` → `cryptohighway_sk_test @ 127.0.0.1:5433`, `migrate deploy` → "up to date". Dev DB'ye (`cryptohighway_sk`) birleşmeden SONRA. Ekonomi geçidi türlerine `SK_STARTER_PACK · SK_ARCADE_STAKE · SK_ARCADE_PAYOUT · SK_ARCADE_REFUND` eklendi (audit `kind` dizesi).

**Kanıt**
- `tests/sk/sk-arcade.test.ts` **A1–A10 · 10/10** (sözleşme anahtar kümeleri alan alan; kırmızı → yeşil) · `tests/sk/sk-cuzdan.test.ts` **C1–C10 · 9/9** (C10 h.34, 5 kırmızı → yeşil).
- **Mutasyon** `tools/nobet/sk_arcade_mutasyon.py`: **17/17 kırmızı, her biri kendi testini** (M1 kilit fiyatı okuma anının · M2 kapanış · M3 tohum kalabalığı · M4 `crowdPools` ithali · M5/M6 fiyatsızken yer tutucu · M7 VOID'de gold iadesiz · M8 stake düşülmez · M9 gold düşülmez · M10 bayrak sökülür · M11 fiyatsız giriş · M12 çağrı eşiği · M13 1 P1X = 1 $ · M14 seri uydurma · W1 Not now paket · W2 paket her bağlamada · W3 paket 1.000 $), kontrol yeşil. Bilinçli dışarıda: "ödeme bir kez" durum geçişi + `FOR UPDATE` ile yapısal, tek satırlık mutasyonla açılamadı. Karne `tools/nobet/sk-arcade-mutasyon-karnesi.txt`.
- İzole DB (`scripts/test-izole.sh`): `tests/sk` + `tests/core` + `tests/configuration` + `tests/ops/kurulum-tabani` → **34 süit · 252 test yeşil (A2b eklenmeden önce; iki süit sonra 10/10 + 9/9 yeniden yeşil)**.
- `tsc --noEmit` src 0 · tests 0 · `sk_saf_kural_guard` temiz (29 dosya) · eslint değişen dosyalar 0 hata (2 eski uyarı) · OpenAPI `failOnErrors` temiz, `/sk` yolu 13 → **16** · ad taraması 0 (şemadaki tek isabet "ölçüm uzayı", eski satır).
- **Ölçülemedi / yapılmadı:** tam süit (490) koşulmadı (4 GB heap OOM kaydı) · uçlar gerçek token'la yerel sunucuda denenmedi (ana `Server/` yasak, sim yasak) · iOS DTO'su ile otomatik çapraz denetim yok: `CHW_IOS_KOK` → `IOS` klonu (`sk`) arcade servisini henüz taşımıyor (sk-m1c'de), sözleşme testte tablo olarak yazılı · `sk`ye birleştirme YOK (orkestra) · Prisma istemcisi kardeş desen gereği paylaşılan `../Server/node_modules`e üretildi (yalnız ekleme; canlı sunucu yeniden başlatılmadı).

**iOS'a (IOS-m1c › C5d'nin devamı):** uç hazır; `SKArcadeServisi` DTO'ları tabloyla birebir. `round.live=false` → tuşlar bekler; `entry` 409 kodları `SKArcadeHatasi.sinifla` ile eşleşir; VOID'de `outcome:"refund"`, `payout=stake` (kart "iade" der). Bayrağı yerelde açmak: `SK_ARCADE_ENABLED` (+ şemsiyeler) `allowUserIds` — dev DB'ye göç birleşmeden sonra.
## 2026-09-26 · `sk-m1c` (worktree `../Server-m1c`) · uyanışa bağlı ⓘ sayfaları BUGÜNE uydu (orkestra denetimi 2 · madde 4)
- **Kural** (AI Automation S9 L238 · L244, tam yol `icerik/ders-kararlari/ai-automation.md` › S9): oyuncuya yalnız bugün gerçek olan yazılır; kurulmamış tasarım cümlesi **"Design, not in the game yet:" / "Tasarım, henüz oyunda değil:"** ile işaretlenir, silinmez (dizi boyu korunur, TR parite P1). `bar.gold` ⓘ'si "Starter pack 300 gold" diyordu; `sk.config.ts starterPack` hiçbir uçta verilmiyor (`cuzdan.service.ts` başlığı).
- **Değişen sayfalar (EN `dogruluk.mjs` düzeltmesi + TR elle, 16):** `landing.prototype` (başlık "Live data · Virtual $"; tarayıcı/prototip iddiaları → oyun sunucusu, OFFLINE kuralı) · `landing.keyboard` (forge/kademe tasarım işaretli; bugün Standard +0 + deneme Paragon 5.0x) · `landing.price` (Binance akışı sunucuda, 15 sn bayatlık, 500 ms örnekleme) · `landing.ai` (yazılı satırlar, model yok) · `strike.offer` (nasil[4]: Apple/Google hesap bağlama) · `strike.trial` (30 dk deneme tasarım işaretli; ödünç yalnız bu strike) · `strike.leaderboard` (günlük kesim/H2O ödülü tasarım işaretli) · `bar.usd` · `bar.gold` (paket yok; kaynaklar bugün/tasarım ayrıldı; pil ücreti tasarım) · `bar.h2o` (sunucuda yok) · `bar.standard` (forge tasarım; Standard +0 sabit) · `bar.streak` · `wallet.connect` (yeniden: Apple · Google, misafir hesap aynı kalır, paket/cüzdan/passkey yok; başlık iOS sheet ile aynı) · `wallet.handle` · `arcade.round` · `arcade.pool` (uç yok).
- **Kanıt:** `node tools/sk-icerik/cikar.mjs --denetle` fark 0 · bayat düzeltme 0 (`duzeltilenAlan` 15 → 54) · `sk_icerik_guard` ✅ · `sk_tr_parite_guard` ✅ 191/191 (sığma mandalı aşılmadı) · jest `tests/sk/uyanis-bilgi-dogrulugu.test.ts` (YENİ: U1 yasak iddia EN+TR · U2 gold sayıları `STRIKE_GOLD`tan · U3 kurulmamış modülün "IN THIS GAME" satırı · U4 wallet.connect iki kapı) + `strike-bilgi-dogrulugu` + `kaynak-izi` = 3 suite / 82 test yeşil (`./node_modules/.bin/jest`, worktree'de `node_modules` → `../Server/node_modules` symlink, gitignore'da).
- **Ölçülmeyen:** `sk_tr_parite` sığma listesi bu turda değişmedi (6); Server nöbet filosunun tamamı koşulmadı (yalnız içerik nöbetleri + 3 jest suite). iOS aynası: `IOS-m1c` `tools/sk-bilgi/ayna.py` artık sunucu köprüsünü okur (`SK_SUNUCU_WORKTREE=Server-m1c`).
## DEVİR — 2026-09-27 · IAP oturumu (dal `sk-iap`, Fable 5.1 · High; bağlam %40, oturum KAPANIYOR)
**Bitti:** d2 (transient → 503 + `validation_transient` defteri + bildirim + yeniden sorma işi) + GEREK-1378 kapısı (C1.12) — tek commit `81901d31`, `origin/sk-iap` itildi (pre-push kapıları geçti), ağaç temiz (0 dosya). **Kanıt:** 23 yeni test yeşil · komşu 72 suite/652 test yeşil · `tsc` 0; kırmızı 2 suite yalnız worktree CA eksiği (ana `Server/`de var). **Yarım kalan: YOK.** **Ölçülemedi:** gerçek sandbox'ta 503 yolu (ana sunucu eski kodla koşuyor). **Sıradaki oturumun ilk adımı:** orkestra `sk-iap → sk` (taban `2eb6c354`; `sk-arcade` ile çakışma kontrolü) → yerel sunucu yeniden başlar → TF sandbox denemesinde `Server/src/logs/`'ta `purchase.validation.transient` / `purchase.pending.*` satırları okunur. Worktree kurulumu: `node_modules` → `../Server/node_modules` symlink, `.env.test` ana klasörden kopya (okunmadı), `secrets/apple-root-ca` kopyası izin kuralıyla engellendi. Yeni alt adım YOK.

## 2026-09-27 · IAP d2 + GEREK-1378 kapısı (dal `sk-iap`, worktree `../Server-iap`, taban `2eb6c354` = sk; Fable 5.1 · High; DERSLER KARAR 19b; teşhis `wf_6217c4df-57c`)
**Kusur:** Apple 5xx/ağ hatasında adaptör 4 kez deniyor (doğru), sonra `success:false` ve `purchase.service` bunu "geçersiz makbuz" ile AYNI **400**'e çeviriyordu; anahtar dosyası okunamayınca (`generateJWT` try dışında, apple.adapter.ts:199) genel 500. İki hâlde de ödenmiş işlemin sunucuda tek satırı yoktu.
**Yapılan:**
- **Adaptör (`apple.adapter.ts`):** `generateJWT` try içine; `IValidationResult.transient` (`store-provider.interfaces.ts`): SONUÇSUZ (5xx · 5000001 · 429 · ağ ECONNRESET/ETIMEDOUT/ECONNABORTED/ENOTFOUND/EAI_AGAIN · 401/403 bizim anahtar · cevap yok · ENOENT → `APPLE_KEY_UNREADABLE`) ↔ HÜKÜM (404 iki ortamda · imza `VerificationException`). Yeniden deneme sınırı ve aralığı aynen (4 deneme · 150 ms · 2ⁿ).
- **Ayrı hata yolu (`features/purchase/bekleyen-teslim.ts`):** `transient` ⇒ `PurchaseIncident` **`stage='validation_transient'`** (aynı işlem için TEK açık satır; `payloadJson` = komut + `denemeler` + `ilkAt/sonAt` + `sonHata` + `sonKaynak istemci|is`) + **503** `PURCHASE_VALIDATION_UNAVAILABLE` / `SUBSCRIPTION_PURCHASE_VALIDATION_UNAVAILABLE` (iOS 409 dışını finish etmez → işlem StoreKit kuyruğunda yaşar) + **bildirim** ilk kayıtta (`purchase_delivery_pending`, SYSTEM; şablon `notification-templates.data.ts` EN+TR, sayı yok). Teslim yazılınca (`purchase.service` yeni satır · idempotent · yarış kazananı; `subscription-purchase.service` başarı) açık satır `resolvedAt` + `resolutionNote delivered:<id>`.
- **Yeniden sorma işi (`jobs/bekleyen-teslim.job.ts`, cron `*/10` UTC, `olcumlu('purchase.pending')`):** açık satırları yaşına göre (5 dk · 2^(n-1), tavan 6 sa; tur 50) oyuncunun kimliğiyle (`setSecureContext`) AYNI teslim yolundan geçirir: teslim → kapanır · 503 → deneme artar · 409 → teslim var, kapanır · 4xx → `bitti:'kalici_hata'` AÇIK kalır · 8 deneme → `bitti:'tukendi'` AÇIK kalır + `purchase.pending.exhausted` hata günlüğü. `/admin/kpi` açık-borç panosu stage'i kendiliğinden sayar.
- **Mock (`mock.adapter.ts`):** `transient:<k>` → sonuçsuz, transactionId `mock_tx:<k>` (sonra `tx:<k>` aynı işlem).
- **GEREK-1378 kapısı (`storefront-guard.ts` C1.12):** kapı-doğrulamanın (2026-08-25) "KAPISIZ KALAN DİLİM" dediği pack→sezon yönü: `__premium_pass` ile biten AKTİF paketi hiçbir `SeasonDefinition.premiumPackKey` göstermiyorsa **YANLIŞ_SATIŞ + blockedPackKeys/ProductIds** (ödeme ÖNCESİ 410); ENDED sezonun paketi yetim değil (C1.6b'nin işi). **Defter notu:** `anayasa.json` (`mevcutKapi: YOK`) ve `kapi-dogrulama.json` (KISMEN) tarihli 1.3 defterleridir, yeniden yazılmadı; kimlik testte YALNIZ nesirde anılır (`anayasa_kapi_kaydi_guard` KAYIT_ESAS 6 aynen; `kapi_tanimi_kapisi` çelişki sayımı büyümez — kayda "kapı var" yazmak KISMEN hükmüyle çelişki üretirdi, 2026-09-21 emsali).
**Kanıt (`.env.test` · `cryptohighway_sk_test`, `test:prepare:light`):** yeni `tests/store-provider/apple-gecici-hata.test.ts` **9/9** (ENOENT → transient + Apple'a 0 çağrı · 5xx 4 çağrı · 5000001 · ECONNRESET · 429 · 401 tek çağrı · 404 iki uç 2 çağrı transient:false · imza hükmü · karşı iddia başarı yolu) · yeni `tests/purchase/bekleyen-teslim.test.ts` **11/11** (503+kod · tek satır/denemeler 2/bildirim tekrarlanmaz · düzelince 200 + kapanış · karşı iddia invalid → 400 kayıt yok · şablon EN+TR · merdiven · vadesi gelmeyen · iş teslim eder · yine geçici `is` · tükenme AÇIK · kalıcı hüküm AÇIK) · `storefront-guard.test.ts` C1.12 **+3** (yetim → YANLIŞ_SATIŞ + D1 · sezon gösteriyorsa susar · pasif yetim susar). Komşu koşu: `tests/{purchase,store-provider,subscription,seed,notification,faz3} + faz1/pack-purchase` → **72 suite yeşil, 652 test**; kırmızı 2 suite = `apple-iki-ortam` + `apple-jws-butunlugu` — **worktree'de Apple Root CA yok** (`secrets/apple-root-ca` kopyası izin kuralıyla engellendi; ana `Server/`de var; 2026-09-26 kaydıyla aynı, ilgisiz). `tsc --noEmit` 0. Lint: adaptörde `any` tabanı aşılmadı (yeni sınıflandırıcı `unknown`).
**ÖLÇÜLEMEDİ:** gerçek Apple sandbox'a karşı 503 yolu (yerel sunucu ana `Server/`de eski kodla koşuyor; bu dal birleşip yeniden başlayınca ölçülür). Bildirimin cihaza varışı (push hattı) sınanmadı — `sendNotification` çağrısı spy ile ölçüldü.
**Sıradaki:** orkestra `sk`ye birleştirir → yerel sunucu yeniden başlar → Reader TF sandbox denemesi (iOS-iap DURUM'daki iki senaryo).

## 2026-09-26 · `sk-bilgi` → `sk` (Reader "olur, ilerle"; orkestra birleştirdi, ff)
- `9d55513e` **strike ⓘ koda uydu (EN+TR):** `tools/sk-icerik/dogruluk.mjs` (beklenen prototip metniyle düzeltme; bayat düzeltme = İ1 kırmızı) — strike.costs/result/leaderboard/offer/trial/pnl: hediye maliyet, bot, "this minute", "this browser" kalktı; ücret/pencere/süre sayıları `strike.rules`'tan. `tests/sk/strike-bilgi-dogrulugu.test.ts` 16 kırmızı → 17 yeşil; `sk_icerik_guard` + `sk_tr_parite_guard` yeşil. Ders: `../icerik/ders-kararlari/strategic-marketing.md` S9 + `ai-automation.md` S9.
- `2dc6d76f` **USER_CREATED var olmayan kullanıcı:** `handleUserCreated` null'u "misafir değil" sayıp UserRewardCampaign yazıyordu (`UserRewardCampaign_userId_fkey`) → `UnrecoverableError USER_NOT_FOUND`, yazım yok, yeniden deneme yok. `tests/reward/olmayan-kullanici-olayi.test.ts` kırmızı (P2003) → yeşil.
- `d9c1aa6b` **BullMQ bağlantısı:** REDIS_HOST yoksa REDIS_URL'den (host·port·parola·db·TLS), varsa aynen; `NODE_ENV=test` → Redis db 15 (`BULLMQ_TEST_DB`); `redisOptions` kullanan 3 yer düzeldi; kapı B6. `tests/core/bullmq-baglantisi.test.ts` 5 kırmızı → 7 yeşil; komşu 124 suite/1.082 test yeşil; koşu öncesi/sonrası 6379'da yeni `bull:` anahtarı 0 (6379'daki eski işlere DOKUNULMADI). `apple-iki-ortam`/`apple-jws-butunlugu` worktree'de kırmızı = Apple Root CA `secrets/`te (ana klasörde var), ilgisiz.
- **TR denetimi (dosya değişmedi):** sayı/artık/olumsuzluk kayması 0; EN kaynaklı prototip iddiaları ("this browser" 43 · uydurma oyuncu 15 · presenter 13 · world seed 4 · Web Worker 2 · gifted-costs 2) modül 2.0'da bağlandıkça `dogruluk.mjs` ile · `terminal.costs` %0,06 ↔ KARAR 3 %0,1 (M1-D, `UCGHJ635`) · `agent.panel` "craft/play" → Fun/Ranked.
- ⏸ iOS ayna (`python3 tools/sk-bilgi/ayna.py --yaz`) + `strike.costs` ⓘ'sinin `SKUyanisStrikeSahnesi` ücret satırına bağlanması → sıradaki M1-C iOS oturumu (sk-m1c). M9 notu: üretimde REDIS_HOST ≠ REDIS_URL ise analytics kuyruğu bölünür — o gün tek Redis.
- **Yerel başlatma satırı (2026-09-26):** `STORE_PROVIDER_REAL=1 APPLE_IAP=sandbox BINANCE_WS_ENABLED=true HOST=0.0.0.0 npm run dev` (TF sandbox satın alma gerçek Apple doğrulamasıyla; mock FAIL-CLOSED gerçek makbuzu reddeder). Apple IAP anahtarı `secrets/AuthKey_<KEYID>.p8` (ASC `SubscriptionKey_…` adıyla indirir → yeniden adlandır).

## 2026-09-25 · ORKESTRA GİRDİLERİ — sonraki Server oturumu / taşlar (kod yok, yalnız defter)
Kaynak: `../DERSLER.md` › "KAYNAK İZİ · karara aykırı kod". Kapanan satır `[x]` + commit.
- **Sonraki Server oturumu (ilk iş)** · [x] **storefrontGuard `[ÖLÜ_BUTON]`:** `season_launch_1` ACTIVE ve pencere açık ama `active=false` → Highway Pass yerel DB'de görünmüyor (alt navigatör oturumunun sunucu günlüğü, 2026-09-25 01:3x). Önce ölç (tohum mu, kural mı), sonra düzelt; nöbet ya da test ile kanıtla.
  **⏸ Ölçüldü, düzeltme izin bekliyor (2026-09-25, strike oturumu).** Yerel `cryptohighway_sk` (salt okuma, Prisma): `season_launch_1` status ACTIVE · `active=false` · pencere 2026-09-23 03:00 → 10-23 03:00 · `premiumPackKey` `season_launch_1__premium_pass` (paket `active=false`); `season_2`/`season_3` SCHEDULED, `active=false`, paketleri pasif. **Teşhis: ne tohum hatası ne kural hatası** — `scripts/seed-season.ts` sezonu bilerek KARANLIK doğurur (`active:false`, açılış ayrı karar), rollover job pencere gelince yalnız `status`u ACTIVE yapar; kalkanın C1.7-B kuralı tam bu hâl için yazıldı ve doğru yanıyor. Eksik adım = **açılış runbook'u** (`scripts/open-season-2.ts`, kalkanın çifti; `SEASON_CODE=season_launch_1`). Bu oturumda ön kontrol (yazmayan hâli) bile izin sınıflandırıcısınca durduruldu ("Modify Shared Resources") → koşulmadı, sonuç ÖLÇÜLEMEDİ. Premium paketin de açılması gerekip gerekmediği ön kontrolün çıktısına bağlı.
  **Ön kontrol koştu (Reader "olur, yalnız yerel", 2026-09-25):** betik süreç içi yerel kapının arkasında koşturuldu (`inet_server_port()`/`current_database()` → `127.0.0.1:5433/cryptohighway_sk`, değilse çıkış 3). Betiğin tek yazması `seasonDefinition.update({active:true})`; `api.cryptohighway.app` yalnız basılan ipucu satırı. Sonuç **AÇILMADI — hiçbir şey yazılmadı**: ödül şeridi OK (FREE 50/50 · PREMIUM 50/50) · takvim OK · **EKSİK premium satılabilir** (`season_launch_1__premium_pass` `active=false`; Apple ürünü `hpremium.s1` StoreProduct ACTIVE, NON_CONSUMABLE, 4,99 $) · EKSİK açılış bayrağı. Paketi açmak ücretli bir satışı açmaktır ⇒ onaylanan betiğin dışı, **⏸ Reader'da** (araç: `scripts/activate-t0-packs.ts`, aynı yerel kapıyla).
  **✅ KAPANDI (2026-09-25, premium paket oturumu; karar AI Automation › "Build An AI E-Commerce Store With Me" [1290–1440 sn], ORKESTRA 15:4x):** `scripts/open-season-2.ts` → mantık `open-season-2.core.ts`e taşındı; **paket adımı** eklendi (aynı ön kontrol + `ALLOW_WRITE` kapısı): paket ve sezon **tek `$transaction`**da birlikte açılır, bir EKSİK varken hiçbiri açılmaz; fiyat alanı yazılmaz, paket ≠ SKU ≠ katalog fiyatıysa açmaz; ENDED sezonun paketi açılmaz (activate-t0-packs kuralı). **Yerel kapı betiğin içinde** (SQL: loopback + 5433 + `cryptohighway_sk`, değilse çıkış 3). Yerel koşum: ön kontrol EKSİK 0 (ödül şeridi OK · sezon ACTIVE OK · paket AÇILACAK $4.99 = SKU = katalog · takvim OK · bayrak AÇILACAK) → `ALLOW_WRITE=1` → `PackDefinition{season_launch_1__premium_pass}.active=true · SeasonDefinition{season_launch_1}.active=true` → kalkan **season_launch_1 ihlali 0, yerel toplam ihlal 0**; tekrar koşum `ZATEN_ACIK`. Nöbet `tests/scripts/sezon-acilisi.test.ts` 8/8 (kapı reddi · ön kontrol yazmaz · birlikte açılış + fiyat aynı + bağımsız kalkan 0 · yarım açılış yok ×3); mutasyon (paket açılmaz) → 1 kırmızı. ⚠ Yalnız yerel DB; üretim DB'si yazılmadı. Çalışan bir API süreci kalkanı boot'ta + 15 dk cron'la yeniden okur.
  **iOS · TestFlight sandbox satın alma — ölçüm (kod yok, 2026-09-25):** iOS kodunda değişiklik GEREKMİYOR. (1) TF build'i yalnız yerel ağ API'sine bakar (`testflight.sh` prod'u reddeder); son yüklü **2.0 (2004)** → `http://192.168.1.101:3000`, Mac'in IP'si bugün hâlâ .101 (ölçüldü) ⇒ yeni build gerekmez. (2) Akış: HighwayPassView → `GET /purchases/packs/catalog` → `Product.products(for:)` (`hpremium.s1`) → CTA `premiumPurchasable` (sunucu: arşiv değil + premiumPackKey + `!isPackBlocked`) → Packs → `IAPManager.purchase` → `POST /purchases {PACK, APPLE, transactionId}` → premium grant. Misafir satın alamaz ⇒ tester kalıcı hesapla girer. (3) Sunucu sandbox'ı kodda destekler (`APPLE_IAP`, ortam geri düşüşü, `isTest=true`); `.env`/`secrets/` (APPLE_ISSUER_ID · APPLE_KEY_ID · APPLE_IAP · .p8 · Apple Root CA G2/G3) okuması izinle kapalı ⇒ **ÖLÇÜLEMEDİ**. (4) `.storekit` dosyası var (`hpremium.s1` NonConsumable 4,99) ama scheme'e bağlı değil — yalnız simülatör için. (5) SK Pro rayında HIGHWAY PASS çipi; iki kabuktan erişilir. (6) ASC'de `hpremium.s1` durumu ve Paid Apps sözleşmesi **ÖLÇÜLEMEDİ** (`M0/asc/asc-oku.cjs` IAP okumuyor). **Denemeden önce gereken:** yerel API LAN'da açık (`HOST=0.0.0.0 npm run dev`; bugün 192.168.1.101:3000 → 000) · sunucunun Apple ayarları var · ASC ürünü en az Ready to Submit · telefonda yerel ağ izni + kalıcı hesap.
- **M1-D** · [ ] `UCGHJ635` CH kaldıraçlı açma/kapama ücreti kodda 0 → h.30 (%0,1, tek kural seti) · `activeMission.service.ts:52`, `deployment.service.ts:33` (mimari notu M1-D başında Max). · [ ] `FK6JTC1W` feed yokken sabit fiyat (BTC 50000, SOL 150) → OFFLINE · `grid-feed.service.ts:23`.
- **M1-E** · [ ] `EKAM5E4B` "simulation/simulated" oyuncu metni → canlı dil · `tp-sl.band.ts:228,238`. · [ ] `EOHH573Y` vendor likiditesi sistem derinliği → h.50 · `vendor-liquidity.config.ts:75` (+ `caravan_trader` botu ve saatlik stok işi sökülür, M1-E/M3).
- **M3** · [ ] `EP9TJWWG` `launchpad.rules.ts:64,72`, `arena.rules.ts:86` üretilmiş kalabalık → gerçek oyuncular / dürüst boş hâl · [ ] `EKT800A0` `manip-market.rules.ts:41,200`, `manip.icerik.json:37` sKEYS çapası + 12 kademeli sentetik defter → h.42.

## 2026-09-25 · İlk açılış uyarısı 2.0 metni (Reader "olur")

**Yapıldı** (commit `1b09e0fb`). `disclaimer.config.ts` EN+TR = `IOS-m1c/DURUM.md` › U taslağı + orkestranın iki ders düzeltmesi ("Fake money" → "Virtual money" · "follow real exchange rules" → "the game's published rules, modeled on real exchange rules; … (Source Trace)"). Program karşılaştırması: taslak ↔ kod her iki dilde 14/14 satır, fark YALNIZ bu ikisi. Başlık "Live Data · Virtual $" / "Canlı Veri · Sanal $". **`POLICY_VERSION` 4 → 5** (kabul edilen metin değişti ⇒ modal yeniden açılır; gizlilik/şartlar hash'i aynı, `LAST_UPDATED` 09-25 nöbet gereği).
- `/honest` aynı gerçeğe çekildi (kilitli eşleşme `site-honest`): "simulated balances" → "virtual balances", "P1X" → "virtual $" (EN+TR, 4 satır; cümle/blok sayısı aynı). Hüküm tablosu yeni metne göre; kural aynı (TIER_GRANTS p1x '0').
- Yeni nöbet `disclaimer-locale` › "2.0 METNİ": iki düzeltme + P1X yok + "simüle" yalnız olumsuz cümlede. Mutasyon 3/3 kırmızı (sahte para · mutlak iddia · P1X geri), kontrol yeşil.
- **Kanıt:** `tests/app` 275/277; kalan 2 `apple-hazirlik` — worktree'de `secrets/apple-root-ca` yok (git dışı, kopyalanmadı); ana ağaçta aynı süit 9/9. tsc src+tests 0 · ad taraması 0.
- **Kapsam dışı, dokunulmadı:** `tradingFooter` ("Simulated prices…"), `priceTag` 'Simulated', `currencySymbol/currencyName` 'P1X' (onaylı metinde yok; canlı dil artığı → M1-E) · `/`'daki "positions are simulated" satırı (site.route 57/94, M1-E).
- **iOS:** `DisclaimerViewModel.fallback/fallbackTR` bu metne aynı gün → sonraki M1-C oturumu.

## 2026-09-25 · M1-C strike ucu — canlı BTC, ücret affı YOK, gerçek alan (kapalı doğdu)

**Yapıldı** (commit `65e64b6b`, dal `sk-strike` → `sk` fast-forward; iş ayrı worktree `../Server-strike`te, dev sunucu bu ağaçtan koştuğu için). Sözleşme: `IOS-m1c/DURUM.md` › C4c.

| uç | ne yapar |
|---|---|
| POST `/sk/onboarding/strike` `{side: long\|short}` | canlı BTC tikinden (`market:ticks:BTC:1s`, ≤ 5 sn taze) 5× · 1.000 sanal $ · 15 sn pozisyon; cevap `{strikeId, openedAt, endsAt, entryPrice, markAtOpen, margin, leverage, size, openFee, feeBps:10, waived:false}` · fiyat yok/bayat → **409 `PRICE_OFFLINE`** · açık strike varken → 409 `STRIKE_OPEN` · "revenge" = aynı uç |
| GET `/sk/onboarding/strike/:id` | OPEN: `{live, price, pnlNet, pnlPct, remainingMs}` — tik bayatsa `live:false`, sayılar `null` · süre dolduysa **`endsAt` anının fiyatıyla** kapatır, sonucu döner |
| POST `/sk/onboarding/strike/:id/close` | `{pnlNet, pnlPct, won, gold, gross, costs, movePct, breakEvenMovePct, field}`; tekrar çağrı aynı sonuç · fiyatsız → 409, strike açık kalır |

- **Ücret affı YOK** (orkestra KARARI; `DERSLER.md` KARAR 3 + 10, plan h.30): %0,1 **her dolumda**; prototipin `waived:true`su kalktı. KARAR 10 gereği sonuç brüt → maliyet → net + başa baş hareketi + BTC'nin gerçek hareketiyle döner. Ölçü: 5.000 $ pozisyonda düz fiyatta net ≈ −10,5 $ (ücret 2 × 5 $ + kayma); başa baş ≈ %0,21 hareket.
- ⚠ `MARKETS` (sk.config) hâlâ 6 bps (prototipin Jupiter Perps değeri). Strike kendi pazarını `SK_UCRET_BPS=10` ile kurar (`strike.rules.ts` başlığı); genel tablo h.30'a M1-D'de (`UCGHJ635`) geçer, o gün strike tabloya döner.
- **Gold:** yalnız hesabın İLK sonuçlanan strike'ı, CH ekonomi geçidi `applyMutationTx` (`MINIGAME_REWARD`/`GAMEPLAY`, anahtar `sk-first-strike:<uid>`). Sayılar prototip önerisi 50 kazanç / 25 kayıp — **KARAR 4** tablosu gelince oradan.
- **Alan:** öteki GERÇEK hesapların son 24 saatteki sonuçlanmış strike'ları (oyuncu başına en iyisi, ilk 3 `username` ile); kimse yoksa `strikers:0, percentile:null, top:[]`. Prototipin tohumdan üretilen kalabalığı taşınmadı.
- **VOID:** `endsAt` anında fiyat ölçülemediyse sonuç uydurulmaz, gold yok; sonraki strike ilk gold'u alır. **Tek açık strike** veritabanının kısmi tekil indeksiyle (`SkStrike_one_open_per_user`).
- Süre dolumu: süreç içi zamanlayıcı (`unref`, testte kurulmaz) + ilk okumada tembel kapanış — ikisi de aynı `endsAt` fiyatını kullanır.
- **Göç yalnız ekleme** `20260925120000_sk_strike` (enum `SkStrikeDurum` + `SkStrike`, `User`a CASCADE). Yerel `cryptohighway_sk`e `migrate deploy`; önce/sonra `migrate status` → `127.0.0.1:5433`.
- **`0_baseline`a SkWallet + SkOnboarding + SkStrike eklendi:** `tests/ops/kurulum-tabani.test.ts` `e5bd06cc`'den beri KIRMIZIYDI (cüzdan tabloları tabana yazılmamıştı; önceki oturumun komşu listesinde yoktu). Nöbetin ad okuyucusu `IF NOT EXISTS`li indeks adını düşürüyordu → düzeltildi.

**Kanıt**
- `tests/sk/sk-strike.test.ts` **7/7** (S1–S11). HTTP testleri canlı `market:ticks:BTC:1s`e YAZMAZ (yerel sunucu aynı Redis'i okur): `jest.mock` okuyucuyu süreç başına test anahtarına yönlendirir, anahtar 120 sn TTL'li ve silinir.
- **Mutasyon** `tools/nobet/sk_strike_mutasyon.py` **10/10 kırmızı, her biri kendi testini** (M1 af geri · M2 6 bps · M3 50.000 yer tutucu · M4 dolum okuma anında · M5 gold her strike'a · M6 alan kendini sayar · M7 modül bayrağı sökülür · M8 tazelik sınırı · M9 VOID yerine açılış fiyatı · M10 fiyatsız manuel kapanış), kontrol yeşil. Karne `tools/nobet/sk-strike-mutasyon-karnesi.txt`. Bilinçli dışarıda: servisteki "açık strike" ön denetimi sökülse de yeşil kalır — asıl kapı DB indeksi.
- İzole DB, 37 süit (`tests/sk` 13 + `tests/core` 13 + FK'sız tablo · veri taşınabilirliği ×2 · okunmayan alan · kurulum tabanı · nakit-gold rayı · köken ×3 · streak fasadı · saklama metni): **244/244 yeşil** (kurulum tabanı düzeltmeden sonra 7/7).
- `tsc --noEmit` src 0 · tests 0 · `sk_saf_kural_guard` temiz (27 dosya) · OpenAPI `failOnErrors` 11 `/sk` yolu · ad taraması 0.
- **Ölçülemedi / yapılmadı:** tam süit (476+) koşulmadı (4 GB heap OOM kaydı) · uçlar gerçek token'la yerel sunucuda denenmedi (gerçek token = üretim Firebase'ine anonim hesap) · bayrak KAPALI kaldı.

**⚠ YEREL SUNUCU DÜŞTÜ — bu oturumun yan etkisi (12:35'ten beri).** `sk`ye fast-forward (`e9e05344`) dev sunucunun `ts-node-dev --respawn` API çocuğunu yeniden başlattı; açılış günlüğü 12:36 ve 12:39'da StoreProvider satırına kadar geliyor, sonra çocuk ölüyor, `127.0.0.1:3000/sk/time` → **000**. Worker çocuğu ayakta. Ölçülen: ağaç temiz · `tsc --noEmit` 0 · `app` modülü hem `-T` hem tip denetimli ts-node ile hatasız yükleniyor ⇒ kod açılışı kırmıyor; çöküş mesajı yalnız Reader'ın tty'sinde (s006) — **sebep ÖLÇÜLEMEDİ**. Yapılan tek müdahale: 12:40'ta `touch src/server.ts` (içerik aynı; ts-node-dev'in kendi respawn'ı) → 12:39'daki gibi yine düştü; ikinci kez denenmedi. Süreç öldürülmedi. Yeni göç yerel DB'de uygulanmış (`migrate status` güncel). **Geri getirme Reader'da:** s006 terminalinde Ctrl+C → `HOST=0.0.0.0 npm run dev`; ekranda çıkan hata DURUM'a yazılır. **→ 13:06'da KENDİLİĞİNDEN DÖNDÜ:** uyarı metni FF'i (`9be16603`) ts-node-dev respawn'ını tetikledi, çocuk bu kez ayakta; `/sk/time` 200 · `/app-disclaimer` EN/TR yeni başlık + `policyVersion` 5. 12:35–13:06 çöküşünün sebebi ÖLÇÜLEMEDİ (tty'de kaldı).

**Ek (aynı gün, sıralama sahnesi):** `field.playersLive` = şu an bağlı oyuncu sayısı, WS sunucusunun çevrimiçi kümesinden (`ws:online_users`, SCARD); okunamazsa `null`. Prototip bu sayıyı `DEMO.field.playersLive` sabitinden, sahnedeki sohbet satırını `makeHandle` + hazır cümleden uyduruyordu — sohbet satırı sunucuya TAŞINMADI (gerçek sohbet yoksa satır yok). Test S12 (anahtar `wssOnline.ts` ile kaynaktan eşit · hata → null · test kümesinde 3 üye → 3); mutasyon M11 (sabit sayı) eklendi ⇒ sınav **11/11 kırmızı**, kontrol yeşil.

**iOS'a (IOS-m1c › C4c'nin devamı):** `servisVar` → `/sk/bootstrap` `SK_ONBOARDING_ENABLED`; `strike-live` GET'i 250–500 ms'de yoklar (sunucu tik aralığı 500 ms); `live:false` → OFFLINE; `strike-result` KARAR 10 dökümünü (gross · costs · net · breakEvenMovePct · movePct) çizer; `field.strikers == 0` → dürüst boş hâl.

## 2026-09-25 · KAYNAK İZİ sunucu yarısı — kayıt + iki uç + nöbet (kapalı doğdu)

**Yapıldı** (dal `sk-kaynak`, taban `sk` @ `6aa3e639`, ayrı worktree; `sk`e
birleştirilmedi — birleştirme Reader'ın). Orkestra "ilerle": DERSLER KARAR 13.
Sözleşme: iOS ajanının kodladığı `API.md` (kaynak-izi, Server ↔ iOS).

| ne | nerede |
|---|---|
| Kayıt (sürüm 2, 152 satır) araştırma kopyasından **bayt bayt** (`cmp` aynı) | `src/content/sk/kaynak-izi/kayit.json` |
| Servis: oyuncu yükü **alan alan kurulur** (iç alan sızamaz) · canlı ölçer izin listesi (tek: `binance_percent_price_by_side`) · 5 sn zaman aşımı · önbellek/varsayılan YOK | `src/features/sk/kaynak-izi.service.ts` |
| GET `/sk/kaynak-izi` → `{surum, kayitlar[]}`; `kullanim, kanit, karar_satiri, anahtar, olgu, gercek_deger, tur` yok | `sk.route.ts` · `sk.controller.ts` |
| GET `/sk/kaynak-izi/:kod/canli` → 200 `{kod, saat_utc, sonuc{en,tr}, kayitla_ayni}` · 503 `{durum:"OFFLINE"}` · 404 bilinmeyen kod · 400 canlı ölçüm yok | aynı |
| Bayrak `SK_KAYNAK_IZI_ENABLED` — **kapalı doğar**, şemsiye `SK_BOOTSTRAP_ENABLED`in ALTINDA, kimlik öncesi → GLOBAL okunur (`skGlobalModulKapisi`); kapalıyken 404 | `feature-flag.service.ts` seed · `sk.service.ts` |

**Bayrak kararı:** `/sk/*` okuma uçları kapısız değil — hepsi şemsiyenin
(kapalı doğan `SK_BOOTSTRAP_ENABLED`) arkasında ve her modül kendi `SK_*`
bayrağıyla doğuyor (cüzdan, uyanış). Kaynak izi de öyle doğdu.
**Yerelde açmak** (yalnız `cryptohighway_sk`, önce `prisma migrate status` →
`127.0.0.1:5433`): `npx tsx scripts/seed-faz0-flags.ts` (satır kapalı doğar),
sonra yalnız bu anahtar `featureFlag.update({where:{key:'SK_KAYNAK_IZI_ENABLED'},data:{enabled:true}})`.

**Kanıt**
- Yeni nöbet `tests/sk/kaynak-izi.test.ts` **13/13 yeşil**: K1 JSON + sayım ·
  K2 152/152 kod kuraldan türer (kural testte bağımsız yazılı) · K3 kod/anahtar/gövde
  çakışması 0 · K4 durum ↔ kanıt · K5 kısa ≤ 140, "simulat" 0 · K6 yük
  sözleşme alanları, iç alan hiçbir derinlikte yok · K7 canlı: OK (aynı /
  farklı), OFFLINE (ağ hatası · HTTP 502 · süzgeç yok · **gerçek 5 sn zaman
  aşımı**), 404, 400 · K8 vakum (iki bayrak da kapı). **Gerçek ağ yok:** `fetch`
  her testte "çağrılırsa patla" sahtesiyle değişir.
- **Mutasyon 3/3 kırmızı**, geri konunca yeşil: yüke `anahtar` eklenir → tip
  denetimi süiti düşürür · zaman aşımı sinyali sökülür → K7d · `kayitla_ayni`
  hep true → K7b.
- İzole DB (`scripts/test-izole.sh`, 5433'te `chw-test-izole-<pid>`, koşu
  sonunda düşürüldü): `tests/sk` + `tests/configuration` **16 süit · 101 test
  yeşil**. **Tam süit (490 süit)** iki parça: 1. koşu 374 süit (370 PASS · 4
  FAIL) sonra 4 GB heap OOM (`Abort trap: 6`, kayıtlı eski sorun); kalan 116
  süit ayrı koşu **116/116 · 548 test yeşil**.
- 4 FAIL bu işten değil: 3'ü (`apple-iki-ortam`, `apple-jws-butunlugu`,
  `apple-hazirlik`) worktree'de gitignore'daki `secrets/apple-root-ca` yok
  (kopyalanmadı — izin yalnız `.env`); 1'i `ops/kurulum-tabani` — `SkWallet` ve
  `SkOnboarding` kurulum tabanında yok, `sk`te `e5bd06cc`ten beri açık borç.
- `tsc --noEmit` src 0 · tests 0 · eslint değişen dosyalar 0 hata (1 eski uyarı,
  satır 182). Build denemesi: `kayit.json` `dist/content/sk/kaynak-izi/`e iniyor.
- Ad taraması (değişen dosyalar + commit): 0.
- **Push kapısı düzeltmesi (ikinci commit):** ilk `git push` reddedildi —
  `android_park_kapisi` + `inis_maliyeti_kapisi` kırmızı. Sebep kod değil:
  worktree'de git kancaya MUTLAK `GIT_DIR` verir, `git -C <başka depo>`yu ezer
  (park kapısı RN yerine bu deponun HEAD'ini okudu). Elle koşu 21/21 yeşil;
  `GIT_DIR` verilince 2 kırmızı yeniden üretildi. `tools/plan/kapilar.sh` kancanın
  git değişkenlerini düşürür → `GIT_DIR` ile 21/21 yeşil. `--no-verify` kullanılmadı.

- **Ek (orkestra): kayıtlı ölçüm iki dilde.** 31 kayıtta `kaynak.canli_olcum.sonuc_dil {en,tr}`
  eklendi (araştırma dizesi `sonuc` dokunulmadı; aynı alan `icerik/kaynak-izi/kayit.json`a da
  yazıldı, iki kopya `cmp` ile aynı). Yükte `olcum.sonuc` artık `{en,tr}` (önce tek dize,
  EN arayüzde "anahtarsız 200" gibi Türkçe çıkıyordu). Yeni K5b: iki dil dolu · EN'de
  Türkçe harf 0 · EN/TR/`sonuc` sayı kümesi aynı; K5c vakum. Nöbet **15/15**, `tests/sk` +
  `tests/configuration` **16 süit · 103 test** yeşil, tsc src/tests 0.

**Ölçülemedi / yapılmadı:** gerçek Binance ucu testte çağrılmadı (kural);
canlı çağrı yalnız 3100 dev örneğinde, aşağıda. `/canli` için ayrı hız sınırı
yok — 1. katman IP kalkanı geçerli.

**Sıradaki:** iOS KAYNAK İZİ ekranı bu uçlara bağlanır; `sk-kaynak` → `sk`
birleştirmesi Reader onayıyla; kurulum tabanı borcu (SkWallet/SkOnboarding) ayrı iş.

## 2026-09-24 · Drift kararı §6 (1–5) uygulandı — sinyal paneli + canlı kanal + panel kapısı

**Yapıldı** (dal `sk`, taban `83345d36`; Reader KARARI `DRIFT-RAPORU.md` §6).

| commit | ne | kaynak (eski/) |
|---|---|---|
| `c3f5f7c2` | sinyal paneli `/admin/intel/panel` (form + `GET/PATCH /admin/intel/current` + `POST /admin/intel`) | 484f267e, olduğu gibi |
| `42266e89` | panel gerekçe yorumu düzeltmesi | be64920a, **yalnız `src/`** (CEVAPLAR.md alınmadı) |
| `3b1d01ef` | ölü `signal:update` kanalı `wssOnline`a bağlandı (sunucu yarısı) | f308f8dc, olduğu gibi |
| `eb418a29` | 2.0 uyarlaması: ayar yoksa genel 401 + sunucu günlüğüne uyarı (panel **ve KPI panosu**) · kapısız sayfa `X-Admin-Secret` adını göstermez (anahtarı `Authorization: Bearer` ile yollar; kapı ikisini de okur) · `app.ts:257` yorumu · güvenlik testi genişledi | a26bd895/932ae161'in yerine (503 alınmadı) |

Üçü `--reset-author` ile nötr yazar (`sk-proto`); mesajlar İngilizce, kaynak sha'yı anar.

**Cherry-pick temizliği bugünkü `sk` @ `83345d36`te yeniden ölçüldü** (scratch
klon, sonra gerçek dal): 484f267e temiz (`app.ts` otomatik birleşti) ·
be64920a bütün hâlde **CEVAPLAR.md çakışır**, `src/` kısmı temiz uygulanır ·
f308f8dc temiz.

**Sayım tabloyla eşit (16 = eski/main 14 + asc-gonderim-kapisi 2):** alınan 5
(484f267e · be64920a kod · f308f8dc · a26bd895 + 932ae161 niyeti uyarlanarak)
· bekle 1 (9d8eacc7) · zaten sk'de 2 (465ade8b · 17a9ea34) · alınmayan 8
(b3803cd0 · 7deca064 · 47875a8f · 3ce43e92 · d6fdbc2f · e283ef98 · 9e31cb87 ·
ff508e86). 398'e bakılmadı (§6.7 HAYIR).

**Kanıt**
- `tsc --noEmit` src 0 · tests 0.
- İzole DB (`scripts/test-izole.sh`; her koşudan önce `prisma migrate status`
  → `cryptohighway_sk_test` @ `127.0.0.1:5433`, izole DB aynı sunucuda
  `chw-test-izole-<pid>`, koşu sonunda düşürüldü): **48 süit · 338 test yeşil**
  = `tests/sk` (12) + `tests/mission` (12) + `tests/core` + kpi-endpoint +
  source-encoding + lfa-only-mount + rol-sozlugu + coin-kapsami-yonetim +
  season-orphan-incident + yetki-oran-matrisi + `tests/daily-challenge`.
- Yeni `tests/core/admin-kapisi.test.ts`: yol listesini **elle tutmaz** —
  `app.ts`in `/admin`e bağladığı her router'ın her rotası (bugün 5 kapılı:
  daily-market-offer · kpi · intel/current GET+PATCH · intel POST) ayar
  yokken 401 (5xx değil) + gövdede ayar adı yok + günlükte uyarı; panel
  sayfası başlık adını göstermez ama anahtarı gönderir (kontrol).
- `guvenlik-sozlesmesi` GEREK-1264: liste koddaki her `process.env.ADMIN_API_SECRET`
  okuyucusuyla eşitlenir · regex 4xx **ve 5xx** · uyarı **her kapının**
  `if (!anahtar) {…}` bloğunda aranır.
- **Mutasyon:** panel `tools/nobet/intel_panel_mutasyon.py` **11/11 kırmızı**
  (M1–M6 1.3'ten, çapa yeni kapıya göre; M7 uyarı sökülür · M8 503+ayar adı ·
  M9 sayfa başlık adını basar · M10 Bearer okuması sökülür · M11 KPI uyarısı
  sökülür), kontrol yeşil. Sinyal kanalı `sinyal_canli_haber_mutasyon.py`
  **6/6 kırmızı**, kontrol yeşil. Karneler `tools/nobet/*-karnesi.txt`.
- Ad taraması (diff + commit yazar/mesaj): 0.
- **Ölçülemedi / yapılmadı:** panel yerel sunucuda elle açılmadı (yerel
  `.env`de `ADMIN_API_SECRET` var mı okunmadı — gizli değer kuralı); tam süit
  (476+) koşulmadı. Üretime hiçbir şey yazılmadı.

**⚠ YEREL SUNUCU DÜŞTÜ — bu oturumun yan etkisi (orkestra ölçümü 23:10, bu oturum 23:21–23:28).**
Dev sunucu (`npm run dev` → `ts-node-dev --respawn`) bu çalışma ağacından
koşuyor; cherry-pick'ler ve iki mutasyon sınavı (kaynak dosyayı ~18 kez
değiştirip geri yükler) sunucuyu tekrar tekrar yeniden başlattı. Ölçüm:
`curl 127.0.0.1:3000/sk/time` → **000** (23:21:35 → 23:27:51, 40 deneme;
LAN `192.168.1.104:3000` de 000). API çocuğu PID 53114 ~23:14'te doğdu,
%66–99 CPU, 3000'i dinlemiyor. TestFlight 2002 telefonu bu sürede OFFLINE.
Süreç öldürülmedi/yeniden başlatılmadı (orkestra kuralı; süreç Reader'ın).
Testler canlı dev DB'ye (`cryptohighway_sk`) değil, 5433'te izole
`chw-test-izole-<pid>` veritabanlarına koştu. **Kural (orkestra):** bu
ağaçta sunucu koşarken iş ayrı git worktree'de yapılır, buraya yalnız yeşil
commit fast-forward ile gelir.

**AÇIK KALEMLER (Reader KARARI §6)**
- ⏸ **Bayat sinyal kartı — tek kalem, iOS yarısı ayrı adım.** Sunucu yarısı
  artık `sk`te (`3b1d01ef`: kare `{type:'signal:update', payload:{kind,signalId,ts}}`).
  2.0 iOS dinlemiyor: `RealTimeService.swift` tanımadığı kareyi sessizce
  atıyor, `SignalRepository.swift` önbellek süresi 24 saat. Kalem kapanması =
  iOS dinleyici + önceki kartı tazeleme + önbellek süresi, aynı adımda;
  yalnız sunucu yarısı oyuncuya görünür bir şey değiştirmez.
- ⏸ **apple.1000 (Apple ile Giriş) — DOĞRULANMAMIŞ açık kalem.** Giriş
  dosyaları sk ile 1.3/397 arasında bayt bayt aynı; 1.3 kaydı arızayı çapa
  düzeltmesinden sonra da sayıyor. Kök sebep ölçülmedi; **gerçek cihazda**
  (TestFlight 2.0) ölçülecek.

## 2026-09-24 · M1-C sunucu yarısı — cüzdan sheet'i + uyanış ilerlemesi (kapalı doğdu)

**Yapıldı** (commit `e5bd06cc`, dal `sk`). Plan "S1 paralel: sk-cuzdan,
sk-onboarding"; `/sk/time` + `/sk/bootstrap` zaten vardı.
- **Göç yalnız ekleme:** `20260924100000_sk_wallet_onboarding` — enum
  `SkWalletProvider {APPLE, GOOGLE}` + `SkWallet` + `SkOnboarding` (ikisi de
  `userId` PK, `User`a CASCADE). Mevcut tabloya kolon YOK. `IF NOT EXISTS`
  + `duplicate_object` kalıbı. Yerel `cryptohighway_sk`e `migrate deploy`
  ile uygulandı; önce ve sonra `migrate status` → `127.0.0.1:5433`.
- **İki bayrak, kapalı doğdu** (`seed-faz0-flags` → "2 yeni flag, hepsi
  kapalı"): `SK_WALLET_ENABLED`, `SK_ONBOARDING_ENABLED`. Şemsiye
  `SK_BOOTSTRAP_ENABLED`in ALTINDA; modül bayrağı **kullanıcı-bazlı**
  (`evaluateFlagsForUser` → testçi `allowUserIds`). Kapalı = 404.
- **Kimlikli router** `src/features/sk/sk.kimlikli.route.ts`, `app.ts`te
  `authenticator`ın ALTINDA. Şemsiyeyi yeniden sınar (savunma) + modül kapısı.

| uç | ne yapar |
|---|---|
| GET `/sk/wallet` | bağlı mı · APPLE/GOOGLE · an · "Not now" sayısı · hesap misafir mi |
| POST `/sk/wallet/link` `{provider}` | token `firebase.identities`te sağlayıcıyı taşımalı (yoksa 403 `PROVIDER_PROOF_REQUIRED`); misafir CH'nin KENDİ `linkGuestAccount`ıyla kalıcıya geçer (aynı B2 kanıtı, aynı `handleGuestLinked`); ilk yazan kazanır (201 / 200) |
| POST `/sk/wallet/defer` | "Not now" sayılır; bağlıyken sayılmaz |
| GET `/sk/onboarding` | 13 beat sırası · ulaşılan en ileri beat · başlangıç · bitti mi |
| POST `/sk/onboarding/beat` `{beat}` | monoton; geri beat düşürmez; ileri atlama serbest ("Not now" `connect`→`arcade-call`) |
| POST `/sk/onboarding/complete` | "Open the terminal"; bir kez (201 / 200); başlamamışsa 409 |

**Bilerek YAPILMADI (karar/tablo bekliyor):** SK başlangıç paketi (sanal $ ·
gold · H2O — **h.34**), Standard klavye + Master (klavye tabloları yok),
first-strike ödülü ve trial klavyesi (ekonomi yazar; sonucu sunucu canlı
fiyatla hesaplamalı — istemcinin "kazandım"ıyla gold verilmez), session key,
cüzdan adresi/handle (prototipte `demoAddress`/`makeHandle` — sahte).
Hesabı olmayan token → 409 `ACCOUNT_REQUIRED` (404 kapalı yüzeyle karışırdı).

**Kanıt**
- `tests/sk` (izole DB, `scripts/test-izole.sh`): **12 süit · 66 test yeşil**;
  yeni `sk-cuzdan.test.ts` (C1–C9) + `sk-onboarding.test.ts` (O1–O7).
  O1 sözleşme: sunucu `SK_BEATS` ≡ iOS `SKVurus` (13, sıra ve ad birebir);
  iOS dosyası yoksa test DÜŞER.
- **Mutasyon:** iki modül kapısı sökülünce tam **C1 ve O3** kırmızı
  (2 failed / 14 passed), geri konunca yeşil.
- Komşu sözleşme süitleri (bayrak seed kapsamı, güvenlik, route-param,
  yetki matrisi, FK'sız tablo, silme, veri taşınabilirliği, okunmayan alan,
  guest-entry, databaseReset, kanca tavanı…): **16 süit · 111 test yeşil**.
  `tsc --noEmit` temiz · `sk_saf_kural_guard` temiz (26 dosya) · OpenAPI
  `swagger-jsdoc failOnErrors` ile 8 `/sk` yolu.
- Test mock'u: `createMockIdToken(…, provider?)` — verilmezse token eskisiyle
  birebir; verilirse `firebase.identities[apple.com|google.com]` taşır.
- **Tam süit (476+) bu turda KOŞULMADI** (4 GB heap OOM kaydı duruyor).

**Uç tablosu — yerel sunucu `127.0.0.1:3000`** (sunucu kapalıydı; Reader'ın
Terminal panelinde `HOST=0.0.0.0 npm run dev` ile başlatıldı, sekme "sk
server"; LAN `192.168.1.104:3000/sk/time` → 200).

| uç | token'sız | bozuk token |
|---|---|---|
| GET `/sk/time` · `/sk/bootstrap` | 200 · 200 | 200 · 200 |
| GET `/sk/wallet` · POST `/link` · `/defer` | 401 · 401 · 401 | 401 · 401 · 401 |
| GET `/sk/onboarding` · POST `/beat` · `/complete` | 401 · 401 · 401 | 401 · 401 · 401 |
| GET `/sk/yok-boyle-uc` (kontrol) | 401 | 401 |
| POST `/users/me/link` (1.3, değişmedi) · GET `/app-info/IOS` | 401 · 200 | 401 · 200 |

`/sk/bootstrap` artık `SK_WALLET_ENABLED:false · SK_ONBOARDING_ENABLED:false`
taşıyor. ⚠ 401 **rotanın varlığını kanıtlamaz** (kontrol satırı da 401):
kimlik kapısı modül kapısından önce gelir. Modül kapısı ve gövdeler yerel
sunucuda **ölçülemedi** — gerçek token = üretim Firebase'ine anonim hesap
yazmak; davranışı mock kimlikli testler ölçüyor. Yazma olmadı: `skWallet 0 ·
skOnboarding 0 · user 0`.

## 2026-09-23 · Yerel DB tohumu (2.0 TestFlight'ın bağlandığı `cryptohighway_sk` @ 127.0.0.1:5433)

**Adım 1 · statik tohum koştu.** `npx ts-node src/seed/start.ts static` —
`start.ts`e yeni mod: `startSeed()`in yalnız oyun verisi adımları. Her
yazmadan önce `prisma migrate status` hedefi ölçtü: `127.0.0.1:5433`.
Bilerek DIŞARIDA: 12 test hesabı + rolleri + bildirim tercihleri, onların
66 eşyası, 26 pazar ilanı, 26 rezervasyonu, 12 MemoryCore bakiyesi, uydurma
değerli geliştirme sinyali, geliştirme kervan eşlemesi (gerekçe fonksiyon
başlığında). Tohum tablosu ve uç tablosu aşağıdaki adımlarda.

**Adım 2 · betikler + app-info + bayrak (her biri `migrate status` ölçümüyle).**

| kaynak | yazılan | satır |
|---|---|---|
| `start.ts static` | rol/izin 3+3+3 · configuration 3 · refinementConfig 1 · streak basamağı 6 · leaderboard ödülü 15 · game 5 · category 3 · item 26 (20 JSON + 6 master) · contentTranslation 25 · trade pair 2 · storeProduct 13 · packDefinition 6 · topUp 3 · subscriptionPlan 5 · notificationTemplate 38 · rewardCampaign 1 + günlük görev 7 | 159 |
| `seed-faz0-flags` | featureFlag 19, **hepsi kapalı** | 19 |
| `seed-daily-rewards` | dailyReturnSlot 28 | 28 |
| `seed-quests` · `seed-events` · `seed-offer-templates` · `seed-vip-tiers` | 9 · 3 · 4 · 5, hepsi `active=false` | 21 |
| `seed-season` · `-2` · `-3` (`ALLOW_WRITE=1`) | 3 sezon `SCHEDULED/active=false` + 300 kademe; tarihler betiğin kendi zinciri (S1 = bugün) | 303 |
| elle (`prisma`, bağlantı `127.0.0.1:5433` ölçüldü) | `app-info IOS` **min 1.0.0 · current 2.0** · `SK_BOOTSTRAP_ENABLED=true` (yalnız bu DB) | 1 + 1 |

**Bilerek YAZILMADI:** `seed-bots` (sahte oyuncu) · `seed-vendor-liquidity`
(sistem hesabı P2P defterine satış emri = kurgusal piyasa yapıcı, §0.3) ·
`seed-bushido/tempest/tetsu-line` (eşyayı vendor satış emriyle birlikte
kurar; aynı gerekçe — ⏸ Reader hükmü) · `seed-caravan-rafi` kuru koştu:
**0/13 kabul** ("VAKUM"), yazacak satır yok · `seed-starter-pack*` /
`seed-founder-pack` / `seed-marketplace-notification-templates` (kanonik
kaynakları `start.ts static` içinde zaten koştu; ikinci doğum noktası
açılmadı). Sayım: `user 0 · mission 0 · memoryCore 0 · userItem 0 ·
storeItem 0 · marketDeployment 0 · caravanItem 0`.

**app-info gerekçesi:** iOS `currentVersion`ı hiç okumuyor; yalnız
`minVersion` zorla-güncelleme tabanı (`AppInfoViewModel.isBelowMinVersion`,
fail-open). 1.3 mantığı: taban yalnız sahada bozuk build varken yükseltilir
→ tohum tabanı `1.0.0` kaldı; `currentVersion` = trenin `MARKETING_VERSION`ı
`2.0`. Canlının değeri **ölçülemedi** (üretim okunmaz).

**Adım 3 · açılış uçları yerel sunucuya karşı (`127.0.0.1:3000`, LAN
`10.206.67.108:3000` → `/app-info/IOS` 200).** Liste iOS kodundan çıkarıldı
(`AppCoordinator.start` → `SessionManager` → prefetch → `startMainFlow` →
`MainTabView`/`SKKokKatmani`). Token'lı uçlar **token'sız** sınandı: 401 =
rota var, kapı çalışıyor; gövde **ölçülemedi** (Firebase anonim hesap açmak
üretim Firebase projesine yazmak olur). "Veri" sütunu o uçlarda DB sayımından
çıkarımdır, ölçüm değil.

| uç | kod | veri |
|---|---|---|
| GET `/app-disclaimer` | 200 | dolu |
| GET `/app-info/IOS` | 200 | dolu (1.0.0 / 2.0) |
| GET `/sk/time` · `/sk/bootstrap` | 200 · 200 | dolu (iOS henüz çağırmıyor) |
| GET `/market/tickers` | 200 | dolu, canlı BTC/ETH/SOL |
| POST `/logs/error` | 400 (boş gövde) | public; sahte kayıt yazılmadı |
| WS `/?token=` | 101 | upgrade kabul |
| GET `/users/me/records` · `/users/{uid}` | 401 | yeni oyuncuda boş |
| POST `/users/guest` | 401 | **token'la 403 GUEST_DISABLED** (bayrak kapalı, `guest.service.ts:54`) |
| GET `/caravan/items/current` | 401 | boş (caravanItem 0 — rafi VAKUM) |
| GET `/caravan/topups` | 401 | dolu (3) |
| GET `/store/items` · `/marketplace/deployments` | 401 | boş (ilan 0 — P2P, dürüst boş) |
| GET `/intel/current` | 401 | boş (mission 0 — sinyal yok) |
| GET `/config/flags` · `/experiments/assignments` | 401 | 19 bayrak, 1 açık |
| GET `/daily-return/home` · `/quests/home` · `/season/home` · `/events/calendar` | 401 | tanım dolu, bayraklar kapalı |
| GET `/daily-challenge/today` · `/trial/reforge/status` · `/orders/standings` | 401 | ölçülemedi |
| POST `/analytics/events` · `/notifications/devices/register` | 401 | yazma ucu |

`/health` → `degraded`: DB/Redis/Firebase ok; worker'lar (`activeMission`,
`liquidationWatcher`) yok — yalnız ana süreç ayakta; mail ESOCKET (yerel SMTP
yok); sezon 7 uyarı (bayrak kapalı, beklenen); storefront 62 ihlal —
**açıklanmadı**, boot'taki boş DB ölçümü olabilir, 15 dk turunda yeniden bak.

**Adım 4 · Reader hükümleri (orkestra iletti, 2026-09-23 07:00).**
(1) `GUEST_ENABLED` **yalnız bu yerel DB'de açıldı**. Hedef iki kez ölçüldü:
`migrate status` → `127.0.0.1:5433` ve bağlantının kendi sorgusu. Tohum
kuralı değişmedi, bayrak kapalı doğar. Kanıt: sunucunun kod yolu
(`evaluateFlagsForUser`) yazmadan önce `false` okudu. Sunucunun kendi
doldurduğu Redis önbelleği (`feature-flags:all`, TTL 60 sn) şimdi
`GUEST_ENABLED=true` taşıyor. `POST /users/guest` token'sız hâlâ 401, çünkü
giriş kapısı bayraktan önce geliyor. Anonim token'la 403 `GUEST_DISABLED`
dalı artık tetiklenmez; bu uçtan uca **ölçülemedi** (token üretimi üretim
Firebase'ine yazmak olur), telefondaki "SET OUT" denemesi ölçecek.
(2) app-info `1.0.0 / 2.0` kalıyor. (3) Bushido/Tempest/Tetsu ve vendor
vitrini yazılmadı. Eşyalar silinmedi; 2.0'daki satış biçimi açık hüküm
olarak orkestrada.

## 2026-09-22 · Üretim anahtarı bulundu (yalnız yeri yazıldı, değeri değil)

`cryptohighway-server.pem` **bu Mac'te var** — Reader'ın `~/Documents`
altındaki AWS klasöründe; `~/.ssh/` altında DEĞİL, kapı orayı aradığı için
`ssh_rc=255` çıkmıştı. **Değeri okunmadı, kopyalanmadı, hiçbir yere
yazılmadı** (EL-KITABI: gizli değerlerin yalnız adı geçer).

**Üç kalem, üçü de M9'a (yayın günü) yazıldı — bugün acil değil, çünkü
üretim operasyon kapısı 2.0 inşaatında zaten koşmuyor:**
1. Anahtarın **parolası yok** (`Proc-Type: 4,ENCRYPTED` başlığı taşımıyor).
   Yayın gününde döndürülsün; yeni anahtar parolalı olsun.
2. Kapı `~/.ssh/cryptohighway-server.pem` yolunu **koda çivilemiş**
   (`lfa_only_launch_kapisi.py:39`). Yol bir ortam değişkeninden okunmalı;
   böylece anahtar nerede durursa dursun kapı çalışır ve yer koda girmez.
3. Anahtarın içeriği bir oturum kaydına girdi (Reader dosyayı ajana
   gösterdi). **Reader hükmü (2026-09-22): kapsam dışı** — oturum yerel,
   dosya yerel, makine kilitli kasada; dışarı çıkma yolu yok. Madde
   kapandı; döndürme (1) yine de yayın günü hijyeni olarak duruyor.
   Kural aynen sürer: ajana gizli dosya AÇTIRILMAZ, yalnız yolu söylenir.

## 2026-09-22 · Push'u engelleyen şey bu kapı DEĞİLMİŞ — ve anahtar bu Mac'te yok

Eski DURUM satırı "push `lfa_only_launch_kapisi.py`yi bekliyor" diyordu.
**Ölçüldü, yanlış:** kapı `--prod` OLMADAN **yeşil** (çıkış 0) — muafiyet
kodun içine yazılmış: *"Y2 (canlı sunucu okuması) 2.0 inşaatında KOŞMADI —
koruma kuralı 1"*. Kırmızıyı biz ürettik, kapıyı `--prod` ile **açıkça**
çağırarak; script'in kendi kuralı "açık çağrı = muafiyet YOK" diyor.
Push'un tek kapısı `.git/hooks/pre-push` → `check:types`; `tsc --noEmit`
temiz.

**Reader tek seferlik salt-okuma izni verdi ve izin KULLANILMADI:**
`ssh_rc=255` — `~/.ssh/cryptohighway-server.pem` **bu Mac'te yok**
(`~/.ssh` içinde yalnız `agent` ve `known_hosts`; Air→Pro taşınmasında
gelmemiş ya da öteki kullanıcıda). Üretime **bağlanılmadı, hiçbir şey
okunmadı**. Uzak komut yine de doğrulanmıştı: `cd` · `echo` · `grep -c` ·
`cat|grep -c` — yazma yok, `.env`in DEĞERİ değil yalnız SAYILARI.

⚠ **Yanıltıcı satır:** koşu `🔴 PROD'DA LFA_ONLY_LAUNCH=false` bastı ama
yanında `(env None · pm2 None)` yazıyor — `None` = okuyamadım. Bu satır
canlıda bir arıza DEĞİL, kapının fail-closed davranışı.

**Kanıt dosyası** `tools/plan/kanit/prod-lfa-only-launch-2026-09-22.txt`
(91 bayt, `ssh_rc=255`) başarısız ölçümün dürüst kaydı olarak duruyor;
`--prod`suz yolu etkilemiyor.

**Reader'a kalan:** yayın gününden (M9) önce anahtarın nerede olduğu
bulunacak — yoksa üretim operasyon kapısı yayın hazırlığında ölçemez.

## 2026-09-21 · TR katalog (E) — 191/191, durum `pending`

`src/content/sk/info-tr/*.icerik.tr.json`, **durum `pending`**. Bugün
**39/191 sayfa · 249 dize** çevrildi (kapsam %20,4); kalanı aynı biçimde
sürüyor. Çeviri EN'in İSKELETİNİ taşır: aynı alanlar, aynı dizi uzunlukları.

**Nöbet: `tools/nobet/sk_tr_parite_guard.py` — dört yasa.** P1 iskelet
(alan ve dizi uzunluğu birebir, boş dize yok), P2 **özel ad** (Reader'ın
listesi: `Satoshi's Keyboard` · KEYS · H2O · Gold · LFK/LFA · FUN/RANKED ·
Arcade · Merge Fall · BTC Fall · MineRift · kademe adları · ticker'lar —
EN'de geçiyorsa TR'de de aynen geçmeli), P3 **sığma** (TR/EN uzunluk oranı
1,30'u aşan dizeler listelenir ve sayısı mandallı), P4 kapsam sayacı.

⚠ **P2 ilk koşuda iki yanlış alarm verdi ve sebebi ölçüldü:** EN katalog
tipografik kesme (`’`) kullanıyor, çeviri düz kesme (`'`) yazmıştı. İkisi
aynı addır; nöbet artık glifi normalleştiriyor (glif tutarlılığı ayrı bir
tipografi işidir, bu kapının işi değil). Çevirideki iki dize de kaynakla
aynı glife çevrildi.

⏸ **`urun` satırları çevrilmedi** — onlar karar bekliyor (yukarıdaki KARAR),
çeviri değil.

### Kalan 152 sayfa — nöbet dosyası (2026-09-21, ikinci oturum)

Aynı dört yasa, sayfa sayfa. Her parti nöbetle ölçülür ve ayrı commit'lenir.

| parti | gruplar | sayfa | toplam | sığma aşan / mandal |
|---|---|---|---|---|
| 1 | agent · arcade · arena · bar · craft · landing | 43 | **82/191 (%42,9)** | 6 / 6 (artmadı) |
| 2 | forge · hall · launch · legend · lfa | 43 | **125/191 (%65,4)** | 6 / 6 (artmadı) |
| 3 | manip · mf · strike · terminal | 38 | **163/191 (%85,3)** | 6 / 6 (artmadı) |
| 4 | transparency · vote · wallet | 28 | **191/191 (%100)** | 6 / 6 (artmadı) |

**Mandal tutuyor:** 43 yeni sayfanın **hiçbiri** 1,30 oranını aşan dize
getirmedi — taban 6'da kaldı, yükseltilmedi. Üç mutasyonla kanıtlandı:
`nasil` dizisinden bir madde silmek P1'i, bir başlığı şişirmek P3'ü kırmızı
yaktı.

🔴 **P2'nin KÖR NOKTASI ÖLÇÜLDÜ (nöbet düzeltilmedi — Reader hükmü gerekir).**
İkinci mutasyon (`Ranked'in` → `Sıralı'nın`, `arcade.board`) **yeşil kaldı.**
Sebep: P2'nin bakışı `(?<![\w'])AD(?![\w'])`, ve İngilizce iyelik eki
(`Ranked's`, `Arcade's`, `Jupiter's`) adın hemen ardına bir kesme koyuyor;
kesme dışlanan kümede olduğu için nöbet **adı kaynakta hiç görmüyor** ve o
dizede kuralı hiç uygulamıyor. Ölçü: çevrilmiş 82 sayfada **8 geçiş** bu kör
noktada. İçlerinde **gerçek ihlal yok** — bağımsız, depoya dokunmayan sıkı
bir koşuyla doğrulandı (iyelik eki serbest bırakılmış aynı yasa). Kör nokta
sayfa sayısıyla birlikte büyür; nöbetin düzeltilmesi (`(?:'s)?` eklemek) bu
oturumun kapsamı dışında, çünkü görev "başka hiçbir şeye dokunma".

### Kapsam kapandı — karar kapanmadı

**191/191 sayfa · 1.334 dize · %100.** Sayı EN kataloğun kendi dize sayısına
birebir eşit. **Durum `pending` KALIR:** kapsam sayacı doldu, bu bir çeviri
ölçüsüdür, onay değil. `urun` satırları hâlâ **çevrilmedi** — 191/191
`urunKarari` ile işaretli, Reader'ın kararını bekliyor; `zincir`, `kararRef`
ve `urunKarari` alanları TR dosyalarına hiç girmedi (ölçüldü: 0 dosya). TR
alan dağılımı EN'e birebir: `baslik`/`nedir`/`nasil`/`prototip` 191'er,
`dengeler` 75. Otuz dört dosyanın otuz dördü `pending`.

**Mandal dört partide de yerinde kaldı: 6.** 152 yeni sayfanın hiçbiri 1,30
oranını aşan dize getirmedi. Bu kendiliğinden olmadı — yedi başlık ilk
yazımda taştı ve taban yükseltilmek yerine Türkçesi kısaltıldı (`AI scope by
tier`, `Creator fees`, `Live leaderboard`, `Starter pack`, `Combo window`,
`In-game timings`, `Two of a tier touch…`).

⚠ **`Starter pack` başlığı ölçüyle karara bağlandı.** İlk 39 sayfada kurulmuş
terim **"başlangıç paketi"**dir (`trial.icerik.tr.json`); yeni ad uydurulmadı
ve gövde metinlerinde o terim korundu. Ama başlık olarak 16 karakter, bütçe
15,6 (`Starter pack` 12 × 1,30) — **ölçüldü: mandalı 6 → 7 yapıyor.** Başlık
aynı terimin kısaltmasına indi: **"Başlangıç"**.

**Son partide dört yasa da mutasyonla kanıtlandı** (hepsi geri alındı,
çalışma ağacı temiz): `wallet.sol.nasil`tan bir madde düşürmek P1'i,
`transparency.stock.prototip`i silmek P1'i, `wallet.value.baslik`ı 17
karaktere çıkarmak P3'ü, `wallet.keys`te KEYS → "Anahtar" yapmak P2'yi
kırmızı yaktı.

⏸ **Reader'a kalan iki şey.** (1) `urun` satırlarının kararı — çeviri değil,
hüküm. (2) **P2'nin kör noktası: 21 geçiş** (191 sayfada; ilk ölçümde 82
sayfada 8'di). Nöbet düzeltilmedi; içinde gerçek ihlal olmadığı bağımsız sıkı
koşuyla doğrulandı, ama kapı o dizelerde kuralı hiç uygulamıyor.

## 2026-09-22 · KARAR (Reader) — `urun` satırları ÇEVRİLMEYECEK

**Gerekçe:** `urun` satırları **ürün kararı notudur, oyuncu metni değildir.**
Oyuncunun gördüğü yüzey `baslik` · `nedir` · `nasil` · `prototip` ·
`dengeler`; `urun` bunların yanında, o sayfanın ürün hâlinde ne olacağını
yazan bir defter satırıdır. Çevrilmesi onu oyuncu metni gibi gösterirdi.

Böylece 191/191 `urunKarari` işareti **kapanmadı, yerinde kaldı** — bir
eksik değil, bir sınır: TR katalog o sınıra kadar çevrilidir. `zincir`,
`kararRef` ve `urunKarari` de aynı sebeple TR dosyalarına girmez.
Nöbetin P1 yasası zaten yalnız beş oyuncu alanını ölçüyor; bu karar o
tasarımı doğruluyor.

Kalan tek Reader maddesi: **`durum: pending`** — kapsam doldu, onay değil.

## 2026-09-22 · P2'nin kör noktası KAPANDI

`sk_tr_parite_guard.py`, P2'nin arka bakışı: `(?<![\w'])AD(?![\w'])` →
**`(?<![\w'])AD(?:'s)?(?![\w'])`**. İngilizce iyelik eki artık adın parçası
sayılıyor; ardı yine kelime sınırıyla kapalı, yani `Arcade's` görünür,
`Arcaded` ve `KEYSTONE` görünmez. Gerekçe nöbetin içine, bulunuş biçimiyle
birlikte yazıldı (docstring + kuralın başındaki blok).

**Kurtarılan geçişler ada göre (191 sayfa, ölçüm):** `Ranked` 12 · `Fun` 2 ·
`Standard` 2 · `BTC` 2 · `Satoshi's Keyboard` 2 · `Arcade` 1 = **21.**
Hiçbirinde gerçek ihlal yoktu (dün bağımsız koşuyla doğrulanmıştı), yani
katalog değişmedi — **değişen, kapının artık o 21 dizede kuralı KOŞUYOR
olması.**

**Mutasyonla kanıtlı, hepsi geri alındı, ağaç temiz:**

| mutasyon | EN kaynak | sonuç |
|---|---|---|
| `arcade.board.nasil[2]`: `Ranked'in` → `Sıralı'nın` | "…toward **Ranked's** KEYS lanes" | 🔴 `P2 ÖZEL AD: … → \`Ranked\` TR'de yok` |
| `arcade.page.dengeler[1]`: `Arcade'in` → `Atari salonunun` | "…farm the **Arcade's** H2O" | 🔴 `P2 ÖZEL AD: … → \`Arcade\` TR'de yok` |
| ikisi de geri alınınca | — | ✅ 191/191, tam kapsam |

Birinci mutasyon **dün aynı yerde yeşil kalmıştı**; kırmızıya dönmesi
düzeltmenin kanıtı.

⏸ **`Jupiter's` KIRMIZI YANMIYOR — ve sebebi regex değil, LİSTE.** Ölçüldü:
EN'de dört dizede `Jupiter's` geçiyor (`agent.realtx`, `arcade.page`,
`landing.ai`, `vote.markets`), ama **`Jupiter` Reader'ın KORUNAN listesinde
yok** (2026-09-21 listesi: ürün adı, jetonlar, mod adları, oyun adları,
kademe adları, ticker'lar). `agent.realtx.nasil[1]`de TR'den Jupiter
söküldüğünde nöbet yeşil kaldı; **aynı mutasyon, listeye `Jupiter` geçici
eklenince kırmızı yandı** (ikisi de geri alındı). Yani genişletilmiş yasa
Jupiter'ı da tutuyor; tutmadığı şey adın korunmuş sayılması. Liste Reader'ın,
ajan kendi başına ad eklemez — **hüküm Reader'da.**

⚠ **Ayrı bir şey, bu değişiklikle ilgisiz:** kapı filosunda
`anayasa_bant_kapisi.py` bu oturumda kırmızı — `.env.test` dosyasını
`stat` etmeye çalışıyor ve oturumun kum havuzu o dosyayı okumaya kapalı
(`PermissionError: Operation not permitted`). **Değişikliğim olmadan da
aynı hatayı veriyor** (`git stash` ile ölçüldü), yani gerileme değil, ortam.
Öteki 20 kapı yeşil.

## 2026-09-21 · KARAR (Reader) — kurgusal piyasa yapıcı YOK

Plan arşivinin C bölümündeki **"Simüle piyasa yapıcılar kalır"** satırı
**DÜŞTÜ** ve arşivde adıyla işaretlendi. Geçerli olan, o bölümün üstündeki
**"Reader turu düzeltmeleri (2026-09-18)"** maddesidir:

- **Kurgusal piyasa yapıcı yok.**
- **Manipülasyon ve launchpad gerçek oyuncular arasında.**
- **Perps akışı gerçek büyük pozisyonlardan** kurulur (anonim).
- **Boş piyasada dürüst boş hâl** gösterilir — doldurulmaz.
- **`demoAddress` taşıyan hiçbir şey girmez.**

⇒ M1-B'de açık bırakılan sınır kapandı: `perps-flow` üreticisi ve launchpad
kalabalığı (`botLaunch` · `recentLaunches` · `advanceToken` · `pushHandle`)
**taşınmaz**. Bugünkü hâl zaten buydu; artık bir eksik değil bir KARAR.
`sk_saf_kural_guard` K4 bu adların geri gelmesini kapıda tutuyor.

## 2026-09-21 · İçerik çıkarımı (C) — 191 bilgi sayfası tek kaynakta

**`src/content/sk/info/*.icerik.json` — 34 grup · 191 sayfa · 1.334 dize**
(prototipteki 21 dosyanın anahtar önekleriyle gruplandı; gruplanmamış 0).
Çıkarıcı: `tools/sk-icerik/cikar.mjs` — prototipin **kendi kaynağını**
koşturur, elle kopya yok. TR: `strings/tr.pending.json` — boş bir çeviri
değil, **yazılmamış** bir çeviri; dosya bunu kendi içinde söylüyor.

⚠ **Plan "192" diyordu; ölçüm 191.** Sayı rapordan değil kaynaktan geliyor.

**Canlı dil süpürmesi uygulandı** (KARAR 2026-09-19; kurallar M0'ın
`build/parts/livedata.js` dosyasından taşındı — sunucu M0'a bağımlı olamaz):
SIMULATED/demo → in-game · para çipleri → VIRTUAL $ · veri kaynağı → IN-GAME ·
**Play/Craft → Fun/Ranked**. 191 sayfanın **163'ü** süpürmeden etkilendi,
kalıntı **0**.

⚠ **İki satır süpürmeden sağ çıkmıştı ve ölçümle görüldü:** ikisi de fiyat
gelmeyince "etiketli rastgele yürüyüşe geçilir" diyordu. 2.0'da uydurma yok:
bağlantı yoksa **OFFLINE**. Kural M0'ın aynı hükmünü izleyecek biçimde
eklendi. (İlk yazımda desen SÜPÜRÜLMÜŞ metne göre yazılmıştı ve hiç tutmadı;
kurallar sırayla koşuyor, desen HAM metne bakmalı.)

⚠ **`urun` satırları YENİDEN YAZILMADI, İŞARETLENDİ** (`urunKarari: true`,
191/191). O satırlar ürünün ve zincirin ne yapacağını anlatıyor ("Spent KEYS
go to the company's for-sale stock, not burned"); onları düzeltmek bir KARAR
vermektir. M0'ın kendi süpürücüsü bu alana da dokunuyordu — burada bilerek
dokunulmadı.

**Nöbet: `tools/nobet/sk_icerik_guard.py` — dört yasa.** İ1 tazelik (katalog
bugünkü prototiple aynı mı), İ2 canlı dil, İ3 ürün satırı dokunulmamış,
İ4 TR `pending`. **Mutasyonla kanıtlı:** kataloğa "demo" sokulunca İ1+İ2
kırmızı, `urunKarari` kaldırılınca İ3 kırmızı.

🔴 **İki yeni SK kapısı neredeyse hiç koşmayacaktı.** `tools/plan/kapilar.sh`
kapsam sınavı yalnız `tools/plan/*_kapisi.py` desenini arıyordu; benim iki
kapım `tools/nobet/*_guard.py` adıyla başka klasörde yaşıyor ve pre-push
onları hiç görmüyordu (18 kapı koşuyordu, ikisi listede yoktu). Desen
`tools/nobet/sk_*_guard.py`yi de kapsayacak şekilde genişletildi ve ikisi
listeye yazıldı: **20 kapı, kırmızı yok**. **Mutasyonla kanıtlı:** listeye
yazılmamış yeni bir `sk_*_guard.py` konunca kapsam sınavı kırmızı yanıyor.
*(Aynı sınıf kusur bugün iOS tarafında da çıktı: orada sonuç dosyaları
basename ile adlandırıldığı için bir kapı bir kapıyı gizliyordu.)*

⏸ **Arayüz metinleri (~2.500) bu turda ÇIKARILMADI — ölçüldü, sebebi yazılı:**
prototipin 81 `.tsx` dosyasında **≈805 JSX metin düğümü** var ve bunlar
bileşenlerin içine gömülü; mekanik çıkarım JSX ağacını yeniden yazmak
demek. Metin, ekran ekran göçerken dil katmanına girer (M1-E) — bugün
çıkarılsaydı iki kez yazılmış olurdu. Bilgi sayfaları yapılı veri olduğu
için güvenle çıktı; arayüz metni değil.

## 2026-09-21 · Saf kurallar prototipten taşındı (A)

**25 kural dosyası + `sk.config.ts`**, altı klasörde: `sk-cekirdek` (rng ·
sha256 · hash · config) · `sk-klavye` (keyboard · forge · cosmetics · packs ·
dice) · `sk-piyasa` (perps · trade-log · us-market · bonding-curve ·
launchpad · manip-market) · `sk-arena` (arcade · arena · lfa · merge-fall) ·
`sk-topluluk` (community · legend · competition) · `sk-ilerleme` (rewards ·
trial · growth · events). Matematik ve sayılar **değiştirilmedi**; değişen
yalnız ithal yolları. `sk.config.ts` prototipin dört config dosyasının
(`demo-params` · `markets` · `arcade-markets` · `modules` + `KEY_PER_KEYS`)
bire bir birleşimi.

**Nöbet: `tools/nobet/sk_saf_kural_guard.py` — 25 dosya · 44 ithal, dört yasa**
K1 ithal çemberi (bir kural dosyası YALNIZ `sk-*` altından ithal eder; paket
ithali de yasak — bu, "prisma/express import etmez" kuralını kapsar ve ondan
güçlüdür), K2 yasaklı ad, K3 **saat dışarıdan** (`Date.now()` ve argümansız
`new Date()` yasak; `new Date(ms)` serbest — o saati okumaz, verilen anı
biçimlendirir), K4 sahte oyuncu üreticisi geri gelemez.
**Mutasyonla kanıtlı:** bir kural dosyasına `prisma` sokulunca K1 + K2 kırmızı.

**Testler: `tests/sk/` 10 süit · 50 test yeşil** (42'si prototipten 1:1
taşınan vektör: core 5 · keyboard 5 · forge 9 · dice 3 · perps 5 · arcade 4 ·
trade-log 1 · m5 10). Beklenen değerler değiştirilmedi; değişen koşucu
(vitest → jest) ve ithal yolları. **Tam süit: 484 süit · 5.174 test yeşil.**
**Mutasyonla kanıtlı:** Primal bandı 1250 → 1249 yapılınca merdiven vektörleri
kırmızı (2490 ve 2486 dâhil).

**Taşınmayanlar — hepsi ADIYLA yazılı, hiçbiri sessizce düşmedi**
- **17 dışa açık fonksiyon çıkarıldı:** sahte oyuncu üretenler
  (`palOwners` · `hallOfChampions` · `worldKeepers` · `contenders` ·
  `rivalHandle` · `royaleBots` · `duelOpponent` · `seatChanges` ·
  `pushHandle` · `botLaunch`) ve **onlara bağımlı** olanlar
  (`arcadeBoard` · `arenaBoard` · `lfaBoard` · `mergeFallBoard` ·
  `leagueLadder` · `recentLaunches` · `advanceToken`). Boardlar plan
  arşivinde zaten "uyarlanan" sınıfında: sıralama/ödül matematiği gerçek
  oyuncu satırları üzerinden yeniden kurulacak (mimari işi, Perşembe sonrası).
- **`perps-flow.rules.ts` taşınmadı ve dosya silindi.** Sebep bir SINIR:
  plan arşivi "simüle piyasa yapıcılar KALIR (… perps flow)" diyor, ama
  akışın her pozisyonu `demoAddress` ile sahte bir cüzdan kimliği taşıyor.
  "Kurgusal piyasa" ile "sahte oyuncu" arasındaki çizgi burada geçiyor ve
  çizgiyi çekmek benim kararım değil. Aynı sınır `launchpad`ın kalabalık
  fonksiyonları için de geçerli (çıkarıldılar).
  **⏸ Reader kararı:** kurgusal piyasa akışı sahte cüzdan kimliğiyle mi
  doğsun, kimliksiz mi, yoksa hiç mi?
  → **KAPANDI** (plan §0.3 KARAR 2026-09-21 cevapladı; M3 · S4-D 2026-09-28
  uyguladı): kurgusal akış HİÇ yok; akış gerçek SK_1 pozisyonlarından,
  kimliksiz (`sk-akis`, bu dosyanın başındaki M3 · S4-D bölümü).
- **`store/cutoff.ts::buildCutoffRecord` taşınmadı.** Ölçüldü: 12 saf
  olmayan modüle bağlı (`store`, `prices`, `bridge`, dört board). Saf
  değil; saf olan kısmı (`competition`: `DAY_MS`, hafta/ay anahtarları,
  kapanış günleri) taşındı.
- **Ertelenen test vakaları** (konusu taşınmadığı için, her biri kendi
  dosyasının başlığında adıyla yazılı): biçimlendirme 2 · saat 1 · sahte
  mint adresi 2 · arcade board 2 · mum toplama 1.

## 2026-09-21 · M1-B1 · `/sk` uçları (kapalı doğdu)

**Yapıldı**
- **`GET /sk/time`** ve **`GET /sk/bootstrap`** doğdu
  (`src/features/sk/`: service · controller · route). İkisi de **kimlik
  ÖNCESİ**: `app.ts`te `app.use(authenticator)` satırının ÜSTÜNDE kayıtlı,
  çünkü uyanış (M1-C) oturum açılmadan önce saat ve bayrak durumu ister.
- **İlk `SK_*` bayrağı seed'e girdi: `SK_BOOTSTRAP_ENABLED`, kapalı.** Ad
  uydurulmadı — bugün gerçekten OKUNAN tek bayrak bu (yüzeyin kapısı).
  Kapı ROUTER düzeyinde (`router.use(skKapisi)`): yeni bir `/sk` ucu
  eklendiğinde bayrağın arkasına koymayı hatırlamak gerekmez.
- **Kapalıyken 404** (403/503 değil). Gerekçe yazılı: kapalı bir 2.0 yüzeyi
  1.3 istemcisi ve dışarıdan bakan herkes için **var olmamalıdır**; 403
  "burada bir şey var", 503 "vardı, bozuldu" der. Bayrak okunamazsa da
  KAPALI sayılır (belirsizlikte oynamaz).
- **Sahte veri yok:** `bootstrap` yalnız sunucunun kendi saatini, `SK_`
  önekli bayrakların **global** durumunu ve varsa iOS `AppInfo` satırını
  döner; kayıt yoksa `ios: null` — uydurma sürüm numarası yazılmaz.

**Kanıt**
- `tests/sk/sk-uclari.test.ts` — 5 yasa: kayıt yokken 404 · kapalıyken 404
  (gövde `SK_` sızdırmaz) · açıkken saat (ISO ≡ epoch) · açıkken bootstrap
  (gerçek veri, `ios` kayda birebir) · **Y5 VAKUM** aynı koşuda 200 ↔ 404
  gidip geliyor.
- **Mutasyonla kanıtlı:** `router.use(skKapisi)` sökülünce Y1 · Y2 · Y5
  kırmızı (3 failed / 2 passed), geri konunca 5/5 yeşil.
- `npx tsc --noEmit` temiz. **Tam süit: 476 süit · 5.132 test yeşil.**

**İki nöbet kırmızıya döndü, ikisi de düzeltildi**
1. `tests/icerik/envanter-haritasi-nobet.test.ts` — iOS `Color.swift`i
   okuyup `brandCyan` var mı diye bakıyordu ve yalnız `static let` şeklini
   tanıyordu. iOS'ta token'lar **temaya bağlanınca** (M1-B1) şekil
   `static var X: Color { … }` oldu ve nöbet token'ı "yok" saydı. Desen
   `let|var` yapıldı. *(Aynı körlük iOS tarafında altı nöbette birden çıktı;
   oradaki çözüm `IOS/tools/ortak/rdl_tokenlari.py`.)*
2. `tests/utils/kanca-tavani-nobeti.test.ts` — yeni süitin `beforeAll`u
   `resetDatabase()` çağırıp kendi tavanını İLAN ETMİYORDU (tavansız kanca
   16 → 17). Tavan yazıldı (`}, 60_000`). Nöbet haklıydı: tavansız bir
   sıfırlayıcı rekabet anında teşhisini basamadan ölür.

**Bir tuzak ölçümle yakalandı (Türkçe kasası):** `SK_` bayrağının açıklaması
"KAPALI DOĞAR" diye büyük harfle yazılmıştı; `sk-bayrak-kapisi` Y3 onu
reddetti, çünkü `'KAPALI'.toLowerCase()` → `kapali` (noktalı i) verir ve
desen `kapalı` (noktasız ı) arar. Kural gereğini yerine getiren bir metin
SIRF BÜYÜK HARFLE yazıldığı için düşüyordu. Nöbet `toLocaleLowerCase('tr')`
ile düzeltildi. Aynı tuzak Swift tarafında da kayıtlı (hüküm 21.179).

**Sıfırlamalı süit koşuldu (Reader onayı 2026-09-21).** `prisma migrate
reset` Prisma'nın kendi AI koruması yüzünden açık onay istiyordu; onay
geldi ve **yalnız `127.0.0.1:5433/cryptohighway_sk_test`** üzerinde
koşuldu (çıktı bunu yazıyor: *Datasource "db": PostgreSQL database
"cryptohighway_sk_test" … at "127.0.0.1:5433"* · *Database reset
successful*). Üretime ve eski hattın 5432 kümesine dokunulmadı.
⚠ `npm test`in ikinci yarısı (`test:full`) **4 GB heap'le V8 OOM verdi**
(`Abort trap: 6`) — bu ağaç için 4 GB dar, DURUM'da kayıtlıydı. Süit
12 GB ile yeniden koşuldu: **476 süit · 5.132 test yeşil** (195 sn).
`package.json`ın `test:full` satırı hâlâ 4 GB yazıyor; değiştirmek ayrı
bir karar (1.3 hattının koşusunu da etkiler) ve yapılmadı.

## 2026-09-20 · M1-A5

**Yapıldı**
- `sk` dalı `main`den doğdu (816144f1). `npm ci` temiz. Commit `1be05b69` uzakta.
- **`tests/sk/` iskeleti açıldı:** `sk-bayrak-kapisi.test.ts` — Y1 seed biçimi,
  Y2 `seedPhaseFlags` `enabled: false` yazıyor mu, Y3 `SK_` öneki ayrıldı.
  3/3 yeşil, **mutasyonla kanıtlı**: `false→true` yapınca Y2 kırmızı, geri
  alınca yeşil. DB istemez (bilerek).
- **SK_* bayrak adları yazılmadı** — hangi bayrakların doğacağı M1-B/C ile
  belli olur; uydurulmadı, kapı adlardan önce kuruldu.
- **Kendi Postgres/Redis örneğimiz kuruldu** (Reader kararı 2026-09-20):
  `initdb ~/sk-data/pg` port 5433, redis port 6380 `~/sk-data/redis`;
  `cryptohighway_sk` + `cryptohighway_sk_test`. Eski hattın kümesi
  **dokunulmadı** (5432 hâlâ ayakta, redis 6379'da 98.867 anahtar duruyor).
- `.env` ve `.env.test` yerel değerlerle yazıldı (gitignore'da).
- **Yol körlüğü temizlendi:** 27 araç dosyasında eski ajanın ev dizini
  `Path.home()`/`$HOME` ile değiştirildi; 12 TypeScript dosyasındaki sabit iOS
  yolu `CHW_IOS_KOK` ortam anahtarına bağlandı (`tsc --noEmit` temiz).

**⏸ Bekleyen**
- `npm test` (473) koşulmadı: `test:prepare` → `prisma migrate reset --force`
  veri yok eden komut olduğu için ajan onaysız koşamıyor. Hedef **kendi** boş
  test veritabanımız (`cryptohighway_sk_test`, port 5433) — üretim değil.
  Reader onayı bekleniyor.
- `pre-push` kapısı: 18 plan kapısının 12'si kırmızı, sebep IOS'takiyle aynı —
  `~/.claude/plans/{fazlar/00-INDEKS.md, PLAN.md, KARNE.md, is-defteri.jsonl,
  play-listeleme-uyum-paketi.md}` ve `~/Documents/CryptoHighwayRaporlari/`
  bu hesapta yok. `M0/defter-kopyala.sh` ile gelecek.
- `~/Documents/CryptoHighwayIOS` **bayat bir kopya** (main @ 36f8aff3); bazı
  plan kapıları hâlâ oraya bakıyor. Karar Reader'ın: yeniden adlandırılsın da
  köprü 2.0 klonunu göstersin mi.

## 2026-09-21 · M1-A5 kapanışı

**Dal:** `sk` @ `d6d970d9` — **uzakta değil** (tek kapı kaldı, aşağıda).

**Testler:** `prisma migrate reset` Reader onayıyla **yalnız**
`127.0.0.1:5433/cryptohighway_sk_test` üzerinde koştu. Sonuç:
**475 süit / 5.127 test → 472 süit · 5.110 test yeşil**, 3 süit (17 test)
kırmızı. Sebep tek ve aynı: `secrets/apple-root-ca/AppleRootCA-G{2,3}.cer`
bu ağaçta yok (`.gitignore`'da `secrets/`). İlk koşu 4 GB heap ile sonda
V8 OOM verdi; 12 GB ile temiz bitti (201 sn) — `test:full` betiğindeki
`--max-old-space-size=4096` bu ağaç için dar.

**Servisler (Reader kararı):** kendi örneğimiz — Postgres `~/sk-data/pg`
port **5433**, Redis `~/sk-data/redis` port **6380**, ikisi de yalnız bu
Mac'e bağlı (`bind 127.0.0.1 -::1`; LAN adresinden bağlantı reddediliyor —
ölçüldü). Eski hattın kümesine dokunulmadı.

**M1-A7 (Reader hükmü):** `asc-gonderim-kapisi`ndan iki commit alındı —
`9bf4e2d7` (sürüm gönderim aracı) ve `f03a59a8` (Apple ile Giriş arızası
ölçümü); beş `docs` commit'i alınmadı. Getirilen betiklerden biri bu ağacın
`@types`ıyla derlenmiyordu, düzeltildi (`fc8c4db4`). ⚠ `tools/prod-yaz/*`
üretimi OKUYAN betikler getirdi; **hiçbiri koşulmadı**.

**Plan kapıları:** 18 kapıdan 12 kırmızıydı → **1**. Defterler geldi,
yollar portatif yapıldı, `CryptoHighwayIOS-anatomi` ve `-gorsel` çalışma
kopyaları kendi klonumuzun worktree'leri olarak yeniden kuruldu, android
park mührü temiz ağaca döndü (719 → 716, gerekçesi `d6d970d9`de).

## AÇIK İSTİSNALAR (Reader hükmü 2026-09-21 · kalıcı istisna yok)

Her biri kendi koşuluyla ölür ve gerekçesi HER KOŞUDA ekrana basılır.

| # | Nöbet | Neden | Kendiliğinden kapanma koşulu |
|---|---|---|---|
| 1 | `anayasa_kapi_kaydi_guard` · GEREK-0697 | Anayasa kaydı esastır; anma `kapi_iddiasi_kapisi.py`nin DOCSTRING'inde, 2026-09-08 düzeltmesinin örneği olarak | GEREK-0697 bir kapının **KODUNA** yazıldığı an düşer (`_kodda_mi()`; yorum/docstring sayılmaz). Mutasyonla kanıtlı. |
| 2 | `build_borcu_guard` | 1.3 treninin kuralı; "398 yap" koruma kuralı 3'ü çiğnetir. 2.0'ın ilk telefon karnesi M1-B5 | Ağaçta `TestFlight N` (N ≥ 2000) commit'i doğduğu an düşer — ilk 2.0 yüklemesi kapıyı geri getirir |
| 3 | `kare_uyumu_guard` | `karne/` versiyonlanmaz; kareler `-uiProbe` koşusuyla doğar, taze klon tanımı gereği kırmızı | Kareler doğarsa dal hiç çalışmaz; doğmazsa **2026-10-05**'te kırmızı yanar (14 gün, koda yazılı) |
| 4 | `lfa_only_launch_kapisi` (Server) · yalnız Y2 | Üretim operasyon kapısı; canlı sunucu okuması koruma kuralı 1'e aykırı. Y1 (kod) her koşuda koşar | `--prod`/`--kanit` ile çağrılınca ya da `SK_YAYIN_HAZIRLIGI=1` ortamında düşer. Mutasyonla kanıtlı. |
| 5 | `kaynak_haritasi_kapisi` (Server) · 2 gönderme | `fazlar/00-INDEKS.md`in andığı `YERLESIM-TABLOSU.md` ve `anatomi-tuvali/SPEC.md` **1.3 arşividir**, 2.0'ın tasarım girdisi değildir (Reader 2026-09-21); eski hesaptan başka hiçbir şey alınmaz | `fazlar/00-INDEKS-2.0.md` doğduğu an (M1-B'de 2.0 kendi kaynak haritasını yazınca) ya da **2026-10-05**. İkisi de mutasyonla kanıtlı. |
| 6 | `sahipsiz_yuzey_kapisi` (Server) · taban 0 → **2** | Taban **bayat kopyada** ölçülmüştü (`~/Documents/CryptoHighwayIOS` = main @ 36f8aff3); köprü 2.0 klonunu gösterince gerçek göründü. `TallySeridi` ve `FootingSerit` **1.3 bileşenleri** (2026-09-14, `inis/gorsel-1`), anayasa o gün sonrası güncellenmedi | 2.0 yüzey haritası bu ikisini **sahiplendiğinde taban 0'a iner** (M1-E iş listesinde). **Mandal çalışıyor:** üçüncü sahipsiz yüzey KIRMIZI (mutasyonla kanıtlı) |
| 7 | `defter_kapisi` K7 (Server) · tek boş anahtar | `defter-hukumleri.jsonl`in 990 kaydından **249'u eski şemada** (`id` yerine `indeks`); K7 `id` okuduğu için hepsi tek boş anahtara çöküyor. 1.3 defteri arşivdir, düzeltilmez | Kimliği **olan** bir yetim ya da boş anahtarlı kayıt **249'u aşarsa** muafiyet düşer (mutasyonla kanıtlı). Eski ajana bildirilecekler listesinde |

**Çözülen (istisna değil, düzeltme):** `sirada_test` — kök sebep ortam bağımlıydı: `KOKLER`'deki sunucu kökü eski makinenin `.claude/worktrees/kusak-0` yoluna çiviliydi, 2.0 klonunda yok; kök çözülmeyince `tools/plan/...` bir üst basamaktan **iOS ailesine** yazılıyordu. Kök artık deponun kendisi (worktree varsa ayrıca eklenir, eski makinede davranış aynı). **14/14 sınav geçti.**

**Eski ajana bildirilecekler:** (1) `~/.claude/plans/defter-hukumleri.jsonl` — 249 kayıt `id` yerine `indeks` taşıyor, `defter_kapisi` K7 hepsini tek yetim sayıyor. (2) `tools/plan/bayat_avi.py` — sunucu kökü worktree yoluna çiviliydi; depo kökü + worktree biçimine çevrildi (bizim çatalda).

**Mandal hareketleri (gerekçeleri commit'lerde):** vakum tabanı 6 → 5 (`bef8b268`) → 6 (`b91bedf3`); android park `rn_src_dosya` 719 → 716 (`d6d970d9`).

## Kaynak haritası — kapandı

`fazlar/00-INDEKS.md`in andığı iki belge (`YERLESIM-TABLOSU.md`,
`anatomi-tuvali/SPEC.md`) **1.3 arşivi** olarak işaretlendi; aranmadı,
kopyalanmadı. Reader hükmü 2026-09-21: eski hesaptan başka hiçbir şey
alınmaz, 2.0'ın anatomisi plan §0.3 + M0 taslaklarıdır. İstisna açık
listede (5) ve iki koşuldan biriyle ölür.

## Apple Root CA — kapandı
`secrets/apple-root-ca/AppleRootCA-G{2,3}.cer` kuruldu (Reader izniyle
apple.com/certificateauthority'den). Doğrulama: Apple'ın PKI sayfası parmak
izlerini metin olarak yayımlamıyor, bu yüzden daha güçlü çapa kullanıldı —
**macOS'un kendi kök deposundaki Apple kopyasıyla bayt bayt aynı**
(G2 `c2b9b042…a050`, G3 `63343abf…9179`). Üç süit yeşile döndü: **37/37**.
Toplam: **475 süit · 5.127 test, hepsi yeşil.**

## Eski bekleyenler
- `lfa_only_launch_kapisi.py` — "prod kanıtı BAYAT (> 7 gün), `--prod` ile
  yenile". Yenilemek **üretimi okumak** demek; koruma kuralı gereği Reader
  demeden koşulmadı. Push bunu bekliyor.
- Apple Root CA sertifikaları (public, apple.com/certificateauthority):
  gelince 3 süit daha yeşile döner.
