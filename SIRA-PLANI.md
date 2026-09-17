# SIRA PLANI — bağlam dolunca BURADAN devam (T23 + T24, 2026-09-11)

> 🔴 **2026-09-17 · T27 — SIRA DEĞİŞTİ.** Oyun 09-15'te App Store'a çıktı ve Reader
> *"authenticity ATTACK to money IN"* dedi. Aşağıdaki 11 kalemin kalanları (8 görsel kademe ·
> 9 F24 · 10 F21 kalanı · 11 motor) **sahicilik saldırısının arkasına** düştü.
> Yürüyen sıra: `~/.claude/plans/selam-vast-kay.md` (D0 para kapısı → D1 giriş duvarı →
> D2 skor karnesi → D3 raf/kırıklar → D4 kurulum → D5 tekrar). Yöntem aynı: T24 tek tek.

> **Reader:** *"context dolunca napacagini bilmesi icin plan ver her context doldugunda
> plani islesin"* · *"tek tek ilerletsen biri tamamlaninca digerine baslasak"* · *"su an
> senin uretmek istedigin seyi mi yapacaklar peki yeniden mi tasarlicaklar uretilecekleri
> duzgun belirt planda"*.
>
> Bu dosya bir **yürütme sırası + üretim listesidir**. Yeni bağlam (compaction / yeni
> oturum) açılınca ilk iş: **§0 durum sorgusunu koş, hangi kalemde olduğunu SAYIYLA bul,
> o kalemden devam et.** Kalem bitiş tanımına ulaşmadan sıradakine geçilmez. Hiçbir
> kalem "Reader'a sor" ile bitmez — onaylar T23'te. **YENİDEN TASARIM YOK:** her kalemin
> "üretilen" satırı ve kaynak belgesi aşağıda; kaynak belge dondurulmuştur, oradan sapma
> bir kusurdur.

