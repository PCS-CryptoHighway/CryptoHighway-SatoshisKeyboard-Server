# DURUM — Server (2.0 hattı)

> İmleç. 1.3 tarihçesi `Arsiv/DURUM-1.3.md`de (14.872 satır) duruyor.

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

## ⏸ Bekleyen
- `lfa_only_launch_kapisi.py` — "prod kanıtı BAYAT (> 7 gün), `--prod` ile
  yenile". Yenilemek **üretimi okumak** demek; koruma kuralı gereği Reader
  demeden koşulmadı. Push bunu bekliyor.
- Apple Root CA sertifikaları (public, apple.com/certificateauthority):
  gelince 3 süit daha yeşile döner.
