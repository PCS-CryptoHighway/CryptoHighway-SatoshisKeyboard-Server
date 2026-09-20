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
