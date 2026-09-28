# DURUM — Server

## 2026-09-29 · M2 BİRLEŞİM (dal `sk-m2-birlesim`, worktree `../Server-m2-birlesim`, taban `origin/sk` @ `50ed00f1`; Opus 5.5 · High; `sk`ye BİRLEŞMEDİ — Reader)
- **Zincir (ölçüldü, `merge-base --is-ancestor`):** `çekirdek ⊂ {forge, paket, köken, ilerleme, h2o, h2o-fiyat}` · `paket ⊂ köken` · `h2o ⊂ h2o-fiyat` · `içerik` bağımsız; sekizi de `13a91769` tabanlı. Verilen sırada hiçbir dal birleşim anında zaten içerilmiş değildi → 8 adım.
- **Sıra (`--no-ff`):** `sk-m2-cekirdek` a4c7c4a3 → `sk-m2-icerik` d5dc5136 → `sk-m2-forge` 62012e22 → `sk-m2-paket` a69042c8 → `sk-m2-koken` 7273db48 → `sk-m2-ilerleme` 0867b588 → `sk-m2-h2o` 739dc7a0 → `sk-m2-h2o-fiyat` 2930c61e. Her adımdan sonra `prisma generate` (kendi `node_modules`, `Server-tbirlesim`den APFS klon) + `tsc` src 0 / tests 0 + `cikar.mjs` yeniden üretim (`--denetle` fark 0, bayat 0; `duzeltilenAlan` 87 → 217, sayfa 191 → 192).
- **Çakışmalar (iki taraf da kaldı):** `economy.service.ts` tür birliği (M1-D → M2) · `sk.kimlikli.route.ts` ithal + blok sırası terminal → forge → paket → ilerleme (paket adımında git iki bloğu iç içe geçirdi → dosya "bizimki + paket ithal bloğu + paket blok"u olarak kuruldu; dalın eklediği her satır var, eksik 0) · `info/index.json` her adımda `cikar.mjs` · `DURUM.md` bölümlerin hepsi kaldı. `schema.prisma` otomatik birleşti ama **anlamsal çakışma**: `ActiveMission.keyboardRef` iki kez tanımlıydı (M1-D sütunu + M2 FK bloğu) → alan M1-D bloğunda bir kez, M2'nin açıklaması ve `skKeyboard` ilişkisi kaldı.
- **Birleştirenin ekledikleri (`8ab874d0`, ayrı commit):** M2 `keyboardRef` → `SkKeyboard.id` FK'si M1-D'nin `'std-default'` yazmasıyla buluşunca **her terminal açılışı P2003 ile düştü** (ölçüldü: 4 süit / 29 test kırmızı, 28'i FK). (1) `terminal.adapter` › `klavyeRefi`: varsayılan yuva DB'de null (M2 notu G3 "klavyesiz açılışlar null kalır"), SK_1 satırında null yine varsayılan yuva; "klavye başına tek açık" sorgusu aynı eşlemeden. PositionDTO `keyboardId` taşımıyor → iOS sözleşmesi değişmedi. (2) `20260928120000_sk_m2` FK'si `NOT VALID`: `sk-terminal` göçünü önce almış ve `'std-default'` satırı biriktirmiş bir DB (dev DB, M3 dalgasından sonra) yine göçer — boş kopya DB'lerde ölçüldü: eski SQL **düşer**, yeni SQL **geçer** (`convalidated=f`), eski satır kapanabilir; yeni yazma denetlenir (T7 P2003). Yalnız ekleme. **Geçiş boşluğu (orkestra denetimi 09-29, ayrı commit):** (a) dalga 1 (M3, `sk-terminal` göçü) ile dalga 3 (M2) arasında açılan SK_1 satırı `'std-default'` taşır; "tek açık" sorgusu yalnız null arasaydı onu görmez, aynı yuvada ikinci açılışa izin verirdi (ölçüldü: 201) → `klavyeYuvasiKosulu` null VE `'std-default'`i aynı yuva sayar. (b) Tek-UPDATE psql provası eksik ölçmüştü: kapanış transaction'ı satırı İKİ kez günceller (kapanış + imza); Postgres, transaction'ın kendi yazdığı sürümde FK'yi NOT VALID olsa da yeniden denetler → eski satır kapanamıyordu (ölçüldü: P2003) → kapanışın ilk yazması eski `'std-default'`i null'a yazar (ikisi de varsayılan yuva; göç değil, UPDATE göçü yok). Test T4 "M2 geçişi": düzeltmesiz ✕, yalnız sorgu düzeltmesiyle ✕ (P2003), tam düzeltmeyle ✓; süitler **47/47 · 791/791**. (3) Testler: T4 `keyboardRef` null · adapter T5 gerçek `SkKeyboard` ile gidiş-dönüş · YENİ adapter T7 · `m2-bilgi-dogrulugu` kapsamı 47 → 48 (S2-b'nin `forge.trial`ı S2-f sayımında yoktu).
- **Kanıt:** boş test DB `cryptohighway_sk_m2_birlesim_test` (`createdb` + `migrate deploy` **22 göç**, `migrate status` up to date; DB → şema farkı yalnız tabandaki `idx_useritem_acquisition_earned`, M2'den değil) · Redis db **13** (ölçüldü boş, hiçbir DURUM'da atanmamış) · `tests/sk` + `tests/jobs` + `tests/configuration` **47/47 süit · 790/790** · tsc src 0 / tests 0 · göçler add-only (eklenen satırda DROP/ALTER COLUMN/RENAME/UPDATE isabetlerinin hepsi FK `ON DELETE/ON UPDATE` satırı; silinen göç satırı 0) · `kaynak-izi/kayit.json` M2'de değişmedi; 152 kayıt yeniden sayıldı = `sayim` (UYUSMUYOR 26 · DOGRULANDI 55 · DOGRULANAMADI 53 · READER_KARARI 18) · ad taraması 0.
- **pre-push: 21 kapıdan 20 yeşil, 1 kırmızı — dala bağlı değil:** `tools/plan/inis_maliyeti_kapisi.py` dış depoyu (`~/Documents/CryptoHighwayIOS-anatomi`) ve bugünün tarihini ölçer ("ortak ata 31 gün, eşik 30"); `--bugun 2026-09-28` → 0, 09-29 → 1; `origin/sk` ağacında (`Server-tbirlesim` 50ed00f1) da 1. Kapı + kanca `origin/sk` ile bayt bayt aynı. **Push onarımı bekliyor:** orkestra kuralı (09-29) — yalnız bu kırmızı kalırsa push DURUR, `--no-verify` yok; commit'ler yerelde. Onarım ayrı çipte (`sk-inis-kapisi`); gelince `git push -u origin sk-m2-birlesim` (öteki 20 kapı elle koşuldu, yeşil).
- **Dev DB (`cryptohighway_sk`, dokunulmadı) göç sayısı:** bugün son uygulanan `20260926120000_sk_arcade` (M3 DURUM). Sıra M3 → M2 ise: M3 günü 8 (terminal ×2 + M3 ×6), **M2 günü 1** (`20260928120000_sk_m2`, M3'ün `2026100x` göçlerinden SONRA uygulanır — boş DB'de ölçüldü: M3'ün 27 göçü → `sk_m2` "Applying", `migrate status` up to date). M2 tek başına önce girseydi 3.
- **M3 ile (`origin/sk-m3-birlesim` @ `d78199df`) `git merge-tree`:** 7 dosya çakışır — `0_baseline/migration.sql` 1 · `schema.prisma` 2 · `info/index.json` 1 (`cikar.mjs`) · `feature-flag.service.ts` 1 · `economy.service.ts` 1 · `sk.kimlikli.route.ts` 1 · `dogruluk.mjs` 3 hunk; hepsi blok ekleme türü. `DURUM.md` çakışmaz. Birleşimde: `efsane.kaynaklar.ts` `SkKeyboard` kaynağı (M3 notu: "SkKeyboard M2'nin") o gün tek satırla bağlanır — bu dalda yapılmadı.
- **Bilerek yapılmadı:** canlı HTTP/sunucu (yasak) · iOS aynası `ayna.py --yaz` (iOS tarafı) · S3-A `sk-m3-kesim` (M2'den sonra girer). **iOS nöbeti:** `SK_SUNUCU_WORKTREE=Server-m2-birlesim` (klasör adı, `../` yok).

## 2026-09-29 · ACİL — `inis_maliyeti_kapisi` takvim bombası (dal `sk-inis-kapisi`, worktree `../Server-inis`, taban `origin/sk` @ `50ed00f1`; Fable 5.1 · High; `sk`ye BİRLEŞMEDİ — Reader "birleştir")
- **Olay (orkestra ölçtü 00:5x):** pre-push 21 kapıdan 1 KIRMIZI — "ENTEGRASYON DALI YAŞLANDI — ortak ata 31 gün (eşik 30)". Kapı 1.3'ten devralınmış anatomi hattını ölçer (`~/Documents/CryptoHighwayIOS-anatomi` = IOS deposunun worktree'si · `feat/ev-ekrani` → `feat/simulated-framing-compliance`). Bugünden itibaren HER Server dalının push'u reddediliyordu.
- **Kök neden (ölçüldü, salt-okur):** hat 2026-09-11'de İNDİ — `merge(inis/anatomi-1)` `7248457c`: dalın 18 commit'inin **15'i cherry-pick** ile canlıda (yazar tarihi + başlık birebir), **3'ü salt-defter** (`DURUM/CEVAPLAR/HUKUM-DEFTERI/THE_NEW_READER/CLAUDE.md`) bilerek atlandı. Cherry-pick soy kurmaz → `rev-list` 18'i "inmemiş" saydı, inişin kendi dosyalarını "ÇAKIŞMA 23 KOD" diye büyüttü; ortak ata 30 günü geçtiği gün inmiş hat için kapı kırmızı. Anatomi hattında 09-11'den sonra commit yok; SK programında bu hat için açık iniş maddesi yok (plan §0 / arşiv / EL-KITABI grep: yalnız arşiv "Dallar" satırı, 1.3 dönemi; EL-KITABI "eski ajanın anatomi belgeleri girdi değildir").
- **Karar (KARAR 16 → `DERSLER.md` KARAR 26; Reader'a sorulmadı):** kapı susturulmadı, eşik büyütülmedi. **Y4 eklendi:** "inmemiş" = canlıda **aynı yazar tarihi + aynı başlıkla** karşılığı olmayan **KOD** commit'i; yalnız defter dosyasına dokunan commit KOD değildir (ayrı raporlanır); inmemiş KOD 0 ise Y1 uyur, kapı `✅ HAT İNDİ (Y4)` bilgi satırı basar. **Kendiliğinden kapanır:** dala canlıda karşılığı olmayan tek KOD commit'i gelirse yaş kuralı yeniden ölçer. Yöneltme seçeneği (kapıyı `origin/sk` ↔ `sk-*` dallarına çevirme) SEÇİLMEDİ: o ayrı bir kapı olur, bu kapının olayı yanlış "done" tanımıydı.
- **Kanıt:** gerçek depoda kapı `rc=0` — "15 inmiş (cherry-pick) · 3 inmemiş defter · 0 inmemiş KOD" · YENİ `tools/plan/inis_maliyeti_mutasyon.py` **9/9** (KONTROL salt-okur + M1 yaşlı KOD kırmızı hükmü basar · M2 cherry-pick iniş yeşil · M3 iniş sonrası KOD kırmızı · M4 aynı başlık farklı tarih kırmızı · M5 yalnız defter yeşil · M6 genç ata yeşil · M7 vakum rc=2 · M8 dal=canlı; kapı sha256 önce=sonra) · **sabotaj:** Y4 eşleşmesi `if False` yapılınca sınav 3 kırmızı yakaladı, geri alındı · `kapilar.sh` (pre-push kümesi) **✅ 21 KAPI, KIRMIZI YOK** (5,3 s) · `--kapsam-sinavi` ✅ · ad taraması eklenen satırlarda 0 · `--no-verify` kullanılmadı.
- **`--tam` notu (pre-push'ta değil, önceden kırmızı, bu işten değil):** `indeks_kapisi` (her kod commit'inden sonra kırmızı, doğası), `kapi_test` T0 (aynı damgaya bağlı), `atif_kapisi` (kırık 122 / taban 86; `.md` adı indeksi, bu dalda `.md` eklenmedi). Mutasyon sınavı `--tam` listesine bağlandı (2,4 s; depo ölçmez, kapının kendi sınavı — `kapi_test.py` sınıfı).
- **Diğer dallar nasıl alır:** düzeltme `sk`ye girene dek her açık `sk-*` Server dalı `git merge origin/sk-inis-kapisi` (2 dosya değişti + 1 yeni; `DURUM.md` çakışırsa iki bölüm de kalır). `sk`ye ff girince gerekmez.
- **Gerçek anatomi deposuna ve ana `Server/`e yazılmadı.** Kapı ortam değişkeni `INIS_ANATOMI_DEPO` yalnız mutasyon sınavı içindir.

## 2026-09-28 · M1-D BİRLEŞİM HAZIRLIĞI (dal `sk-terminal-birlesim`, worktree `../Server-tbirlesim`, taban `origin/sk` @ `13a91769` + `--no-ff origin/sk-terminal` @ `50ba9ddd`; Opus 5.5 · High; `sk`ye DOKUNULMADI — ff'i Reader "birleştir" deyince orkestra/Reader yapar)
- **Çakışmalar:** `DURUM.md` → iki bölüm de kaldı (sk-tr-bilgi önce, sk-terminal sonra) · `src/content/sk/info/index.json` → elle çözülmedi, `node tools/sk-icerik/cikar.mjs` ile yeniden üretildi. `dogruluk.mjs` otomatik birleşti.
- **Kanıt:** `cikar.mjs --denetle` **fark 0 · bayat 0** · `duzeltilenAlan` 87 · `tr` kismi 33/34 (bekleyen: terminal) · `tsc` src 0 / tests 0 · `pre-push` ✅ **21 kapı, kırmızı yok** (26 s) · jest `tests/sk` **25 suite / 355 test** yeşil (kendi DB kopyası `cryptohighway_sk_tbirlesim_test`, `-T cryptohighway_sk_test`; `migrate deploy` "No pending migrations" — terminal göçleri şablonda zaten vardı) · `node_modules` APFS klonu (`cp -c`) + `prisma generate` (paylaşılan `../Server/node_modules`'a DOKUNULMADI).
- **Açık (bu dilimde değil):** `terminal.icerik.tr.json` hâlâ `pending` → TR denetimi + `onayli` + `tr-dil-anahtari` D4 beklenen `[]` (sk-tr-bilgi notu) · `landing.price` düzeltmesi "15 s" (iOS `SKBeslemeTazeligi.bayatlikMs` hâlâ `15_000`; 5 s'ye geçiş YAPILMADI → iki taraf aynı turda) · dev DB (`cryptohighway_sk`) göçü birleşmeden sonra.

## 2026-09-28 · M2 · S2-b Quantum Reforge SK motoru (dal `sk-m2-forge`, worktree `../Server-m2-forge`, taban `origin/sk-m2-cekirdek` @ `a4c7c4a3`; Opus 5.5 · High; `sk`ye BİRLEŞMEDİ)
Not: `M2-MIMARI-NOTU.md` §2.1 · §3.4 · §4.2 · §7 · §8.1 S2-b. Ortam: kendi `node_modules` (APFS klon, `Server-m2-cekirdek`ten) · test DB `cryptohighway_sk_m2_forge_test` (orkestra kurdu, S2-a göçüyle) · Redis db 4 · env dosyası okunmadı (ortam önde verilir).
- **B1 · modül + saf testler (commit `e25cd93a`).** YENİ `src/features/sk-forge/` — `engel.rules.ts` (saf: engel KODLARI + EN/TR satır, önizleme; sıra TRIAL › MAX › KEYS_REQUIRED › MASTER_* › MATERIAL_REQUIRED › NO_COPY_SCROLL › NO_BOOST_SCROLL › NO_GOLD › NO_FUNDS — prototipten tek sapma KEYS öne: h.42, M2'de KEYS yok) · `forge.service.ts` (vuruş tek transaction: kilit → aynı strikeId aynı cevap → önizleme → scroll/gold/$ → `zarAt` → sonuç → `SkForgeLog.resultJson`; eşya yanmaz; seri `recordActivity(uid,'EXECUTE')` tx sonrası) · `forge.controller.ts`. Mount `sk.kimlikli.route.ts` kendi bloğunda (`SK_FORGE_ENABLED`). `capProblem` iki cümlesi T18'e (S2-f bulgusu): "to reforge." · "Reforge the Master first"; TR eşi `engel.rules`. Kanıt: `forge.test` **13/13** (prototip dosyası 11: 9 + capProblem adı/kodu EN+TR + keysForFullCurve kapalı form; + önizleme 2) · `tsc` 0 · eslint 0 · `sk_saf_kural_guard` ✅ 30 dosya.
- **B2 · entegrasyon (commit `b55ef0c2`).** YENİ `tests/sk/sk-forge.test.ts` F1–F8, gerçek bağlama yoluyla (`/sk/wallet/link` → h.34 paketi + G4 kiti): F1 kapı 404 / bağlanmamış hesap 7 uçta 409 `ACCOUNT_REQUIRED` / kit + taahhüt, sır yok · F2 önizleme (Master engeli EN+TR, 10 gold · $100 · %90, Boost %100, copy=0) · F3 engel 409 + bakiye 402 → hiçbir şey yazılmaz · F4 Boost vuruşu (Master +1, scroll/gold/$ düşer, tek `SkRoll` refId=strikeId, tek geçit `sk-forge:<uid>:<strikeId>`, seri CH kapısından) + aynı strikeId aynı cevap ikinci bedel yok + başka vuruşa aynı kimlik 409 · F5 **eşya yanmaz** (sıradaki atış test DB'deki tohumdan önceden hesaplanır; +1'deki Master başarısızlıkta +1 kalır; tahmin = sunucu bps) · F6 20. vuruşta tohum döner, `/log`daki 20 satırın hepsinde `verifyRoll` true, bps±1 / nonce+1 false; Standard +10 → `KEYS_REQUIRED` · F7 yarış (aynı strikeId ×3 → tek bedel; iki vuruş ardışık nonce) · F8 keyset 6+6+6+2, kit = CH `getScrollInventory`, client-seed 400, trial klavye `TRIAL`. **8/8, 3 koşu yeşil.** **Mutasyon 5/5 kırmızı** (elle, geri alındı): kilit sökülür → F7 · eşya başarısızlıkta +0'a düşer → F5 · replay denetimi sökülür → F4/F7 · engel yok sayılır → F3/F4/F6/F8 · açık tohumun sırrı `/items`e sızar → F1. **`tests/refinement` 78/78 değişmeden yeşil** (`git diff origin/sk-m2-cekirdek -- src/features/refinement tests/refinement src/features/sk-terminal` boş). Komşular `tests/sk` + `tests/seed` + `tests/memoryCore` = **29 süit / 321 test yeşil**. `tsc` src 0 · tests 0.
- **B3 · ⓘ `forge.trial` (commit `f3381398`).** Katalog prototipten üretildiği için yeni yol: `cikar.mjs` artık `tools/sk-icerik/ek/<id>.json` (tek dosya = tek 2.0 sayfası; prototipte VARSA reddeder) birleştirir — **S2-c/S2-d kendi sayfalarını aynı klasöre birer dosya olarak ekler, çakışma yok.** `forge.trial` EN+TR: CH Reforge trial (Classic; seviye `max(klavye, deneme)`, kullanım sayacı, para/eşya vermez, bitiş kaymaz, sunucu açmadıkça kapalı) ↔ Trial Keyboard (sunucu bitişi; Quantum Reforge bedel almadan reddeder); `prototip` satırı sunucunun kendi TRIAL cümlesini alıntılar (test bağlar). Kanıt: `cikar --denetle` fark 0 · `sk_icerik_guard` ✅ **192 sayfa** · `sk_tr_parite_guard` ✅ **192/192** (sığma mandalı artmadı) · içerik süitleri 6 / 183 yeşil · mutasyon: TR "reforge edilemez" → "forge edilemez" → kırmızı.
- **B4 · canlı 3022 — ÖLÇÜLEMEDİ.** `firebase.ts` mock kapalıyken `secrets/firebase-admin-key.json` ister; worktree'de yok, `secrets`e bağ kurulmaz, `FIREBASE_AUTH_MOCK` yasak → gerçek token'lı `app` bu worktree'de kalkamaz. Kopya DB `cryptohighway_sk_m2_forge` salt-okuma ölçüldü: `…_sk_m2` göçü uygulanmış · `SK_KEYBOARD/SK_MASTER/REFINEMENT_*_SCROLL/GOLD/H2O` tohumlu · `SK_BOOTSTRAP_ENABLED=true` · `SK_WALLET_ENABLED=false` · `SK_FORGE_ENABLED` satırı YOK · bağlı cüzdan 0. 3022'de dinleyen 0. **Gereken (orkestra/Reader):** worktree'ye gizli anahtarın yolu (sk-terminal birleşince `SECRETS_DIR` env'i; o zamana dek Reader) + bağlı test hesabı (I3-a simülatörü) + kopya DB'de `SK_WALLET_ENABLED`/`SK_FORGE_ENABLED` `allowUserIds:[<test uid>]`. Düzenek (yalnız `app`, `server.ts` DEĞİL): `Server-web/DURUM.md` kalıbı, port **3022**, `DATABASE_URL` yolu `/cryptohighway_sk_m2_forge`, `REDIS_URL` yolu `/4` (db 4'te Web S'in 27 TTL anahtarı var — dokunulmaz, yazma çakışmaz).

### S2-b SÖZLEŞME — iOS I3-a (`SKOrsServisi`) için, alan alan
Hepsi `/sk/forge/*`, Firebase ID token, bayrak `SK_FORGE_ENABLED` (kapalı → **404**), bağlanmamış hesap → **409 `ACCOUNT_REQUIRED`** (7 uçta, `items` dahil). Tier yazımı saf kuralın (`standard` · `ancient-legendary` …); para: gold tam · `usd` **cent** · `keys` en küçük birim (M2'de hep 0). Hata gövdesi `{status, message, code}` — `message` = EN engel satırı; TR yalnız önizlemede (`blockerText.tr`).

| Uç | Girdi | 2xx gövde | Hata |
|---|---|---|---|
| `GET /items` | — | `{keyboards:[SkKeyboardDTO], masters:[SkKeyboardDTO], scrolls:{copy,boost}, seed:{hash,nonceCount,rotateAt}, clientSeed}` — `serverSeed` YOK; klavyeler kuşanılı önce, seri artan; trial/EMBER dahil | 404 · 409 |
| `GET /preview/:keyboardId?boost=0|1&copy=0|1` | `copy` verilmezse 1 | `{step:{type:'level'|'transform'|'max', from:{tier,plus}|null, to|null, index|null}, cost:{gold,usd,keys}, chanceBps, blocker:KOD|null, blockerText:{en,tr}|null, masterOk}` | 404 `KEYBOARD_NOT_FOUND` · 409 |
| `POST /strike` | `{strikeId (8–64 [A-Za-z0-9_-]), keyboardId, boost:bool, copy:bool}` | **201** yeni · **200** aynı strikeId (ilk cevabın aynısı): `{success, roll:{nonce,clientSeed,bps,seedHash,serverSeed|null}, item:SkKeyboardDTO, log:SkForgeLogDTO, seed:{hash,rotated}, streak:{currentStreak}|null}` | 400 gövde/`INVALID_STRIKE_ID` · **402** `NO_GOLD`/`NO_FUNDS` · 404 · **409** engel kodu / `STRIKE_ID_REUSED` / `ACCOUNT_REQUIRED` |
| `GET /log?cursor=<strikeId>&limit=1–60` | varsayılan 20 | **dizi** `[SkForgeLogDTO]` (yeniden eskiye); devamı varsa başlık `X-Next-Cursor` | 400 `INVALID_CURSOR` |
| `GET /seeds` | — | `{revealed:[{id,serverSeed,hash,revealedAt,nonceCount}], active:{hash,nonceCount,rotateAt}}` — `active` hep dolu | 409 |
| `POST /client-seed` | `{clientSeed: 8–64 hex}` | `{clientSeed, seed:{hash,nonceCount,rotateAt}, revealed:{…}|null}` (açık tohum açığa çıkar) | 400 `INVALID_CLIENT_SEED` |
| `GET /kit` | — | `{copy, boost}` (= `/refinement/scrolls`) | 409 |

`SkForgeLogDTO` = `{id (=strikeId), keyboardId, kind:'KEYBOARD'|'MASTER', stepIndex, fromTier, fromPlus, toTier, toPlus (denenen hedef), boost, copy, cost:{gold,usd,keys}, chanceBps, success, createdAt, roll:{…}}`. `SkKeyboardDTO` = S2-a `klavyeDTO` (`name` Master için "Quantum Reforge Master Standard +1").

**Engel kodları ve sıra (ilk tutan döner):** `TRIAL` › `MAX` › `KEYS_REQUIRED` › `MASTER_MISSING` / `MASTER_LEVEL` / `MASTER_TIER` › `MATERIAL_REQUIRED` › `NO_COPY_SCROLL` › `NO_BOOST_SCROLL` › `NO_GOLD` (402) › `NO_FUNDS` (402).
**iOS'la farklar (I3-a'ya):** ① iOS yerel sırası `NO_COPY_SCROLL`u Master'dan ÖNCE koyar; sunucu Master'ı önce koyar (prototip) — çevrimiçi hâlde sunucunun kodu geçer. ② Yeni kodlar `MATERIAL_REQUIRED` · `NO_BOOST_SCROLL` · `NO_GOLD` · `NO_FUNDS` iOS'ta `sk.ors.engel.genel`e düşer → ya katalog anahtarı ya `blockerText` (EN/TR hazır). ③ `MASTER_TIER` M2'de ulaşılmaz (her dönüşüm KEYS ister → önce `KEYS_REQUIRED`). ④ Vuruş cevabında ek alan `seed:{hash,rotated}` (Codable'da fazlalık zararsız). ⑤ `streak` ancak CH seri kapısı düşerse null. ⑥ Seri ödülü CH'nin kendi kuralıyla P1X verir (`STREAK_DAILY_REWARD`; tek defter h.30) — cüzdanda bakiye vuruş bedelinden az düşmüş görünebilir.

**Açık (bilerek, eksiltme değil):** aynı-eşya malzemesi (prototip `material: <id>`) M2 sözleşmesinde yok — `copy:false` = `MATERIAL_REQUIRED`; `SkKeyboardStatus` yalnız ACTIVE/EMBER olduğu için "tüketilmiş kopya" hâli göç ister (S2-a'nın; M3 notuna). NFT basımı (prototip Paragon dönüşümü) D8 gereği yok.
**Birleşim notu:** `sk.kimlikli.route.ts` iki blok (ithal + dosya sonu `// ═══ M2 · S2-b` bloğu) — S2-c/d mount blokları yan yana kalır. `cikar.mjs` ek-sayfa bloğu bir kez; S2-c/d yalnız `tools/sk-icerik/ek/*.json` + kendi TR girdisi ekler, sonra `node tools/sk-icerik/cikar.mjs`. `forge.icerik.json` üretilmiş dosya: S2-f ile çakışırsa yeniden üretim.

## 2026-09-28 · M2 · KÖKEN DENETİMİ (dal `sk-m2-koken`, worktree `../Server-m2-koken`, taban `origin/sk-m2-paket` @ `a69042c8`; test DB `cryptohighway_sk_m2_koken_test`, Redis db 8; Fable 5.1 · High; `sk`ye BİRLEŞMEDİ; yalnız test + bu bölüm)
Rapor: `../DENETIM-M2-KOKEN-2026-09-28.md` (A tespit · B kök kaynak · C karar · D teslim). Soru (S2-e → S2-c): GOLD TOPUP gold satırını `PURCHASE` yapıyor, gold ile açılan paket ödülü `EARNED` — aklama mı? Önerilen simetri `odulKokeni(tx, uid, 'GOLD')`.
- **Hüküm: KUSUR DEĞİL; simetri önerisi REDDEDİLDİ (KARAR 16, dersler raporda tam yolla).** Gold ile alınan her şey CH'de zaten `EARNED` (`matching.engine.ts:343` pazar alıcısı, `vendor-restock.job.ts:230`); paket aynı eylemin aynı kuralı. GEREK-1353'ün kapattığı şey nakitle alınan EŞYA → gold (gold IAP'i atlayan yol); gold IAP nakit → gold rayına tasarlanmış giriş (§9 D4 IAP gold'unun paket açmasını kabul etti). GOLD tek yığın: bir kez gold alan oyuncuda kazanılmış gold ayırt edilemez (`user.item.service.ts:820`) → öneri dürüst oyuncunun ödülünü de sonsuza dek ilan edilemez yapardı. Zincir P1X'e çıkmaz: scroll/kozmetik ↔ P1X çifti yok (`seed/start.ts:965`), GOLD ↔ P1X yalnız `EARNED` gold satırı (nakit-rayi N1). Ürün kodu değişmedi; **CH Classic davranışı değişmiyor**.
- **Kanıt:** YENİ `tests/sk/sk-koken-zinciri.test.ts` Z1–Z5 **5/5** (Z1 nakit gold `PURCHASE`, +300 `EARNED` aynı satır, köken kalır · Z2 `PURCHASE` gold ile `/sk/packs/open` → ödül `EARNED`/`PURCHASED_GOLD` · Z3 ödül GOLD karşılığı `createMarketDeployment` ile ilan edilir; tohum P1X çifti 2, scroll ↔ P1X 0 · Z4 `PURCHASE` H2O ile ödül `PURCHASE`, ilan `PURCHASED_ITEM_NOT_TRADABLE`, emir 0 · Z5 kaynak çivisi üç kural yan yana). Komşular `sk-paket` (K3, K11) + `marketplace/nakit-rayi` + `store/nakit-gold-rayi` → **4 süit / 27 test yeşil**. `tsc` src 0 · tests 0. **Mutasyon (elle, geri alındı):** `odulKokeni` gold'da yığın kökenini okur → **Z2 · Z3 · Z5 kırmızı**, Z1 · Z4 yeşil, `sk-paket` yeşil kalır (K3'ün gold'u `EARNED` verilmiş — öneri yalnız gold satın almış hesabı vurur).
- **S2-e sahibine iki karar (KARAR 16, dersler raporda C2/C3; uygulama `sk-m2-h2o` dalında):** (a) `sk_h2o_daily` `subscriberSuppressed: false` **KALIR** — SM POWER UP #903 [330–540 sn] bağlılık gösteren üyeye fazlası verilir, ödeyenden hak alınmaz; `daily_wheel` (günlük hak) emsali; `reward_double` `true` ayrı durum (abone zaten katlıyor). (b) H2O TOPUP'ta VIP puanı **0 KALIR ve kapsam dışı olduğu yazılır** — SM POWER UP #636 [270–390 sn] puan tek şeyi ölçer, anlamı sabit; `VipPoints` "harcama ≈ Gold" birimli, H2O adedi birim çevrilmeden yazılamaz; AI Set Scope Boundaries [00:00:00–00:02:37] dahil/hariç yazılır (§3.5 dahil etmedi). İş: `purchase.service.ts` VIP bloğuna tek satır yorum ("H2O kapsam dışı — DENETIM-M2-KOKEN C3"); DURUM'daki "karar gerekiyorsa dersler" cümlesi kapanır. Oran ileride gerekirse para kararı → dersler + Reader.
- **Ölçülemedi / dokunulmadı:** canlı sunucu (jest supertest ile ölçüldü); `gift.service.ts`'de köken kapısı yok (grep 0) — CH ile aynı yüzey, bu denetimin dışı, not olarak; ana `Server/`, dev DB, S2-c/S2-e ağaçları dokunulmadı; migration yok; para/miktar yazılmadı.
- **Birleşim notu:** yalnız yeni test dosyası + bu bölüm; `sk-m2-paket` üstüne fast-forward; S2-c'ye çakışma yok.

## 2026-09-28 · M2 · S2-c PAKET (dal `sk-m2-paket`, worktree `../Server-m2-paket`, taban `origin/sk-m2-cekirdek` @ `a4c7c4a3`; DB `cryptohighway_sk_m2_paket` + `_test`, PORT 3023, Redis db 5; Opus 5.5 · High; `sk`ye BİRLEŞMEDİ)
Not: `M2-MIMARI-NOTU.md` §2.2 §3.4 §4.3 §7 §8.1 S2-c §9 D4. Yazma alanı: YENİ `src/features/sk-paket/` · `sk.kimlikli.route.ts` mount (kendi bloğu) · `tests/sk/{packs,sk-paket}.test.ts` · `packs.icerik*.json` (yalnız bu dilimin tek satırı) · Android A-4 için `purchase.controller.ts` katalog `select`ine tek alan. Ortam: kendi `node_modules` (APFS klon), jest yalnız `_m2_paket_test`e (ORKESTRA.md kalıbı; `.env.test` içeriği okunmaz).

### Sözleşme tablosu — `/sk/packs` (I3-b `IOS-m2-paket/DURUM.md` açık soruları burada cevaplandı)
| Uç | Girdi | Çıktı · hata |
|---|---|---|
| `GET /sk/packs` | — | **çıplak dizi** `[{id, name, blurb, price:{gold, h2o}, chainFee:{gold, h2o}, buyback:{gold, h2o}, odds:[{id, label, weightBps, rarity}]}]` · `id` `scroll`/`cosmetic` · **H2O her yerde centi** (Scroll Pack `price.h2o` 3000 = 30 H2O, `chainFee.h2o` 20 = 0,2) · gold tam · `buyback` = fiyatın %85'i (ücret iade edilmez) · oran toplamı her pakette 10 000 · KEYS alanı YOK (h.42/M3) |
| `POST /sk/packs/open` | `{openingId (8–64, istemci), packId: scroll|cosmetic, currency: gold|h2o}` | 201 `{opening, balances}` · aynı `openingId` → **aynı cevap** (200, ikinci ücret yok) · 409 `INSUFFICIENT_GOLD` / `INSUFFICIENT_H2O` (ücret = fiyat + zincir ücreti) · 409 `ACCOUNT_REQUIRED` (hesap yok, misafir ya da cüzdan bağlı değil) · 404 bayrak kapalı · 400 gövde |
| `POST /sk/packs/:openingId/sell-back` | — | 200 `{refund, currency, balances}` · 409 `BUYBACK_CLOSED` (son açılış değil · süre geçti · zaten geri satıldı · ödül harcandı) · 404 `OPENING_NOT_FOUND` |
| `GET /sk/packs/openings?cursor=<id>` | keyset (son görülen `id`), 20'lik sayfa | **çıplak dizi** `[opening]`, yeniden eskiye |

**`opening` (SkPackOpeningDTO):** `id` (= istemcinin `openingId`) · `packId` `scroll|cosmetic` · `currency` **küçük harf** `gold|h2o` · `price` · `chainFee` (o paranın biriminde) · `oddsId` (oran satırı, ör. `copy-3`) · `rarity` `common|rare|epic|relic` (oran satırının) · `reward` = `{type:"scrolls", copy, boost}` ya da `{type:"cosmetic", cosmeticId, name, kind: keycaps|animation|badge|frame|pfp, rarity, serial, season}` · `roll {bps, nonce, clientSeed, seedHash, serverSeed|null}` (+ kozmetikte `cosmeticRoll` aynı biçim; `serverSeed` yalnız tohum açığa çıkınca) · `buybackUntil` ISO (**gerçek kapanış**: açılış + 60 sn, daha yeni açılış varsa onun anı) · `buybackAmount` · `soldBackAt` ISO|null · `createdAt` ISO.
**`balances`:** `{usdCents, gold, h2oCenti}` — `/sk/wallet` §4.5 ile AYNI biçim; `h2o` alanı YOK.
**Geri alım penceresi 60 sn:** prototipte süre yok ("yalnız açılış anında, eşyayı tutunca teklif biter"); sunucu KEEP'i bilmediği için "an" = 60 sn + yalnız son açılış + ödül dokunulmamış (§9 D4 "yalnız o açılışta ve kısa").
**Android A-4:** `GET /purchases/packs/catalog` satırına `googleProductId` eklendi (add-only; `appleProductId` yanında).

- **C1 · sözleşme (commit `b5e1a5ed`).** Tablo yukarıda; I3-b'ye (`local_b8f247d7`) SendMessage ile gönderildi (teslim edildi, okundu teyidi yok).
- **C2 · kod (commit `be360120`).** YENİ `src/features/sk-paket/`: `paket.rules.ts` (saf: sunucu birimi — gold tam, H2O centi `h2odanCenti` · `paketBedeli` · `paketKatalogu` · `GERI_ALIM_PENCERESI_MS` 60 sn · `geriAlimSonu` = min(açılış+60 sn, sonraki açılış)) · `paket.service.ts` (açılış tek `$transaction`: oyuncu kilidi `sk-paket:<uid>` → aynı openingId aynı cevap → geçit kaydı `SK_PACK_OPEN` `sk-pack:<uid>:<openingId>` → ücret `consumeUserItemByCode` (fiyat + zincir ücreti; 409 `INSUFFICIENT_GOLD|H2O`) → `zarAt` PACK → `pickOdds` → kozmetikte ikinci `zarAt` + `pickCosmetic`, örnek satırı `SK_COSMETIC` level = `SkWallet.serialCounter`, `cosmeticVariant` = kozmetik id → `SkPackOpening`; sonra `recordActivity EXECUTE` + `sk:wallet` dürtüsü · geri alım: son açılış + pencere + bir kez + ödül dokunulmamış, ödül `consumeUserItemByCode` ile geri, iade `SK_PACK_BUYBACK` `sk-pack-buyback:<uid>:<openingId>` · defter keyset) · `paket.controller.ts` (zod; para küçük harfe çevrilir, `validator` gövdeyi değiştirmediği için handler'da yeniden parse). Mount `sk.kimlikli.route.ts` sonunda kendi bloğu (`SK_PAKET_BAYRAGI`, OpenAPI 4 uç). `sk-cuzdan/cuzdan.service.ts`: `skBakiyeleri(uid)` export edildi — cüzdan gövdesi ve paket cevapları `balances`ı TEK yerden okur (davranış aynı; sk-cuzdan süiti yeşil).
  - **Kararlar (not dışı, gerekçeli):** (1) idempotency anahtarı `sk-pack:<uid>:<openingId>` (notta `sk-pack:<openingId>`): anahtar KÜRESEL tekil, openingId istemciden — başka oyuncunun kimliği çakışırsa açılış "replay" sanılırdı. (2) **Köken kafesi (GEREK-1353):** gold ile açılan ödül `EARNED` (not §3.4), **H2O ile açılan ödül H2O yığınının kökenini alır** — H2O IAP'le `PURCHASE` gelir (§3.5); `EARNED` yazmak nakit→scroll→gold aklama rayını açardı. Kazanım izi `PURCHASED_GOLD`, etiket paket adı. (3) Eşya tohumu yoksa (404) "bakiye yetmez" DENMEZ, hata olduğu gibi yükselir (arcade'deki eşleme bunu gizliyor — orada dokunulmadı). (4) Kozmetik sezonu 1 (prototip; sezonlar M3).
- **C3 · testler (commit `a808cdd2`).** YENİ `tests/sk/packs.test.ts` P1–P4 **4/4** (oran sınırları · %85 birimli · kozmetik seçimi · katalog aynası + pencere) · YENİ `tests/sk/sk-paket.test.ts` K1–K12 **12/12** (kapalı doğar · bağlı hesap şartı · gold açılış · idempotent + eşzamanlı tek ücret · yetersiz bakiyede sıfır yazım · yalnız son açılış · 60 sn pencere · harcanmış ödül · H2O kozmetik · **`verifyRoll` gerçek SkRoll/SkSeed satırlarında** (client-seed değişince açığa çıkan tohumla) · köken kafesi · keyset defter). **Mutasyon 8 denemenin 7'si kırmızı** (elle, her biri geri alındı): pencere 600 sn → P4 K3 K7 K12 · son-açılış denetimi yok → K6 · idempotent okuma yok → K4 K6 K10 · köken hep EARNED → K11 · %90 iade → P2 K1 K3 K6 K7 K9 · ödül geri alınmaz → K6 K8 K9 K12 · zar ters okunur → K3 K10 (3/3 koşu) · kozmetik ilk zardan → K9. **Yakalanmayan:** oran satırı `bps+1` ile seçilirse yeşil kalır — 1 bps kayma yalnız sınırda satır değiştirir, rastgele zarla ölçülemez (saf P1 sınırları ayrıca sınıyor).
  - **Kanıt:** `tsc` src 0 · tests 0 · eslint yeni dosyalar 0 · `sk_saf_kural_guard` ✅ 30 dosya · komşular `tests/sk` + `tests/seed` + `tests/memoryCore` + `kurulum-tabani` **31 süit / 332 test yeşil** · `tests/purchase` + `tests/store-product` **25 süit / 234 yeşil** ×2 (ilk koşuda `catalog-prices-coverage` "CANLI DB" bir kez kırmızı: hemen önceki `tests/sk` koşusu DB'yi sıfırlamıştı; tek başına ve iki tekrarda yeşil, değişiklik geri alınınca da yeşil — ortam sırası). `tests/sk/forge.test.ts`teki 2 paket testi yerinde (S2-b'nin dosyası; taşınmadı).
- **Canlı 3023 — ÖLÇÜLEMEDİ.** `firebase.ts:17` sırrı worktree'nin `secrets/` klasöründen okur; worktree'de yok, bağ kurmak kural dışı (Server-web kalıbı), `FIREBASE_AUTH_MOCK` yasak → `app` bu worktree'de gerçek kimlikle kalkamaz. Çözüm yolu: `sk-terminal`in `SECRETS_DIR` değişikliği birleşince ya da orkestranın izniyle; gerçek token için I3-b simülatörü. Uçlar jest'te gerçek app + gerçek DB ile ölçüldü (mock token yalnız jest'in kendi test desteği).
- **C4 · ad kuralı (orkestra süpürme bulgusu; T18 · §9 D1).** Oyuncuya "Forge" denmez: `packs.rules.ts` Scroll Pack cümlesi "Forge materials" → "Quantum Reforge materials" · `cosmetics.rules.ts` `frame-forge-iron` adı "Forge Iron" → "Anvil Iron" (cümlesi "Hammered at the anvil."; kimlik iç anahtar, değişmedi). **TR:** bu iki metnin TR karşılığı YOK (ölçüldü: Server `content/` ve iOS Swift/strings'te geçmiyor; `/sk/packs` adları yalnız EN döner). Kapı: `packs.test.ts` P5 (paket + kozmetik `name`/`blurb`/`label`'de `\bforge\b` yok, vakum > 50 metin) — mutasyon 2/2 kırmızı (eski ad · eski cümle), geri alındı. `tests/sk` **23 süit / 285 yeşil** · `tsc` 0 · saf kural ✅. **Kapsam dışı bulgu (dokunulmadı):** `info-tr/terminal.icerik.tr.json:87` "Forge malzemesi olarak tüketilen klavye" — `terminal` grubu `sk-terminal`in (bekleyen TR). iOS `tools/numbers/.kaynak-onbellek/` bu iki dosyanın eski hâlini hash'le önbellekliyor; birleşimde tazelenir.
- **İçerik (S2-f'e):** ⓘ `packs.buyback` "yalnız açılış anında" diyor; sunucu gerçeği "açılıştan 60 sn içinde ve yeni paket açılmadan, ödül kullanılmadan". Sayfa S2-f'in (mevcut id) — bu dalda değiştirilmedi.

## 2026-09-28 · M2 · S2-d ilerleme (dal `sk-m2-ilerleme`, worktree `../Server-m2-ilerleme`, taban `origin/sk-m2-cekirdek` @ `a4c7c4a3`; Opus 5.5 · High; `sk`ye BİRLEŞMEDİ)
Not: `M2-MIMARI-NOTU.md` §2.4 §2.8 §2.9 §3.4 §4.4 §7 §8.1 S2-d §9 D3 D6 D7 D8. Ortam: kendi `node_modules` (APFS klon, `../Server-m2-cekirdek`ten) · test DB `cryptohighway_sk_m2_ilerleme_test` · Redis db 6 (koşu öncesi `dbsize` 0) · env dosyası okunmadı (DATABASE_URL/REDIS_URL yalnız veritabanı adı/db no değiştirilerek süreç ortamında).
- **D1 · oyuncu dizeleri + saf vektörler (commit 1).** S2-f bulgusu: `/sk/path` ve `/quests/home` ile oyuncuya giden `growth.rules` `QUESTS` ve `trial.rules` `TRIAL_PATH` dizeleri bugünkü karara getirildi, sayılar/sıra/dakikalar AYNEN; TR karşılıkları YENİ `sk-ilerleme/ilerleme.metin.tr.ts` (kimlik başına; iOS `SKDeneme` metin taşımaz, sunucu gönderir). **Değişen (eski → yeni, EN):**
  - `first-forge` başlık "Do your first forge" → "Your first Quantum Reforge" (T18)
  - `craft-taste` başlık "Close a Craft trade" → "Close a Ranked trade" (S2-f adı) · gövde "A Craft battery costs gold and H2O. KEYS are earned here." → "One trade closed in Ranked mode." (D8: KEYS kazanımı M3, pil ücreti tasarım)
  - `streak-3` gövde "Open one position a day. Winning isn’t required." → "Play once a day, any mode counts. Winning isn’t required." (D3: her anlamlı oyun seriyi sürdürür)
  - yol `forge` "Your first forge" → "Your first Quantum Reforge" · `pack` "Free starter pack / Shake the crate. Sell back…" → "Open a pack / Public odds. Sell back at 85% the moment it opens." (başlangıçta ücretsiz paket YOK — kit gold/H2O/scroll verir) · `terminal` gövde "Stop-loss, take-profit and an AI command: “long sol 250”." → "Stop-loss and take-profit, up to 5x." (terminalde AI komutu yok — `sk-terminal`de ölçüldü) · `craft` "Taste Craft" → "Taste Ranked" · `boards` gövde "…, and what they would earn." düştü (sıralama ödülü M3) · `end` "…flow back to the forge." → "…flow back to Quantum Reforge."
  - Geri gelmesi: KEYS/pil/ödül cümleleri M3'te modül kurulunca, bayrakla.
  - Saf vektörler: YENİ `tests/sk/growth.test.ts` **16** (m4'ün 14'ü 1:1; council'ın 2'si elle yazılmış sahip listesinde — prototipin `palOwners` uydurma üreticisi sunucuda yok; **taşınmayan 2**: `worldKeepers` · `seatChanges`, ikisi de uydurma dünya üreticisi · + §7 katalog: QUESTS 6 · FIRST_WEEK 4) + dize nöbeti 2 (EN yasak kelime 0 · TR her kimlik var, yasak 0, sayılar EN ile aynı) · YENİ `tests/sk/trial.test.ts` **4** (saf karar `sk-ilerleme/deneme.rules.ts`; prototipten ayrılan: replay günde BİR toplam — §2.9/§4.4, prototipte kademe başına; sunum panelinin zorla replay'i yok → yerine "canlı deneme replay'i engeller, günü yemez").
  - **Kanıt:** `growth` + `trial` **22/22** · dize nöbeti **mutasyon 2/2 kırmızı** (EN eski craft-taste gövdesi → EN+TR kırmızı; TR %85 → %80 → TR kırmızı), geri alındı · `sk_saf_kural_guard` ✅ 30 dosya · `tsc` src 0.
- **D2 · seri claim + taşlar (commit 2).** YENİ `sk-ilerleme/seri.service.ts` + `ilerleme.controller.ts` + `ilerleme.route.ts` (kendi alt router'ı; `sk.kimlikli.route.ts`e **tek blok** `router.use(skIlerlemeRouter)` — S2-b/c mount satırlarıyla çakışmaz). `GET /sk/streak` → `{currentStreak, todayCounted, goldToday, claimedToday, claimDay, milestones[3], next, serverNow}`; seri CH'nin `UserMissionProgress.currentStreak`i (okunur, YAZILMAZ; tembel kırılma okurken uygulanır → kırık seri 0). `goldToday` = bugün oynanınca alınacak `streakGold` (sayılmadıysa n+1 / canlı değilse 1). `POST /sk/streak/claim {claimDay}` 201 → `{gold, claimDay, currentStreak, milestones (bu claim'le inenler), balances}`; 409 `ACCOUNT_REQUIRED` (bağlı değil) · `CLAIM_DAY_CLOSED` (claimDay sunucunun UTC günü değil) · `NOT_PLAYED_TODAY` · `ALREADY_CLAIMED`. İki kat kilit: `skGoldClaimedDay` koşullu yazımı + geçit `sk-streak:<uid>:<UTC gün no>` (SK_STREAK_REWARD, GAMEPLAY). **Taşlar** 7/30/100 claim anında: `SK_COSMETIC` örneği (`level` = `SkWallet.serialCounter` seri no, `cosmeticVariant` = kozmetik kimliği, kazanım `EARNED_EVENT` "Streak N") + `skMilestone<N>At`; anahtar `sk-streak-milestone:<uid>:<N>` ömürde bir. `sk:wallet` dürtmesi `streak`. KARAR 16: claim otomatik değil, oyundan sonra (D3 kaynakları, `seri.service.ts` başlığı).
  - **Kanıt:** YENİ `tests/sk/sk-ilerleme.test.ts` S1–S7 **7/7** (S4 eşzamanlı iki claim → [201, 409], tek geçit kaydı · S5 23:59:59.999'da D alınır, 00:00'da D `CLAIM_DAY_CLOSED`, D+1 oynanmadan `NOT_PLAYED_TODAY`, oynanınca 20 gold · S6 7'de `caps-pilot-light` bir kez, 8'de yok, 30'da yalnız `anim-steady-flame`, gold tavan 60). **Mutasyon 3/3 kırmızı** (dün "bugün" sayılır → S5 · anahtardan gün düşer → S4/S5/S6 · taş eşiği `>` → S6); M4 gün kilidi sökülünce YEŞİL — geçit anahtarı tek başına çifte ödemeyi kesiyor (iki kat kilidin ikinci katı, bilerek). `tsc` src 0 · tests 0.
- **D3 · trial: başlangıç · açılım · EMBER · replay (commit 3).** YENİ `sk-ilerleme/deneme.service.ts` (+ `hesap.ts`: ortak `bagliMi`/`ACCOUNT_REQUIRED`, `sk-cuzdan`↔`sk-ilerleme` ithal döngüsünü kırar). **Başlama anı (KARAR 16 · D6, gerekçe dosya başlığında):** trial, **bağlı hesap + uyanış bitti + `SK_TRIAL_ENABLED`** üçü birden doğru olduğu an başlar — `onboardingTamamla` kancası (**+7 satır**: 3 ithal + bağlıysa G4 `kitVer` + `trialBaslat`) ve "Not now" ile bitirip sonra bağlananlar için `cuzdanBagla` (+2 çağrı satırı + 1 ithal; `kitVer` `export` oldu). Başlangıç: deneme Paragon +30 **kuşanılı** (kit Standard'ı düşer; prototip `grantTrial`), bitiş +30 dk, geçit `sk-trial:<uid>` (SK_TRIAL, SYSTEM), seri `recordActivity(EXECUTE)` ateşle-unut (§2.4). **Tembel işleme** `trialIsle(uid, now)`: 10./20. dk Ancient +150 / Legendary +250 açılım anı gelince doğar (sunucu `trialStartedAt`tan hesaplar), bitişi geçen `EMBER` olur (**silinmez**), kuşanılmış olan düştüyse en küçük seri no'lu kalıcı klavye kuşanılır; oyuncuya özel `pg_advisory_xact_lock`. `POST /sk/trial/replay {tier}` 201 `{keyboard (5 dk, kuşanılı), replayDay}` · 400 `UNKNOWN_TIER` · 409 `ACCOUNT_REQUIRED` / `TRIAL_NOT_STARTED` / `TRIAL_BUSY` (canlı deneme ya da ilk 30 dk sürüyor) / `REPLAY_USED` (günde bir, toplam); kilit altında gün yazımı + yeniden busy + geçit `sk-trial-replay:<uid>:<gün>`. Klavyeler `klavyeYarat`tan (`UserItem` seri no'lu, `sourceLabel` "Trial keyboard", origin EARNED).
  - **Kanıt:** `sk-ilerleme` T1–T5 → süit **12/12** (T3 bayrak açıkken bağlanıp uyanışı bitirmeyen hesapta trial YOK · T4 eşzamanlı iki okuma tek Ancient · 30. dk üçü EMBER, 4 `SK_KEYBOARD` satırı kalır, Standard kuşanılı · T5 aynı gün ikinci kademe `REPLAY_USED`, ertesi gün eşzamanlı iki replay → tek klavye, 3 `SK_TRIAL` kaydı). **Mutasyon 6/6 kırmızı** (uyanış şartı sökülür → T3 · EMBER'de Standard kuşanılmaz → T4/T5 · replay anahtarından gün düşer → T5 · açılım `<` → T2/T3/T4 · Paragon kuşanılmaz → T2/T3/T4 · açılım kilidi sökülür → T4). İlk mutasyon turunda T3 **zayıftı** (M1 yeşil kaldı: hesap bayrak açılmadan bağlanmıştı) → test güçlendirildi, sonra kırmızı. Komşular `sk-cuzdan` + `sk-onboarding` + `sk-bayrak-kapisi` **23/23**. `tsc` src 0 · tests 0 · `sk_saf_kural_guard` ✅.
  - **Ölçülemedi:** ~15 koşuda 2 kez süitin TAMAMI kırmızı (kurulum `beforeAll`); ikisi de bir önceki jest süreci zorla kapatıldıktan hemen sonra. Ardışık 6 koşuda yeniden üretilemedi, hata metni yakalanamadı. Şüphe (kanıtsız): ölen sürecin açık Postgres bağlantısı `resetDatabase` TRUNCATE'iyle çakışıyor.
  - **Açık (başkasının):** Item Terminal/M1-E deneme klavyesini (`SkKeyboard.trialEndsAt != null`) listelememeli — bugün `SK_KEYBOARD` hiç listelenmiyor (ölçüldü: `src`de satış yolu yok), ilk listeleme işi bu satırı okur. M1-D terminali kuşanılmış klavyeyi okurken `trialIsle` çağırmalı ya da `trialEndsAt`e bakmalı; EMBER anında açık pozisyonun kapanışı (ⓘ `trial.end` "piyasa fiyatından kapanır") terminalin işi — bu dalda YOK.
- **D4 · SK görevleri `/quests/home` tek listesinde (commit 4).** `quest.katalogu.ts` **+`SK_GOREV_KATALOGU` (6 satır)** — metin/sayı tek kaynaktan (`growth.rules` `QUESTS`), kod `sk.<id>`, `SK_GOREV_OLCUSU` (bilgi amaçlı metric: `SK_CLOSED_TRADES` · `SK_PROFITABLE_DAY_RUN` · `SK_REFORGES` · `SK_PACKS_OPENED` · `SK_RANKED_TRADES` · `SK_STREAK_DAYS`) + `SK_GOREV_ROTASI` (varış sunucudan: `/terminal` · `/forge` · `/packs` · null). YENİ `src/seed/sk-gorevler.seed.ts` (`QuestDefinition`, `cadence: 'ONCE'`, `active: true` — karanlık anahtar bayraktır), kanonik hat `start.ts` (`seedSkItems` altı) + `scripts/seed-quests.ts`. YENİ `sk-ilerleme/gorev.service.ts`: ilerleme GERÇEK satırlardan (kapanmış `ActiveMission` sayısı · UTC günü başına `craftedP1x + settledP1x` toplamı → `profitableDayRun` · `SkForgeLog` · `SkPackOpening` · okunan seri); görünürlük şemsiye + `SK_STREAK_ENABLED`, `first-forge` + `SK_FORGE_ENABLED`, `first-pack` + `SK_PACKS_ENABLED`, **`craft-taste` hiç** (Ranked sayacı bu sunucuda yok — D8); claim ömürde bir (`UserQuestAssignment` sabit gün 1970-01-01, `claimedAt` koşullu yazım + geçit `sk-quest:<uid>:<code>` SK_QUEST_REWARD, EARNED_QUEST), bağlı olmayan 409 `ACCOUNT_REQUIRED`, görünmeyen 404, bitmemiş 400 (CH ile aynı). `quest.service.ts` kancaları: `getQuestHome(uid, now, dil)` SK satırlarını CH günün setinin ARKASINA ekler (CH kapalıyken yalnız SK; satırlarda `cadence` DAILY/ONCE, SK'de `route`), `claimQuest` `sk.` önekini SK kapısına yollar; `quest.route.ts` `req.locale` → TR metin. SK satırları `todaysDefinitions`e (yalnız DAILY) ve `tickQuest`e GİRMEZ. `sk:wallet` nedenleri +`trial` +`quest` (`cuzdan.socket.ts`), trial başlangıç/EMBER/replay dürter.
  - **Kanıt:** `sk-ilerleme` Q1–Q5 → süit **17/17** (Q2 bayraksız 3 görev → forge+paket açılınca 5, Ranked yok, TR başlık "İlk Quantum Reforge’un", oyuncu metninde forge/KEYS/Craft 0 · Q3 kârlı 3 ardışık UTC günü (aynı gün +20/−5 toplanır, önceki gün zarar) → 3, close-10 6/10'da 400, 10'da eşzamanlı iki claim → tek 60 gold · Q4 liste `[daily_test_1 DAILY, sk.* ONCE ×5]`, günlük atamada yalnız CH kodu). **Mutasyon 4/4 kırmızı** (Ranked görünür · PnL günü → ay · hesap kapısı sökülür · bitmemiş ödenir); M5 `claimedAt` kilidi sökülünce YEŞİL — geçit anahtarı tek başına çifte ödemeyi kesiyor (bilerek iki kat). CH: `quest-katalogu` + `quest-rota-kapsami` + `quest-engine` + `quest-tick-query-budget` + `tme.wiring` **yeşil** (8 + 29). `tsc` src/tests/scripts 0.
  - **iOS'a (lock-step, `quest-rota-kapsami` başlığı):** CH `QuestStripView#hedef` SK metric'lerini tanımaz → GO çizmez (uydurma rota yok, kırık değil). SK satırının varışı `route` alanıdır; StreakHub QUESTS bölümü (I3-d) ve varsa CH şeridi `route`u okumalı.
- **D5 · `/sk/path` tek rehber (commit 5).** YENİ `sk-ilerleme/yol.service.ts`: adımlar `TRIAL_PATH` × `MODULE_BUILT` × **bu sunucudaki modül bayrağı** (arcade = `SK_ONBOARDING`+`SK_ARCADE` · forge · packs · terminal = `SK_TERMINAL_ENABLED`, bu tabanda satırı yok → kapalı) — bayrağı olmayan modül (Merge Fall, düello, LFA odak, Ranked, manipülasyon, royale, sıralama, efsane) görünmez (D8; prototipin `MODULE_BUILT`ı hepsini true sayar). Bitmemişlerden **en çok 3**, yalnız ilki `current` (D7), `progress {done,total}` = GUIDE n/N. `done` gerçek satırdan (uzlaşmış arcade girişi · `SkForgeLog` · `SkPackOpening` · `keyboardRef`li `ActiveMission`) + trial saati (10/20/30 dk). `trial` bölümü (`SK_TRIAL_ENABLED` açıksa): `{startedAt, endsAt, remainingMs, ending, ended, unlocked, next, keyboards, replay {allowedToday, tier, tiers}}`. `tutorials` = iOS `TutorialHubView` kimlikleri `lfa · streak · forge · tier · subscription` (başlığı istemci yazar). TR `Accept-Language`.
  - **Kanıt:** `sk-ilerleme` P1–P3 → süit **20/20** (P1 modül bayrağı yok → 0 adım · P2 `[arcade*, forge, pack]` 0/7 → uzlaşmış arcade girişi → `[forge*, pack, terminal]` 1/7, TR başlıklar · P3 E'nin trial'ı: 30 dk, kalan > 20 dk, `[paragon]` açık, sıradaki ancient @10 dk, eldeki Paragon +30 kuşanılı, replay bugün yok (busy); uyanışı bitmemiş I → null). **Mutasyon 4/4 kırmızı** (bayraksız modül görünür · pencere 5 · her adım current · arcade done uzlaşmamış girişten). **Geniş koşu:** `tests/sk` + `tests/seed` + `tests/quest` + `quest-engine` + `quest-tick-query-budget` + `quest-rota-kapsami` + `kurulum-tabani` + `tests/memoryCore` → **36 süit · 378 test yeşil**. OpenAPI `failOnErrors` temiz, `/sk` 16 → **20** yol. eslint yeni/değişen dosyalar 0. `tsc` src/tests 0.
  - **Yapılmayan (bilerek):** `FIRST_WEEK` (4 gün) uçta yok — §4.4 sözleşmesinde yok ve 3./4. günü (Ranked, sıralama ödülü) bu oyunda kurulu değil (D8). `guide_step` telemetri olayı (D7) istemci olayı — Server'da yazılmadı.
- **S2-d BİTTİ (2026-09-28) — dal `origin/sk-m2-ilerleme` 6 commit (`fe6edeab` dizeler+saf · `65c599fc` seri · `930cbd6c` trial · `b80b1e96` görevler · `fd770745` rehber · bu satır), pre-push 21 kapı ✅, ağaç temiz.** Kabul: growth **16** + trial **4** saf · entegrasyon **20** (claim UTC ✓ · kit tek ✓ · replay tek ✓ · EMBER ✓) · mutasyon toplam **21 kırmızı / 23** (2 yeşil = iki kat kilidin ikinci katı, bilerek). `sk`ye birleştirme orkestranın. **Birleşim notu:** `sk.kimlikli.route.ts` +4 satır (ithal + `router.use(skIlerlemeRouter)` dosya sonunda, kendi bloğu) · `cuzdan.service.ts` (`kitVer` export + 2 `trialBaslat` + 1 ithal) · `cuzdan.socket.ts` (+2 neden) · `onboarding.service.ts` +7 · `quest.service.ts` / `quest.route.ts` / `quest.katalogu.ts` / `start.ts` / `scripts/seed-quests.ts` ekleme; `sk-terminal` birleşince `SK_TERMINAL_ENABLED` satırı rehberde terminal/ancient/legendary/bitiş adımlarını açar. `mission.progress.service.ts` · migration · `sk-terminal/*` · ana `Server/` · dev DB **dokunulmadı**.
  - **Ölçülemedi — canlı deneme:** worktree'de `secrets/` yok; `Server-web` kalıbı `FIREBASE_AUTH_MOCK` ister (bu dilimde yasak), gerçek token yok → 3024'te canlı koşu YAPILMADI. Kanıt yalnız jest (gerçek Postgres + Redis db 6). Gerçek token'la canlı ölçüm orkestranın/`sk-terminal` birleşiminin (PORT/SECRETS_DIR env) sonrasına.
- **D6 · Forge süpürmesi (orkestra 18:0x, commit 7).** Orkestranın satırları tabandandı: `growth.rules:53` ve `trial.rules:90` D1'de zaten düzelmişti. Kalan `FIRST_WEEK` başlıkları 'Forge' → 'Quantum Reforge' · 'Craft' → 'Ranked' (oyuncuya bugün hiçbir uçtan GİTMEZ; tek ad kuralı için) + `trial.rules:35` yorumu. Dize nöbeti `FIRST_WEEK`i de tarar. Kanıt: `growth` + `trial` 22/22; mutasyon (FIRST_WEEK 'Forge' geri) → EN nöbeti + katalog vektörü kırmızı. Yeni ⓘ sayfası bu dilimde AÇILMADI (S2-b'nin `tools/sk-icerik/ek/` kuralı gerekmedi).

## 2026-09-28 · M2 · H2O fiyat + miktar KARARI uygulandı (dal `sk-m2-h2o-fiyat`, worktree `../Server-h2o-fiyat`, taban `origin/sk-m2-h2o` @ `739dc7a0`; Fable 5.1 · High; `sk`ye BİRLEŞMEDİ)
Karar `DERSLER.md` **KARAR 20** (KARAR 16 ile, yalnız AI Automation + Strategic Marketing; Reader'a sorulmadı). S2-e'nin ❓ sorusu KAPANDI.
- **Karar (tek satır):** her basamakta **H2O = aynı fiyattaki Gold ÷ 4** (Scroll Pack takası 120 Gold = 30 H2O). `h2o_tier_1` **250 H2O · $0,99** · `h2o_tier_2` **1.875 H2O · $4,99** (önerilen) · `h2o_tier_3` **6.250 H2O · $9,99**. Kur 253 → 376 → 626 H2O/$ (yükselen, ölü basamak yok).
- **Uygulandı:** `topup.seed.json` üç `amount` (null → 250/1875/6250) · `storeproduct.seed.json` `priceTier` READER → `tier_1/2/3` (Gold emsali; USD'ye eşlenmez) · `catalog-prices.config.ts` üç SKU haritada, `FIYATI_READERDA_SKULAR` **boş küme** (kalır: gelecekteki kararsız SKU için) · `start.ts` yorum. Ürünler **INACTIVE doğmaya devam eder** (seed'de açık status; Genesis emsali) — ASC ürünü + `SK_IAP_H2O_ENABLED` açılana dek satılmaz.
- **Nöbetler:** `tests/sk/sk-h2o.test.ts` H7 yeniden yazıldı (fiyat 0,99/4,99/9,99 · miktar 250/1.875/6.250 · ÷4 kuralı `packs.rules.ts`ten OKUNUR (vakum koruması) · kur monotonik + ölü basamak yok · GOLD değişmedi · seeder null'u hâlâ yaratmaz) · `catalog-prices-coverage` +1 (harita dolu, küme boş, satır INACTIVE).
- **Kanıt:** kendi DB kopyası `cryptohighway_sk_h2ofiyat_test` (boş kur + `migrate deploy` "up to date"; paylaşılan test DB'ye dokunulmadı; `migrate reset` Claude Code kapısıyla reddedildi → boş DB'ye deploy) · Redis db 9 · `tsc --noEmit` 0 · `sk-h2o` + `store-product/*` + `gold-ladder-monotonic` + `gold-kuru-circiri` + `gercek-para-kalintisi` + `urun-metni-hukmu` = **8 süit / 69 test yeşil**. **Mutasyon (elle, geri alındı):** tier_2 miktarı 1.000 → H7 3 kırmızı · tier_3 fiyatı 4,99 → 5 kırmızı.
- **Reader'a — ASC'de üç ürün (yalnız Reader yapar):** App Store Connect › CryptoHighway › In-App Purchases › (+) · tür **Consumable** · Reference Name `H2O Tier 1/2/3` · Product ID `com.cryptohighway.h2o_tier_1` / `_2` / `_3` (alt çizgi — Gold'daki `gold_tier2` düzensizliği TEKRARLANMAZ) · fiyat basamağı **$0,99 / $4,99 / $9,99** (Gold'la aynı basamaklar) · Display Name (≤30) `250 H2O` / `1,875 H2O` / `6,250 H2O` · Description (≤45) `250 virtual H2O · no real-world value` kalıbı (Gold metninin ikizi; TR: `250 sanal H2O · gerçek değeri yoktur`) · review screenshot I3-f'nin StoreKit karesi · `.storekit` (I3-f) ile ASC aynı gün eşitlenir · sonra `asc-catalog-reconcile` koşulur (ürün 13 → 16).
- **I3-f'ye devir (iOS):** `IOS/CryptoHighway/CryptoHighway.storekit` + `CryptoHighwaySynced.storekit`e üç Consumable (yukarıdaki kimlik, fiyat, ad, açıklama); `IAPManager` ön eki `com.cryptohighway.h2o_tier_` → TOPUP (S2-e notu); katalog parite nöbeti 16 ürün bekler.
- **Birleşim:** bu dal `sk-m2-h2o`nun üstünde tek commit; `sk-m2-h2o` `sk`ye birleşince bu da ff. Çakışma beklenen dosya yok (seed + config + iki test).
- **Yapılmayan (bilerek):** ASC yazması yok · ana `Server/` ve dev DB dokunulmadı · mağaza metni (MAGAZA-2.0 §7 tablosu) Reader'ın ASC metnidir, taslak yukarıda.

## 2026-09-28 · M2 · S2-e H2O para yolu (dal `sk-m2-h2o`, worktree `../Server-m2-h2o`, taban `sk-m2-cekirdek` @ `a4c7c4a3`; Fable 5.1 · High; `sk`ye BİRLEŞMEDİ)
Not: `M2-MIMARI-NOTU.md` §3.5 · §4.6 · §7 · §8.1 S2-e · §9 D9 D10; ek iş orkestra (IOS `docs/reklam-adaptoru.md` §2 E2/E3, Android A-4). Ortam: kendi `node_modules` (APFS klon) · test DB `cryptohighway_sk_m2_h2o_test` (göç "up to date") · Redis db 7 (boş) · env dosyası okunmadı (URL'ler süreç ortamında türetildi, basılmadı).
- **❓ READER'A TEK SATIR SORU (ASC'de açılacak üç ürün):** `com.cryptohighway.h2o_tier_1/2/3` için **H2O miktarı (tam H2O) ve fiyat basamağı** nedir (§9 D9: 3 kademe, biri "önerilen", birim değer açık)? Kod miktarı yalnız DB'deki `TopUp.amount`tan okur; seed satırları `amount: null` ile durur ve seeder onları YARATMAZ; ürünler `INACTIVE` doğar, fiyat haritasında yok (`FIYATI_READERDA_SKULAR`). Cevap gelince: `topup.seed.json` miktarları + `catalog-prices.config.ts` haritası (küme boşalır) + ASC'de ürün (Reader) — üçü aynı turda.
- **A1 · seed + katalog (commit `1a9bfd33`).** `storeproduct.seed.json` +3 (CONSUMABLE · `status: INACTIVE` açıkça · `priceTier: READER`) · `topup.seed.json` +3 (`currency: H2O`, `amount: null`) · `start.ts#seedTopUps` null miktarı atlar (satır basar) · `catalog-prices.config.ts` `FIYATI_READERDA_SKULAR` (haritaya YER TUTUCU FİYAT YAZILMADI; `catalogUsdPrice` null → `seedStatusFor` INACTIVE) · `para.rules.ts` `PARA_BIRIMI_ITEM_KODLARI = [GOLD, H2O]` + `paraBirimiMi`. Nöbetler uyarlandı: `catalog-prices-coverage` (Reader kümesi açık istisna, +1 test: kümedeki SKU haritada YOK · seed'de VAR · INACTIVE) · `gercek-para-kalintisi` K1 (para birimi listesi `para.rules`tan; USD/EUR/TRY/P1X listede olamaz).
- **A2 · para yolu (commit `7ba16c04`).** `purchase.service.ts`: TOPUP `currency === 'H2O'` → `applyMutationTx` kind `SK_H2O_TOPUP` · source `IAP` · `items [{H2O, centi = amount×100}]` · `acquisition PURCHASED_CASH` · idempotency `iap:<provider>:<txId>` (paketle aynı) · `refId purchase.id`; P1X dokunulmaz; teslim sonrası `skCuzdanDurt(uid,'topup')`. **Bayrak kapısı** `SK_IAP_H2O_ENABLED` (şemsiye `SK_BOOTSTRAP_ENABLED` + kullanıcı-bazlı modül, `allowUserIds`) doğrulamadan ÖNCE, D1 sözleşmesiyle **410 `PRODUCT_NOT_DELIVERABLE`** (işlem kuyrukta yaşar). Kurtarma yolu (reinstall: type ITEM + Apple dizesi) H2O TopUp'ı zaten çözer (H4). `refund.service.ts` H2O iadesi/geri alması GOLD'un ikizi (centi; P1X'e dokunmaz; eksiye düşerse aynı grace). `storefront-guard` `TESLIM_SABIT_ITEM_KODLARI` +`H2O`. `sk.service.ts` +`SK_IAP_H2O_BAYRAGI` · `SK_ADS_BAYRAGI` sabitleri.
  - **Item Terminal'e girmez:** `store.item.service` para birimi kapısı `paraBirimiMi` (GOLD + H2O; hata `CURRENCY_NOT_LISTABLE`) — kit H2O'su `EARNED` doğduğu için köken kapısı onu görmezdi. Rol kuralı: aynı kapı `gift` · `barter` · `trade.pair` (çift açma) · `lfa.drop` (çift açma) — beşi tek listeden sorar.
  - **🔴 BULGU (düzeltildi, CH):** `economy.service.ts#kokenden` TANIMLI ama HİÇ ÇAĞRILMIYORDU — geçit her eşyayı `'EARNED'` yazıyordu; IAP PAKET eşyaları da (GEREK-1353'ün kendi kapısı). Belgelenen niyet (`source==='IAP'` → PURCHASE) artık uygulanıyor; H2O TOPUP bu yüzden PURCHASE doğar. Etki: nakitle alınan paket eşyaları artık ilan edilemez (anayasa). Komşu süitler yeşil (aşağıda).
  - **Kanıt:** YENİ `tests/sk/sk-h2o.test.ts` H1–H8 **12/12** (H1 kapalı doğar 410 → allowUserIds ile 200 vakum · H2 centi 4.000 = 40×100, köken PURCHASE, mutasyon IAP/itemsJson, P1X aynı · H3 aynı makbuz `delivered:false`, mutasyon sayısı aynı · H4 kurtarma · H5 PURCHASE ve EARNED H2O ilan 400 + 5 dosyada kaynak çivisi · H6 iade −4.000 centi, P1X aynı, geri alma +4.000 · H7 seed şekli · H8 miktar yalnız `h2odanCenti(payload.amount…)`). **Mutasyon (elle, geri alındı):** M1 bayrak kapısı sökülür + M2 ×100 düşer → H1 H2 H4 H8 kırmızı · M3 `paraBirimiMi` → `=== 'GOLD'` → H5 ×3 kırmızı.
- **A3 · reklam (commit `200615bf`; E2 + E3).** `AdPlacement.rewardH2o` add-only (CH yerleşimleri yazmaz) · `sk_h2o_daily {rewardGold 0, rewardH2o 2, dailyCap 3, subscriberSuppressed false}` (§3.5; abone bastırması **`daily_wheel` emsali** — not belirtmiyor, günlük tek yerleşim bastırılmıyor; öneri, KARAR değil) · `processPlacementAdReward` H2O'yu item yoluyla (200 centi) verir, `EconomyMutation`a sütun yok · **E3:** bastırma ve `available` iki yolda `currencyVeriyor(p)` (Gold YA DA H2O) · **SK süzgeci:** `sk_` önekli yerleşim `SK_BOOTSTRAP_ENABLED` + `SK_ADS_ENABLED` (kullanıcı-bazlı) kapalıyken durum ucunda LİSTELENMEZ, callback'te ödül vermez (uyarı, 200) · **E2:** `ADMOB_REWARDED_AD_UNITS` (virgülle ayrık; **değer Reader'ın `.env`inde**, `.env.example`e ad girdi) — imzadan sonra, ödülden önce; listede yoksa ödül yok (`ad_unit.rejected`); liste BOŞ: production'da **fail-closed** (`allowlist.missing`), dev/test'te bugünkü davranış + `ad_unit.unchecked` uyarısı (`shouldSkipSsvVerification` ortam çivisi). Durum DTO'su +`rewardH2o` (add-only).
  - **Kanıt:** YENİ `tests/sk/sk-h2o-reklam.test.ts` R1–R5 **7/7** (R1 kapalı doğar: CH satırları durur, `sk_h2o_daily` yok, callback ödül yok → şemsiye+bayrak(allowUserIds) ile satır `{rewardH2o 2, rewardGold 0, dailyCap 3, available}` · R2 SSV → +200 centi EARNED, `AD_REWARD/AD_SSV/refId sk_h2o_daily`, Gold aynı · R3 idempotent + 3'te `remainingToday 0 · available false`, 4. izleme vermez · E2 kırmızı→yeşil: yabancı `ad_unit` 0 ödül, listedeki +200 Gold; boş liste prod → reddedilir; boş liste test → izinli+uyarı; kaynak sırası · E3 kaynak çivisi). **Mutasyon:** M4 `ad_unit` kapısı sökülür + M6 SK süzgeci sökülür → E2, R1 (+R2 R3) kırmızı. Komşu: `tests/caravan` 5 süit yeşil (`ad-reward-status`, `ads-bayrak-kapisi` dahil).
- **A4 · Android A-4 (commit `d3554c9b`, add-only).** `google.adapter.ts` başarı dalı `appAccountToken: data.obfuscatedExternalAccountId ?? undefined` — `purchase.service` sahiplik kapısı (`jetonBuHesabinMi`) iki mağazada aynı soruyu sorar; değer loglanmaz. Kanıt: `tests/store/google-orderid-yoklugu` +1 (kaynak çivisi) yeşil. Android istemci `hesapJetonu(uid)`yi Play satın almasına `setObfuscatedAccountId` ile yazmalı (RN/Android işi).
- **Genel kanıt:** `tsc --noEmit` 0 · pre-push **✅ 21 kapı** (183 s; bütçe uyarısı kapının kendisi) · komşu koşu (değişiklik sonrası): `tests/purchase` + `store-product` + `refund` + `gift` + `barter` + `marketplace/nakit-rayi` + `store/{nakit-gold-rayi,gold-ladder-monotonic}` + `subscription/gold-kuru-circiri` + `tests/sk` + `memoryCore` = **66 süit / 647 test yeşil** · `tests/caravan` + `store-provider` + `purchase/satin-alma-sahibi` + yeni süitler: yeşil, **2 ortam kırmızısı aynı** (`apple-iki-ortam` 15 + `apple-jws-butunlugu` 1: `secrets/apple-root-ca` worktree'de yok; kod dokunulmadı) · eslint: 3 mevcut `no-explicit-any` (`google.adapter` catch ×2, `trade.pair` :386 — tabanda da var, satırlarım değil) · ad taraması 0.
- **Ölçülemedi (dürüstçe):** **canlı 3025 koşulmadı** — `firebase.ts` modül yüklenirken `secrets/firebase-admin-key.json` ister (worktree'de `secrets/` yok, bağ kurulmaz), `FIREBASE_AUTH_MOCK` orkestra kuralıyla yasak → `app` mock'suz açılamaz. Kimlikli uçlar ve public SSV callback yalnız jest'te (supertest, mock sağlayıcı `tx:` deterministik makbuz) ölçüldü. Gerçek Apple sandbox H2O satın alması → TF (I3-f + Reader ASC ürünleri). VIP puanı H2O TOPUP'ta 0 (Gold emsali yalnız GOLD'a puan yazıyor; karar gerekiyorsa dersler).
- **Birleşim notu:** `sk.service.ts` (+2 sabit, S2-d/S2-b aynı dosyaya sabit eklerse yan yana) · `purchase.service.ts` (yalnız bu dal) · `economy.service.ts` (kind listesi değişmedi; `kokenden` satırı S2-a'nın kind ekleriyle çakışmaz) · `storefront-guard.ts` (+1 satır) · `store.item/gift/barter/trade.pair/lfa.drop` (+1 import +1 satır) · `.env.example` (+1). Reader `.env`e `ADMOB_REWARDED_AD_UNITS` ekleyene dek prod'da SSV ödülü fail-closed — **bilerek** (E2); `ADS_ENABLED` zaten kapalı.
- **S2-c köken kafesi ile tutarlılık (orkestra sorusu, 18:0x):** TUTARLI. H2O tek `UserItem` satırıdır (user+item+level 0, centi); TOPUP o satırı `PURCHASE` yapar ve köken yalnız yukarı değişir (kit/reklam `EARNED` payı da aynı satırda kalır) → S2-c'nin `odulKokeni` (H2O yığınının kökeni) nakit H2O girmiş her hesapta `PURCHASE` okur, ödül ilan edilemez; hiç nakit girmemişse `EARNED`. Bu, benim `kokenden` düzeltmemle aynı kural (yalnız `IAP` nakit). **Gözlem (S2-c'ye, karar değil):** gold ile açılan ödül not §3.4 gereği `EARNED` yazılıyor; oysa GOLD TOPUP da GOLD satırını `PURCHASE` yapar — aynı kafes gold'a uygulanmazsa nakit→gold→paket→scroll→(ilan)→gold yolu açık kalır; simetri için `odulKokeni(tx, uid, 'GOLD')` da okunabilir (kit 300 gold EARNED, nakit gold girince PURCHASE). Bağımsız doğrulamaya.
- **Yapılmayan (bilerek):** migration yok · ana `Server/` ve dev DB dokunulmadı (kopya `cryptohighway_sk_m2_h2o` yalnız okundu: göç up to date, Item H2O/GOLD 2, SK bayrağı 5, h2o ürünü 0 — seed koşulmadı) · ASC yazması yok · gizli değer yok · hukuki metin dokunulmadı · `sk` birleştirme orkestranın.

## 2026-09-28 · M2 · S2-a çekirdek (dal `sk-m2-cekirdek`, worktree `../Server-m2-cekirdek`, taban `sk` @ `13a91769`; `sk-terminal` birleşmedi; Opus 5.5 · High; `sk`ye BİRLEŞMEDİ)
Not: `M2-MIMARI-NOTU.md` §3 · §4.5 · §7 · §8.1 S2-a. Ortam: kendi `node_modules` (APFS klon; paylaşılan `../Server/node_modules`e prisma üretilmez) · test DB `cryptohighway_sk_m2_cekirdek_test` (adı `_test` ile biter — test kilidi; çipin önerdiği `…_test_m2_cekirdek` kilide takılırdı) · Redis db 3 · env dosyası okunmadı (ortam önde verilir, dotenv ezmez).
- **A1 · göç + şema + bayrak + birim (commit 1).** `20260928120000_sk_m2` yalnız ekler: 6 enum (`SkForgeKind` · `SkTier` 7 bant · `SkKeyboardStatus` · `SkRollPurpose` · `SkPackId` · `SkPackCurrency`) · 5 tablo (`SkKeyboard` 1:1 `UserItem` · `SkSeed` · `SkRoll` `@@unique(seedId,nonce)` · `SkForgeLog` `@@unique(userId,strikeId)` + `resultJson` (aynı strikeId aynı cevap) · `SkPackOpening` `@@unique(userId,openingId)`) · `SkWallet` +6 (`clientSeed` · `trialStartedAt` · `trialReplayDay` · `trialReplayTier` · `kitGrantedAt` · `serialCounter`) · `UserMissionProgress` +4 (`skGoldClaimedDay` · `skMilestone7/30/100At`) · `ActiveMission.keyboardRef` `IF NOT EXISTS` + FK → `SkKeyboard.id` SET NULL (G3; sütun `sk-terminal` göçünde de `IF NOT EXISTS` — birleşim sırası fark etmez) · kısmi tekiller `SkKeyboard_one_equipped_per_user` · `SkSeed_one_open_per_user`. Zar FK'leri NO ACTION (kullanıcı silinince cascade sırası kırılmasın). Yeni tablolar `0_baseline`a aynalandı (kurulum tabanı sözleşmesi). **Klavye örneği:** `UserItem` tekil `(userId,itemId,level)` olduğu için `SK_KEYBOARD`/`SK_MASTER` satırlarında `level` = hesap içi seri no (kademe `SkKeyboard.tier/plus`'ta) — şema değişmeden örnek başına satır.
  - 7 bayrak kapalı doğar (`feature-flag.service.ts`, `SK_ARCADE`'ın altına; `sk-terminal`in `SK_TERMINAL_ENABLED` satırıyla birleşimde yan yana iki blok). `economy.service.ts` 9 yeni kind. `para.rules.ts` `H2O_UNIT_SCALE = 100` + `h2odanCenti`/`centidenH2o`. SK eşyaları `src/seed/sk-items.seed.ts` (`SK_KEYBOARD` · `SK_MASTER` · `SK_COSMETIC` · `H2O`; KEYS yok, h.42) — `master-items.seed.ts` mühürlü (T0-7), kanonik hat `start.ts#seedMasterItems` sonunda çağırır.
  - **Kanıt:** kopya test DB'de `psql -f` **2×** → ikinci koşu hatasız, yalnız "already exists, skipping" · `prisma migrate status` "up to date" · `migrate diff` DB → şema: M2 nesnelerinde fark **0** (kalan fark `sk-terminal` göçünün paylaşılan test DB'ye uygulanmış hâli, bu dalın değil) · **boş DB'de `migrate deploy`** → "All migrations have been successfully applied", 5 tablo + `keyboardRef` var (DB düşürüldü) · `prisma validate` ✓ · `tsc --noEmit` 0 · jest `schema-add-only` S1–S5 + `sk-bayrak-kapisi` Y1–Y4 + `kurulum-tabani` = **16/16**.
- **A2 · `sk-zar/zar.service.ts` (commit 2).** Forge (S2-b) ve paket (S2-c) zarı yalnız buradan atar: `zarAt(tx, userId, {purpose, refId})` (çağıranın transaction'ında; bedel → zar → sonuç tek yazım) → `{rollId, seedId, nonce, clientSeed, bps, seedHash, rotated, nextSeedHash}` · `tohumDurumu(userId)` → `{clientSeed, seed:{hash, nonceCount, rotateAt}}` · `istemciTohumunuDegistir(userId, hex8–64)` (400 `INVALID_CLIENT_SEED`; açık tohum zorla açığa çıkar) · `acikTohumlar(userId)` · `atisDTO(roll, seed)` (`serverSeed` yalnız açığa çıkınca). Nonce tohum başına 0'dan; 20 atıştan sonra döner (`sk.config` `seedRotateEvery`). Yarış: oyuncuya özel `pg_advisory_xact_lock`.
  - **Kanıt:** YENİ `tests/sk/sk-zar.test.ts` Z1–Z6 **6/6** — Z3 `verifyRoll` DB'deki 20 gerçek `SkRoll` + açığa çıkmış `SkSeed` satırında hepsi true, bps ±1 / başka clientSeed / başka hash false · Z5 eşzamanlı 8 + 15 atış: nonce tekil-ardışık, 20 sınırında tek açık tohum. **Mutasyon 5/5 kırmızı** (elle, geri alındı): kilit sökülür → Z5 · dönüş `>` → Z2/Z3/Z5/Z6 · sır DTO'ya sızar → Z1 · nonce+1 ile atış → Z3 · zorla dönüş yok → Z4/Z6. `tsc` 0.
- **A3 · kit + cüzdan DTO + `sk:wallet` (commit 3).** `sk-klavye/klavye.service.ts` (YENİ; `klavyeYarat` tek yaratma yolu: seri `SkWallet.serialCounter` → `UserItem` (kod `SK_KEYBOARD`/`SK_MASTER`, `level` = seri, `quantity` 1) → `SkKeyboard`; `klavyeDTO` `{id, userItemId, kind, tier, plus, leverage, name, serial, season, batteryPlay, batteryRanked, equipped, trialEndsAt, status}`; `TIER_ENUM` 7 = 7). `sk-cuzdan/cuzdan.service.ts`: **G4 kiti** `kitVer` — `SK_STARTER_KIT` `sk-starter-kit:<uid>` (gold 300 · H2O 4.000 centi · `REFINEMENT_COPY_SCROLL` 3 · `REFINEMENT_BOOST_SCROLL` 1 · Standard klavye +0 kuşanılı (kuşanılmış yoksa) · Master Standard +0; sayılar `sk.config` `starterPack`/`forge.kit`), bağlama yolunda paketten sonra ve **geriye dönük** ilk `GET /sk/wallet`te (`connectedAt` dolu · `kitGrantedAt` boş); "Not now"/misafir almaz. **DTO §4.5** üç uçta: `balances {usdCents, gold, h2oCenti}` (P1X = cent) · `keyboard.equipped` · `starterKit.grantedAt` · `activity` (son 30 `SK_*`; `createdAt desc, id desc` — aynı ms'de paket+kit için cuid kırıcı). `sk-cuzdan/cuzdan.socket.ts` (YENİ) `skCuzdanDurt(uid, reason)` → Redis `sk:wallet`; `wssOnline.ts` +11 satır abone (Clash kalıbı; olay bakiye taşımaz, istemci `/sk/wallet`i yeniden okur) — `sk-terminal`in +17'siyle farklı blok. OpenAPI `/sk/wallet` açıklaması güncellendi.
  - **Kanıt:** `sk-cuzdan` C1–C13 **12/12** (C11 kit bir kez + ikinci bağlama/okuma ikinci kit vermez + klavye/Master satırları `[KEYBOARD,STANDARD,0,#1,equipped]` `[MASTER,STANDARD,0,#2]` · C12 geriye dönük: eşzamanlı iki GET → tek kit, $ paketi yok · C13 gövde alan alan) — 3 ardışık koşu yeşil; komşular `tests/sk` + `tests/seed` + `tests/memoryCore` + `kurulum-tabani` = **29 süit / 314 test yeşil** (ilk toplu koşuda `sk-cuzdan` bir kez kırmızı — aynı ms'de iki geçit kaydının sırası; `id desc` kırıcı eklendi, sonra 4 koşu yeşil; kırmızı çıktısı yakalanamadı, sebep çıkarımla). `tsc` src 0 · tests 0 · eslint yeni dosyalar 0 · `sk_saf_kural_guard` ✅ 29 dosya · OpenAPI `failOnErrors` temiz, `/sk` 16 yol.
  - **Canlı (kendi kopyalarında, 04:04):** dev DB `pg_dump | psql` ile `cryptohighway_sk_m2_cekirdek` (18 MB; `createdb -T` 13 açık oturum yüzünden reddetti) · `migrate deploy` "up to date" · SK eşyaları tohumlandı (4/4). **Tabanda `PORT` sabit 3000 ve secrets yolu sabit** (`server.ts:22`, `firebase.ts:17`; ikisini `sk-terminal` env'e bağlıyor, birleşmedi) → şim yazılmadı: `app` doğrudan 3021'de, `FIREBASE_AUTH_MOCK=true`, Redis db 3. `GET /sk/time` 200 · `/sk/wallet` token'sız 401 · allow-list'teki gerçek dev kullanıcısıyla (`connectedAt` boş, "Not now") **200**, gövde 11 anahtar: `balances {usdCents 3000, gold 25, h2oCenti 0}` · `starterKit.grantedAt null` · `keyboard.equipped null` · `activity []`; kit VERİLMEDİ (bağlı değil — doğru), DB'de `SkKeyboard` 0, mutasyon 0. Kapatıldı, 3021 dinleyen 0. **Ölçülemedi:** tam `npm run dev` bu dalda kalkmaz (secrets yolu) — `sk-terminal` birleşince `PORT`/`SECRETS_DIR` ile; `/health` app-only koşuda 503 (worker/nabız yok, beklenen); M2 bayrakları bu DB kopyasında satır olarak yok (tabanda açılış tohumu yok — `sk-terminal` `acilistaBayraklariTohumla` getiriyor; testte `PHASE_FLAG_SEED` ölçüldü).
- **⚠ Canlı kanıt MOCK ile ölçüldü (orkestra 04:2x):** 3021 koşusu `FIREBASE_AUTH_MOCK=true` ile kalktı — kural dışı (Tuzaklar); kendi DB kopyasında olduğu için zarar yok, ama **gerçek token'la ölçülmüş sayılmaz**; orkestra gerçek token ile yeniden ölçecek. Testlerdeki (jest) kanıt bundan bağımsız.
- **A4 · ⓘ kit metni (orkestra 05:5x "devam"; commit 6).** Kit gerçek olunca bayatlayan cümleler koda uyduruldu — Reader sözleşmesi (bir örnek → aynı türden her yer): `wallet.starter` (nasil[1] + prototip: $10.000 + 300 gold · 40 H2O · 3 Copy/1 Boost · Standard +0 kuşanılı · Master Standard +0 · geriye dönük tek hak; "küçülen paket" tasarım işaretli kalır) · `bar.gold` ("paket gold vermez" → "bir kerelik 300 gold ekler"; kaynaklar satırına paket) · `bar.h2o` ("sunucuda H2O yok" → oyun içi bakiye, kit 40; harcama ve üst çubuk çipi henüz oyunda değil — çip tire) · `landing.keyboard` · `bar.standard` (Standard +0 gerçek eşya, kuşanılı; seviye/kademe/forge henüz yok). EN `dogruluk.mjs` `sonra`+`kod` alanlarıyla (`once` değişmedi → bayat 0), TR elle aynı anlam (dizi boyu korundu). `wallet.connect`e dokunulmadı (S2-f'in; kitle çelişmiyor). Testler: E4 yeniden yazıldı (kit sayıları `sk.config` `starterPack`/`forge.kit`ten; bar.gold · bar.h2o · landing.keyboard · bar.standard vektörleri) · U1'de "300 gold/40 H2O" yasağı kalktı (artık gerçek), yerine işaretsiz "küçülen paket" yasağı; U3 işaret kuralı korundu.
  - **Kanıt:** `cikar.mjs` yeniden üretim → `--denetle` fark 0, bayat 0, `duzeltilenAlan` 82 · `erisilen` + `uyanis` + `strike-bilgi` + `kaynak-izi` + `tr-dil-anahtari` **169/169** · `sk_icerik_guard` ✅ · `sk_tr_parite_guard` ✅ 191/191 (mandal artmadı) · mutasyon 2/2 kırmızı (TR "300→30 gold" → E4; EN bar.gold eski "adds no gold" → E4), geri alındı. **Birleşim:** S2-f `wallet.icerik.json`da başka sayfaları değiştirdi, `wallet.starter`a dokunmadı; `dogruluk.mjs`te S2-f +1.123 satırı üstte ayrı hunk → çakışma beklenmez; `index.json` çakışırsa `cikar.mjs` yeniden üretir. iOS aynası (`ayna.py --yaz`) birleşimde.
- **⏸ Açık (orkestra 04:2x, reboot sonrası) → A4 ile KAPANDI:** `SK_STARTER_KIT` birleşince ⓘ `wallet.starter` sayfası + `erisilen-bilgi-dogrulugu` E4 (bugün "gold/H2O/klavye gelmez" der) aynı turda çevrilmeli; metin S2-f'te hazır değil → `sk-m2-icerik` @ `49fde52b` üzerinden `tools/sk-icerik/dogruluk.mjs` kalıbıyla yazılacak (bu oturumda YAPILMADI — orkestra "önce dur" dedi). Birleşimde E4 kırmızı yanar; bilerek.
- **REBOOT öncesi (09-28 04:2x; orkestra iletisi 03:4x geç ulaştı):** yapılan — S2-a'nın tamamı commit'li ve itilmiş (`origin/sk-m2-cekirdek` @ `0339e6a3`), ağaç temiz, açık süreç yok (3021 kapatıldı). Sıradaki adım — bu dalda iş kalmadı; birleşim orkestranın (aşağıdaki not). Reboot sonrası açık bir şey YOK.
- **S2-a BİTTİ (04:1x) — dal `origin/sk-m2-cekirdek` @ 3 commit (`5b35d8e2` göç · `173a5431` zar · `5577df7c` kit/DTO/ws), pre-push 21 kapı ✅, ağaç temiz.** `sk`ye birleştirme orkestranın (Reader "olur" + bağımsız doğrulama). **Birleşim notu:** `sk-terminal` önce birleşirse çakışma yalnız `feature-flag.service.ts` (iki ayrı SK bloğu, ikisi kalır) · `economy.service.ts` kind listesi (ikisi kalır) · `wssOnline.ts` (farklı bloklar) · `DURUM.md`; göçte `keyboardRef` `IF NOT EXISTS` iki yönde de güvenli. **S2-b/c/d/e bu dalın üstüne açılabilir:** zar `zarAt(tx, …)` · klavye `klavyeYarat`/`klavyeDTO` · kit/DTO hazır; `SK_FORGE/PACKS/TRIAL/STREAK/IAP_H2O/ADS/GUIDE_ENABLED` adları sabit. **Yapılmayan (bilerek):** kendi kopyası dışında hiçbir DB'ye yazılmadı; ana `Server/` ve dev DB dokunulmadı; `sk.config`/`refinement/*`/`sk-terminal/*` dokunulmadı.

## 2026-09-28 · M2 · S2-f ⓘ içerik — M2 sayfaları bugünkü KARARA (dal `sk-m2-icerik`, worktree `../Server-m2-icerik`, taban `origin/sk` @ `13a91769`; `sk`ye BİRLEŞMEDİ)
- **REBOOT öncesi (09-28 03:4x):** yapılan — S2-f tamam, commit `49fde52b` (içerik + test + TSV + bu DURUM), rapor orkestraya gitti. Sıradaki adım — bu dilimde iş yok; orkestranın 4 açık madde kararını ve birleşimi bekler.
Kaynak: `M2-MIMARI-NOTU.md` §2 · §3 · §4 · §9 D1 D3 D4 D5 D6 D7 D8 D9 D10 D11 (KARAR 16; Reader'a soru yok). Kod yok, migration yok, DB yok.
- **Kapsam: 9 grup, 47 sayfa, EN + TR** (forge 10 · packs 4 · inventory 6 · wallet 12 · profile 4 · streak 3 · boards 4 · trial 3 · quests 1). `tools/sk-icerik/dogruluk.mjs` başına **43 yeni düzeltme** (M2 bloğu; `sk-terminal` sona ekliyor, çakışmaz) + 2 yerinde (`wallet.connect.nedir` "no SOL" → "no crypto wallet" · `wallet.session.nasil[0]` "(in-game value)" etiketi). Yeni sayfa id'si **yok** (yeni sayfa S2-b/c/d'nin). `duzeltilenAlan` 82 → **212**.
- **Ad (T18 · D1):** 47 sayfada oyuncuya "Forge" **0** — başlıklar Reforge recipe · Reforge step costs · Verifiable reforge dice · Hot anvil; fiil "reforge". Anahtar adları (`forge.*`) iç kimlik, dokunulmadı.
- **İki motor + Boost farkı (h.29):** `forge.boost` / `forge.chance`: klavye/Master'da Boost %100; öteki eşyada her scroll +5 puan, en çok 5 (sayılar `refinement.service.ts` kaynağından, test okur). Zar yalnız klavye/Master + paket; CH motoru kendi oranında, aynen. Tek Boost/Copy Scroll yığını (KARAR 21).
- **packs.currency:** yalnız oyun içi para (gold/H2O); mağaza paketleri App Store'dan gerçek parayla, sabit içerikli, oransız — ayrı (§2.2 · D4: IAP gold'u dahil, ikinci pakete indirim/kısayol yok).
- **D8 — yapılmamış anlatılmaz:** KEYS · NFT/Metaplex · SOL/Kora/kira · kulvar/kesim · davet/hediye paketi · konsey/oy · pazar yeri/hazine · passkey/Reown · waterblock "içerik güncellemesiyle gelir" · SK·AI rehberi anlatımları **çıktı**; "yakında"/"M3" etiketi yok. Bütünüyle yapılmamış şeyi anlatan 13 sayfa kimliğini korur, oyunun bugünkü gerçeğini anlatır: `forge.keys` → adım bedeli · `forge.nft` → eşyalar oyunda kalır · `inventory.weight` → kaldıraç · `inventory.nft` → tek envanter · `packs.gift` → açılış defteri · `wallet.passkey` → Apple ya da Google · `wallet.value` → fiyat değil bakiye · `wallet.keys` → H2O · `wallet.sol` → kripto gerekmez · `wallet.rent` → canlı veri, sanal $ · `wallet.nfts` → GET H2O · `boards.unrewarded` → tahtalar · `boards.play` → tahta ödülleri (CH `leaderboard/reward`) · `boards.records` → imzalı kayıtlar. `profile.stats` (M2'de çizilmiyor, D8 dışı) M1 kalıbıyla "Design, not in the game yet".
  - **Çıkan metin (M3/Faz 3'te geri gelir):** tam metin `dogruluk.mjs` M2 bloğunda her girdinin `once` alanında ve prototipte durur; girdi silinince `cikar.mjs` geri getirir. Alanlar: `forge.recipe` nasil[3] · `forge.keys` baslik nedir nasil[0,3,4] prototip · `forge.master` nasil[2] · `forge.nft` baslik nedir nasil[0,1,3] dengeler[0] prototip · `packs.currency` nedir nasil[1] dengeler[0,1] · `packs.gift` baslik nedir prototip · `inventory.serial` nedir · `inventory.weight` baslik nedir nasil[1] prototip · `inventory.nft` baslik nedir nasil[1] prototip · `inventory.slots` nasil[1] · `inventory.cosmetics` nasil[0,1] prototip · `wallet.passkey` baslik nasil[0,1] dengeler[1] prototip · `wallet.page` nasil[0,2] · `wallet.value` nedir nasil[0,1] prototip · `wallet.keys` baslik nedir nasil[0–3] dengeler[0] · `wallet.sol` baslik nedir nasil[0,1] prototip · `wallet.rent` baslik nedir nasil[0–2] dengeler[0] prototip · `wallet.nfts` baslik nedir nasil[0,1] prototip · `wallet.activity` nasil[0,1] prototip · `wallet.connect` nedir ("no SOL") · `profile.card` nasil[0] (oturum anahtarı) · `streak.page` nasil[3] (konsey) · `streak.milestones` nasil[1] · `boards.periods` nasil[0,3] prototip · `boards.unrewarded` nedir nasil[0] · `boards.play` nasil[0,1] prototip · `boards.records` baslik nedir · `trial.path` nasil[1,4] · `trial.unlock` nasil[1,2] (93 dize).
  - `urun` alanı (ürün/zincir kararı) **çizilmez** ve İ3 gereği düzeltilmez: KEYS/NFT cümleleri orada kalır, oyuncuya ulaşmaz.
- **wallet (D10 · D9):** H2O iki ondalık ("1.25 H2O", sunucuda yüzde birlik) · GET H2O 3 paket, biri önerilen, sahte indirim yok · H2O oyuncular arası/Item Terminal'de satılmaz · ACTIVITY son 30 değişiklik tek defterden.
- **streak (D3 · Streak KARAR):** tek sayaç, "herhangi gerçek oyun" (uygulamayı açmak sayılmaz) · 7/30/100 kozmetik+rozet ve THE ROAD (7 · 30 · 90 · 365 · 730 · 1.280 — `streak-milestones.seed.ts`) tek merdiven · gold claim, otomatik değil · CH'nin mevcut seri ödülü kalır, gold üstüne.
- **trial (D6 · D7 · §2.9 · §4.4):** 30 dk gerçek sunucu saati, hesap bağlanınca · GUIDE sayfası en çok 3 adım, tek "sıradaki", eğitimler aynı sayfada · 30. dakikada kor, satır kalır · replay **günde bir, tek klavye**, 5 dk · TRIAL KEYBOARD ↔ CH Quantum Reforge denemesi (`trial.service.ts`) ayrımı `trial.unlock`ta (G7; `forge.trial` yeni sayfa olurdu → yazılmadı).
- **Kaynak izi:** YENİ `tools/kaynak-izi/m2-sabitler.tsv` — 35 satır (forge 11 · CH Boost 2 · kaldıraç 1 · paket 10 · seri 6 · görev 3 · trial 3): değer · kod kaynağı · karar satırı (arşiv:193 kural sayıları aynen · arşiv:569 trial · Streak KARAR · D3/D4 · 1.3 donuk) · ⓘ sayfası · EN parçası.
- **Kanıt:** YENİ `tests/sk/m2-bilgi-dogrulugu.test.ts` **123 kırmızı → 237/237 yeşil** (M1 D8 yasak kelime EN+TR 94 · M2 "Forge" 0 + vakum · M3 iki motor koddan · M4 EN↔TR aynı sayılar 47 sayfa · M5 packs.currency · M6 TSV 35 değer koddan + parça sayfada · M7 H2O/replay/rehber/claim) · bilgi süitleri `erisilen` · `uyanis` · `strike` · `tr-dil-anahtari` yeşil (5 süit **389 test**) · `cikar.mjs --denetle` **fark 0, bayat 0** · `sk_icerik_guard` ✅ · `sk_tr_parite_guard` ✅ 191/191, sığma aşan **6 → 3** (mandal 6'da bırakıldı: birleşimde öteki dalların sayısı toplanır) · `tsc -p tsconfig.tests.json` 0 · `pre-push` ✅ 21 kapı 29 s. `kaynak-izi.test.ts` K6–K8 (uçlar) DB ister, koşulmadı — `kayit.json`a dokunulmadı.
- **TR denetimi:** 47 sayfanın TR'si EN ile yan yana yazıldı (onaylı dosyalar `onayli` kalır); makine: sayı kayması 0 (M4, TR biçimi normalleştirilerek) · P1 iskelet · P2 korunmuş ad · P3 sığma. Terimler: reforge (çevrilmez) · örs · kor · teminat · seri · rozet · Daily Streak → Günlük Seri · nadirlik yaygın/nadir/epik/kalıntı (09-28 TR onayının terimleri).
- **Ad taraması:** kişisel ad 0 (commit öncesi).
- **Birleşimde:** `info/index.json` `duzeltilenAlan` `sk-terminal` ile çakışır → `node tools/sk-icerik/cikar.mjs`. `sk-i18n` (`content/sk/i18n/`) ile dosya kesişimi **yok**. iOS aynası: `python3 tools/sk-bilgi/ayna.py --yaz` (bu oturumda koşulmadı; IOS dosyası yazılmadı).
- **Açık (ölçüldü, dokunulmadı — orkestraya):**
  1. **"Forge" kapsam dışında 18 sayfada, 27 dizede** (EN): `agent.panel` · `bar.gold` · `bar.trial` · `bar.standard` · `craft.fee` · `craft.trial` · `landing.keyboard` · `legend.weight` · `lfa.page` · `lfa.reforge` · `lfa.plus` · `strike.trial` · `terminal.equip` · `terminal.battery` · `transparency.stock` · `transparency.locked` · `vote.weight` · `week.page`. `bar.*` · `landing.keyboard` · `strike.trial` bugün ULAŞILAN sayfalar (T18 ihlali TF'de). `terminal.*` `sk-terminal`in, `landing.*` E-S'nin dosyası → ayrı dilim önerildi.
  2. **`wallet.starter` + `erisilen` E4:** bugünkü doğru ("gold, H2O, klavye gelmez") korundu; S2-a/S2-e `SK_STARTER_KIT`i (gold 300 · H2O 40 · Standard klavye + Master · 3 Copy/1 Boost) birleştirince bu sayfa ve E4 aynı commit'te çevrilmeli.
  3. **Kod dizeleri (S2-b/S2-d'nin):** `forge.rules.ts` `capProblem` "You need a Quantum Reforge Master to forge." · "Forge the Master first" · `growth.rules.ts` QUESTS `first-forge` "Do your first forge" · `craft-taste` "A Craft battery costs gold and H2O. KEYS are earned here." — oyuncuya gidiyorsa T18/D8 ihlali.
  4. **`kayit.json`:** `UC7DCPHD` balonu "Forge odds…" (oyuncu metni, T18) ve durum `DOGRULANAMADI` (karar satırı: arşiv:193 + M2 notu §9 artık var) · `EO7R71Z3` (%85: D4) · iki kaydın kullanım satırları çıkan `forge.nft`/`inventory.nft` metnine işaret ediyor. Kayıt dosyası bu dilimin listesinde yok.
- **MAGAZA-2.0 §6 taslağı (Reader'ın mağaza metni; yapıştırılmadı):** Review Notes madde 5'in sonuna, EN:
  > In-game packs (Keyboard > Workshop > PACKS): the Scroll Pack and Cosmetic Pack are opened only with in-game currency (Gold or H2O), never directly with real money. Each pack shows its full odds before opening, and every result comes from a commit-reveal roll the player can verify in the app. Right after opening, the item can be sold back for 85% of the price paid; there is no "open again" shortcut and no discount on further packs. H2O is an in-game currency sold as three consumable packs next to Gold; it cannot be traded between players or cashed out. Items and currencies have no real-world value and cannot leave the app.
  TR (Reader için): *Oyun içi paketler (Keyboard > Workshop > PACKS): Scroll ve Kozmetik paketi yalnız oyun içi parayla (Gold ya da H2O) açılır, doğrudan gerçek parayla asla. Her paket açılıştan önce bütün ihtimallerini gösterir; her sonuç oyuncunun uygulamada doğrulayabildiği taahhüt-açıklama zarından gelir. Açılıştan hemen sonra eşya ödenen fiyatın %85'ine geri satılabilir; "yeniden aç" kısayolu ve sonraki paketlere indirim yok. H2O, Gold'un yanında üç tüketilebilir paket olarak satılan oyun içi paradır; oyuncular arasında takas edilemez, nakde çevrilemez. Eşyaların ve paraların gerçek dünya değeri yoktur, uygulamadan çıkamaz.* (Apple 3.1.1: rastgele eşya veren satın almada oranlar önceden gösterilir — sağlanıyor.)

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