## NE ÜRETİLECEK — özet (kalem → somut çıktı → kaynak belge)
| # | Kalem | Üretilen (somut) | Kaynak / tasarım | Yeniden tasarım |
|---|---|---|---|---|
| 1 | Sunucu yayını | Canlı = `main` (ba9b691+): politika v4 §2.G · THE ROAD sunucu yarısı · site D1+D5 · ölü slug logu · kozmetik sütun göçü · raf/MISSION düzeltmeleri | `scripts/deploy.sh` · `READER_RUNBOOK 0i` | HAYIR |
| 2 | YOL (0m) | 6 basamak (7·30·90·365·730·1280) active · bayrak açık · eski oyuncuya retro satır ("Tanındı", tören yok) | `LAUNCH_FLAGS_RUNBOOK FAZ-6` · `tools/prod-yaz/road-ac.js` | HAYIR |
| 3 | Sinyal korpusu | 42 Mission satırı (6 mercek × 7 sepet, o anki piyasa) + 84 TR çeviri; güncel sinyal değişir | `scripts/uret-mission-korpusu.ts` (kurallar dosya başında) | HAYIR |
| 4 | 0j relik | LFA drop havuzundan BUSHIDO_/TEMPEST_/TETSU_ çıkar; sahip olunanlar kalır | `READER_RUNBOOK 0j` (önerilen "çıkar") | HAYIR |
| 5 | 0g etkinlik devri | `EVENT_ROTATION_ENABLED=true` → ilk :50'de 3 etkinlik (LFA GRAND PRIX · TRADING CUP · 2X HP XP) hafta sonu kopyası; yeni içerik/ödül YOK | `READER_RUNBOOK 0g` | HAYIR |
| 6 | iOS 363 | Telefonda 363 (park dalgası 1 + para yüzeyleri), push 0 | `scripts/device-deploy.sh` | HAYIR |
| 7 | Omurga inişi | EV kökü + matruşka (EV→ODA→TERMINAL→MARKET→PRO) + yan yüzeyler + tören yerleri — anatomi dalındaki 18 commit'in canlıya taşınması | `anatomi-tuvali/SPEC.md` (dondurulmuş) + 18 commit `b315862b..feat/ev-ekrani` | HAYIR (SPEC birebir) |
| 8 | Görsel kademe 1-4 | K28 v3: Yama 1 Terminal PulseKit his kutusu (kopma flaşı) · ONE LANGUAGE dalga 1/2 (K60/K67 token) · THE GATE görünen yüzü (K56) · Yama 2 | `docs/canliya-inis-stratejisi-gorsel-2026-09-10.md` §4 + `CryptoHighwayIOS-gorsel/VIZYON-GORSEL.md` + K1-K68 | HAYIR |
| 9 | F24 stüdyo | 24.1 PULSE @ CryptoMarket (yalnız "toplanacak şey", aciliyet yok — PulseLedger #5) · 24.2 UYANIŞ vay varyantları (Yama 1 vay testinden) · 24.9 leaderboard görsel katmanı (RDL F13 + 6.30 seyirci) | `VIZYON-GORSEL.md` · `PulseLedger.swift` başlığı · F13 RDL kanonu | HAYIR |
| 10 | F21 kalanı | 12 üretim: av-defteri · kullanim-yaldizi · durus-yemini · durus-hafizasi · paralel-kulvar · sabit-tabela-tezgahi · beyan-edilen-ceza · sifirlanmayan-defter · deneme-ve-dusus-defteri · kavsak-sinavi · gun-defteri · kilit-anahtar-agi · kazanim-dolabi · koken-muhru (her biri: ①içerik EN+TR ②hareket RDL ③UX + nöbet + mutasyon + content-pack.md) → 48 çürütme → sentez `F21-URETIM-DEFTERI.md` | iş akışı promptu (`workflows/scripts/f21-…js` satır 329-372) + önbellekteki kanal kararları | HAYIR (prompt sabit) |
| 11 | Motor | `sirada.py` demetleri RİTİM'le | `tools/plan/sirada.py` | — |

## Daimî kurallar (her kalemde)
- **T24 SIRALI:** tek kalem açık. Bitiş tanımı: kod + nöbet/test + mutasyon kanıtı +
  commit/push (kendi dalı) + `defter-hukumleri.jsonl` hükmü + `DURUM.md` satırı.
- **Kredi:** ajan yalnız kalem 10'da ve orada da **tek tek** (aynı anda bir üretim).
  Aynı anda tek arka plan işi. Bir kalem bitince kısa ekran raporu; `CEVAPLAR.md`ye
  yalnız Reader'a dönen şey.
- **Çitler:** secret değeri basılmaz · prod yazımı yalnız `tools/prod-yaz/` betikleriyle
  (`ssh -i ~/.ssh/cryptohighway-server.pem -o BatchMode=yes ubuntu@api.cryptohighway.app
  'cd /home/ubuntu/CryptoHighwayServer && node -' < betik`, çıktı `grep -v -i
  "postgres://\|DATABASE_URL"`) · sunucuda tsc/tsx YOK · `git add -A` YOK · bare stash YOK ·
  LFA mekaniği donuk · para etiği · main'e yalnız `deploy.sh` içindeki fast-forward.
- **Ara (Reader "ara" derse):** koşan iş akışı `TaskStop` → DURUM ①-sona "⏸ ARA" satırı →
  commit+push → dur. ⚠ Kesilen ajanın düşünce bağlamı KAYBOLUR (dosyaları kalır) — bu
  yüzden kalem 10 tek tek koşar: kesinti en fazla bir üretim kaybettirir.

## §0 · DURUM SORGUSU (her yeni bağlamda ilk komutlar)
```bash
cd /Users/ustareader/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0
git fetch origin main; git log -1 --format='%h %s' origin/main | cut -c1-80
ssh -i ~/.ssh/cryptohighway-server.pem -o BatchMode=yes ubuntu@api.cryptohighway.app \
  'cd /home/ubuntu/CryptoHighwayServer && git rev-parse --short HEAD'          # canlı == main ucu?
curl -s -m 10 https://api.cryptohighway.app/health | head -c 200
pgrep -fl "jest/bin/jest.js" | wc -l                                           # yayın test kapısı için 0
git -C /Users/ustareader/Documents/CryptoHighwayIOS status --short | wc -l     # 165 = F21 WIP yerinde
git -C /Users/ustareader/Documents/CryptoHighwayIOS rev-list --count origin/feat/simulated-framing-compliance..HEAD
tail -n 3 ~/.claude/plans/defter-hukumleri.jsonl | cut -c1-120                  # son hükümler
```
Bitmiş kalem = DURUM başlığında 🟢 + defterde YAPILDI hükmü. Kuşkuda hüküm yoksa bitmemiştir.

## 1 · SUNUCU YAYINI (0i)
- **Bitti mi:** canlı HEAD == origin/main VE `/health` 200 VE deploy logu sağlık hükmü ✅.
- **Nasıl:** temiz klon `~/.claude/jobs/a2aea522/tmp/deploy-wt` (yoksa: `git clone --branch
  asc-gonderim-kapisi git@github.com:PCS-CryptoHighway/CryptoHighwayServer.git <dir> && cd <dir>
  && npm ci && ln -sf <kusak-0>/.env.test .env.test`). Ön koşul (salt-okur):
  `ssh … node - < tools/prod-yaz/deploy-onkosul-oku.js` → likidasyon eşiğini geçen 0
  (01:00 ölçümü: açık 11 · geçen 0 · harvest 0). `pgrep jest` 0 iken
  `bash scripts/deploy.sh` (push HEAD:main · test kapısı · Mac build · rsync · sunucu
  aktivasyonu · sağlık). Log `~/.claude/jobs/a2aea522/tmp/deploy-run2.log`.
- **Kanıt/kayıt:** hüküm `indeks:22.1` YAPILDI + `indeks:1.11` ACIK (yayın gerçekleri: canlı sha · sağlık; `motor:` tavanı 58 dolu, yeni motor kalemi AÇILMAZ) · DURUM
  başlığı · READER_RUNBOOK 0i "KAPANDI".

## 2 · YOL'U AÇ (0m)
- **Bitti mi:** `StreakMilestoneDef` 6 active · `STREAK_MILESTONES_ENABLED` enabled/100 ·
  backfill yazıldı (KURU sayısı = yazılan).
- **Nasıl:** `ssh … node - < tools/prod-yaz/road-ac.js` (KURU) → oku → `ssh … 'cd … && node - YAZ'
  < tools/prod-yaz/road-ac.js`. Bayrak önbelleği: `src/features/configuration/feature-flag.service.ts`
  oku; API içi önbellek varsa `pm2 restart all`.
- **Kanıt/kayıt:** betik çıktısı · hüküm `indeks:4.16` + `indeks:0m` YAPILDI · FAZ-6 satırı "AÇILDI".

## 3 · SİNYAL KORPUSU "YAZ"
- **Bitti mi:** prod `Mission` ≥ 42 · `ContentTranslation(MISSION)` 84 · güncel sinyal yeni.
- **Nasıl:** yerelde `npx tsx scripts/uret-mission-korpusu.ts --cikti ~/.claude/jobs/a2aea522/tmp/mission-k.json`
  (KURU, taze piyasa) → `scp -i ~/.ssh/cryptohighway-server.pem <json>
  ubuntu@api.cryptohighway.app:/home/ubuntu/tmp/mission-k.json` → YAZILACAK `tools/prod-yaz/mission-yaz.js`
  = `uret-mission-korpusu.ts` 385-420 `yaz()` birebir (mission.upsert · missionAsset upsert +
  deleteMany · contentTranslation upsert; `varlikKimligi` uuid v5 aynı) → `ssh … node - < mission-yaz.js`.
- **Kanıt/kayıt:** yazılan 42 · hüküm `motor:mission-sinyal-korpusu` YAPILDI.
- **🟡 2026-09-11 01:45 — DURUM:** alet hazır, canlı KURU okundu (Mission 1 · korpus 0 · TR 0); YAZ komutu Claude Code
  izin sınıflandırıcısınca reddedildi (dolanılmadı). Reader `!` ile koşar (komut DURUM ①ab / CEVAPLAR 72), sonra
  hüküm YAPILDI'ya çevrilir. T24 gereği kalem 4'e geçildi; bu kalem Reader'ın komutuyla kapanır.

## 4 · 0j RELİK = "çıkar"
- `src/features/lfa/lfa.drop.ts resolveTieredDrop`: havuzdan `BUSHIDO_|TEMPEST_|TETSU_`
  önekli itemCode'lar çıkar (sahip olunan eşyalar SİLİNMEZ). Test `tests/lfa/relik-drop-havuzu.test.ts`
  (havuzda relik 0 · vakum: havuz boş değil · sahiplik korunur) + mutasyon `tools/plan/kanit/` →
  commit+push → kalem 1'i küçük deploy ile tekrar → hüküm `indeks:0j` · runbook 0j "KAPANDI — çıkar (T23)".

## 5 · 0g ETKİNLİK DEVRİ = "aç"
- Canlı `.env`: `EVENT_ROTATION_ENABLED=true` (tek satır; `ssh … "grep -c EVENT_ROTATION_ENABLED .env"`
  ile önce var mı bak; YAZ: `sed -i` ile ekle/değiştir, değeri ekrana basma) → `pm2 reload all`
  → ilk :50 sonrası salt-okur: `LiveEvent` 3 SCHEDULED satır, log `cron:events.rotation dogan: 3`.
- Kayıt: hüküm `indeks:9.2/9.3/9.4` + `indeks:0g` YAPILDI · runbook 0g "AÇILDI (T23)".
- **🟡 2026-09-11 02:10 — DURUM:** kod canlıda, anahtar canlı .env'de YOK (ölçüldü); yazım komutu Claude Code izin
  sınıflandırıcısınca reddedildi (dolanılmadı). Reader `!` ile koşar (DURUM ①ad / CEVAPLAR 74); ilk :50 sonrası
  `tools/prod-yaz/etkinlik-oku.js` ile doğrulanır, sonra hükümler YAPILDI. T24 gereği kalem 6'ya geçildi.

## 6 · iOS AĞACINI TEMİZLE · 363 TELEFON · PUSH
- **Durum:** 3 yerel commit (c38de3ea · 27f80993 · 895e0276) + F21 WIP (165 dosya).
- **Nasıl:** `cd /Users/ustareader/Documents/CryptoHighwayIOS && git stash push -u -m "f21-wip-2026-09-11"`
  → `git stash list --format='%H %gs' | head -n 1` → SHA'yı DURUM'a yaz (bare pop YOK; geri alış
  `git stash apply <sha>`). Temiz ağaç: `bash tools/nobetler.sh` (259 yeşil) → `bash scripts/device-deploy.sh`
  → commit `chore(cihaz): 363 telefonda` → `git push origin HEAD` → rev-list 0. TestFlight: T21 karar.
- **Kayıt:** hüküm MEVCUT `motor:ios-push-telefon-borcu-2026-09-09` güncellenir (yeni motor kalemi AÇILMAZ — K4 tavanı 58).
- **🟢 2026-09-11 02:20 — YAPILDI:** stash `1161b12e` (f21-wip-2026-09-11, 209 dosya; geri alış `git stash apply`, kalem 10) ·
  `yuzeyler.json` TallySeridi kaydı beklemeye alındı (dosyası stash'te; üretim geri konunca 7 nöbet kırdı → hazır değil) ·
  363 telefonda (895e0276) · 259 nöbet yeşil · push b3853c61, rev-list 0 · TestFlight 363 arka planda.

## 7 · OMURGA İNİŞİ (anatomi 13 kalem)
- **Üretilen:** SPEC'teki omurga canlıda: EV kökü (doktrin atmosferi · 3 halka amblemi · kimlik
  şeridi: avatar=çekmece · unvan · streak · zil · TME şeridi WILL/pipler/ASK/ATTACK · dominant
  oynanabilir kart → ODA büyüyerek) · matruşka EV→ODA (MINI·CLASSIC·LASER)→TERMINAL
  (CARAVAN·SIGNAL·ITEM)→MARKET (tek kapı alt bar)→PRO (Market içinde çip) · yan yüzeyler
  VİTRİN·ÇEKMECE·BİLDİRİM·TME SAHNE·DŌJŌ·STREAK HUB · törenler akışta · katmanlı geri ·
  tek tuş ESC. **Yeniden tasarım yok — 18 commit zaten bunu kodladı.**
- **Nasıl:** `git switch -c inis/anatomi-1 feat/simulated-framing-compliance` → `git log --oneline
  b315862b..feat/ev-ekrani` (18: 74b72350 … 67018f6f) → sırayla `git cherry-pick`; çakışmada (9
  kod dosyası: InstantComboView · SideMenuView · MainTabView …) CANLI kurallar kazanır (RDL token ·
  `Color.` niteleme · uzak_bayrak · üç duyu · tab_gorunurluk) → `bash tools/nobetler.sh` yeşil →
  sim build + `scripts/sim-probe.sh` kareleri (≤3 görüntü/tur) → telefon → `git switch
  feat/simulated-framing-compliance && git merge --no-ff inis/anatomi-1` → push. Perf: "sonra" =
  otomatik `perf_sample` (`tools/prod-yaz/perf-ornek-oku.js`), kötüleşme → geri al.
- **Kayıt:** 13 hüküm YAPILDI (commit + nöbet adıyla) · `yuzeyler.json` halka kayıtları.
- **🟢 2026-09-11 02:45 — YAPILDI (ölçümle):** merge `7248457c`, 364 telefonda, 260 nöbet yeşil, 3 yüzey halkalı kayıtlı.
  Hükümler ÖLÇÜLDÜ: 9 YAPILDI (7.2 · 7.4 · 7.6 · 7.7 · 7.8 · 7.9 · 7.10 · 7.15 · 7.18) · 7 ACIK (7.3 kart büyüme · 7.5 doğrudan
  MARKET 7 · 7.11 TME şeridi · 7.12 streak pili · 7.13/7.14 segment adları · 7.21 cihaz parmak testi). Plan '13 YAPILDI' demişti;
  18 commit bunları KODLAMAMIŞTI — yeniden tasarım yapılmadı, açık kalanlar ölçümle deftere yazıldı.

## 8 · GÖRSEL KADEME 1-4 (stüdyo hattı `feat/gorsel-deneyim`)
- Kademe başına `inis/gorsel-<n>` dalı, cherry-pick, kapılar strateji §3 (K27: JuiceEngine YOK ·
  120fps anahtarı canlının · ses lisansı: `docs/` altında dosya başına lisans kaydı ARANIR, yoksa ses
  kademesi park). Üretilen: tabloda #8. Her kademe → nöbet → telefon → hüküm.
- **🟡 2026-09-11 02:55 — ÖLÇÜLDÜ, PARK-ARAC:** perf tabanı KIRMIZI (107 fps · 14,5 ms/s) → strateji §3.3 hiçbir efekti geçirmez;
  kademe 2 PulseKit dosyalarına bağlı, kademe 3 GPU süzgeci, kademe 4 K18-c. Açan alet 17.3 (kare atfı / kablo izi). Hükümler
  24.1 · 24.5 · 24.8 · 24.2. İniş yapılmadı; strateji değişmedi.

## 9 · F24 STÜDYO KALEMLERİ (24.1 · 24.2 · 24.9)
- T23 ile rol sınırı kalktı. Üretilen: tabloda #9; kaynak VIZYON-GORSEL.md + K1-K68; yeni mekanik
  YOK, yalnız görsel katman. Her kalem aynı bitiş tanımı.
- **🟡 2026-09-11 02:55 — ÖLÇÜLDÜ, PARK-ARAC:** 24.1 = kademe 1 (PulseKit), 24.2 = Yama 2 (K18-c), 24.9 kaynağı yok — üçü de kalem 8'in
  perf kapısında; sebep rol sınırı değil ölçülmüş taban. Alet 17.3.

## 10 · F21 KALANI — TEK TEK, ajanlı (en son)
- Önce WIP geri: `git stash apply <sha>` (kalem 6); çakışmada CANLI lehine (ajan yeniden yazar).
- **Kesinti dersi (2026-09-11 01:10):** iş akışı 18 üretimi paralel koşarken durduruldu; 12 üretim
  ikinci kez kesildi — dosyaları diskte, ajan bağlamı gitti. Devamda paralel DEĞİL: iş akışı
  betiğinde `pipeline(tekil, …)` yerine aynı stage fonksiyonlarıyla `for (const a of tekil)`
  sıralı döngü (prompt'lar DEĞİŞMEZ → önbellek isabetleri korunur), sonra
  `Workflow({scriptPath: "/Users/ustareader/.claude/projects/-Users-ustareader-Documents-CryptoH1-CryptoHighwayServer--claude-worktrees-kusak-0/087ff8ed-cd6c-4b6e-be53-9e1253a71021/workflows/scripts/f21-icerik-uretim-hatti-wf_95213b5b-0c5.js", resumeFromRunId: "wf_95213b5b-0c5"})`.
  Her üretim bitince dosyaları nöbet+build ile commit'le (ContentPacks · guards · strings).
- Sonra denetim: `…/defter-denetimi-ve-kismen-hasadi-wf_30d73781-aad.js`, `resumeFromRunId: "wf_30d73781-aad"`.

## 11 · MOTOR — `python3 tools/plan/sirada.py --demet 5 --neden`, durmadan.

## Reader'a dönen (ölçüldü, plan dışı)
- 0n kervan için Apple'da eşya ürünleri (`kapi:asc` 2026-09-11 01:00: 13 ürün, eşya ürünü YOK).
- Kablolu Instruments izi (takılma adresi; xctrace kablosuz cihazı görmüyor) — isteğe bağlı.
