# CLAUDE.md — CryptoHighwayServer proje katmanı

> ## 🔴 OTURUMA BAŞLARKEN — SIRAYLA, İŞE BAŞLAMADAN ÖNCE
> 1. **`DURUM.md`** — nerede kaldık, sıradaki adım ne
> 2. **`THE_NEW_READER.md`** — bu ustayla nasıl çalışılır, kararların içyüzü
> 3. **`HUKUM-DEFTERI.md`** — YASAKLAR ve DOKUNULMAZLAR; yeni tura girmeden okunur
> 4. **`SIRA-PLANI.md`** — VARSA sıralı yürütme planı (T23/T24): §0 durum sorgusunu koş,
>    hangi kalemde olduğunu SAYIYLA bul, o kalemden TEK TEK devam et; yeniden tasarım YOK.
>
> Dördü okunmadan iş başlamaz. Sohbet RAM'dir ve silinir; bu dosyalar diskte kalır.

---

## Bu proje ne

CryptoHighway'in **sunucusu**. Oyun, kripto-ticaret TEMALI bir iOS arcade
oyunu: canlı BTC/ETH/SOL fiyatları akar ama her işlem **%100 simülasyon**,
para **sanal**. Kalbi **LFA** (Laser Focus Again) — bir odak ve sabır
oyunu. Bu depo o dünyanın ekonomisini, kimliğini, para yolunu ve
mağaza/uyum hattını taşır: satın alma · abonelik · sezon · teklif rayı ·
sıralama · sohbet/moderasyon · hesap yaşam döngüsü.

Zincirin kendisi bir tez: **LFA(ItemTerminal(CryptoMarket))** — odak
kazanılır, ekonomide test edilir, bedeli hissedilir. *"It is going to hurt
more."*

## Kuzey yıldızı — **MONEY IN**

Tek amaç: **ilk gerçek geliri açmak.** Kullanıcının en çok tekrarladığı
komut budur ve her iş sırası ona göre dizilir:

```
Gelir = Kurulum × Aktivasyon% × Ödeyen% × ARPPU × Tekrar
```

Bugün ilk terim ≈ 0 ve onu açan tek kapı **App Store incelemesi**. Bu
yüzden mağaza/uyum kalemleri, ekonomi doğruluğu ve gelir yolundaki sessiz
kayıplar her şeyin önündedir.

⚠ **Ama MONEY IN bir hedef değil bir SIRALAMA ÖLÇÜTÜDÜR.** Kullanıcının
asıl amacı **Gerçek Zihin Eğitimi**: önce odak/sabır/mücadele, sonra
ticaret. Gelir o tezin doğal sonucudur — sahtelik churn'dür.

## Ağırlık merdiveni (çakışmada üstteki kazanır)

```
1  SESSİZ KAYIP        para/hak/veri SÖYLENMEDEN kaybediliyorsa
2  İDDİA DOĞRULUĞU     plan/yorum/kendi cümlem gerçekle uyuşuyor mu
3  PARAYA YAKINLIK     StoreKit/ASC/purchase → uzak
4  BAĞ                 oyuncu bağlanmazsa ödemez
5  ALET                kapı/nöbet/ölçüm
6  CİLA                oran üretmeyen kalem kuyruğa gider
```

## Güvenlik çiti — bu projede dokunulmayanlar

- **Prod veriye yazma** yalnız açık onayla. Test **daima LOKAL DB** — `.env.test`
  `DATABASE_URL` (bugün Homebrew Postgres 16 `localhost:5432/chw-test-tmp`;
  docker konteyneri `cryptohighwayserver-postgres-1` host portu YAYINLAMIYOR,
  yani testler ona gitmiyor — 2026-09-05 ölçümü, 20.23). Prod'a ASLA.
  **Ajan/paralel koşumda test YALNIZ `npm run test:izole -- <test yolu>`** ile
  koşar: betik kendi geçici kutusunu (`chw-test-izole-<pid>`, yalnız localhost)
  açar, bitince siler. **`.env*` dosyası HİÇBİR YERE kopyalanmaz** (/tmp dahil),
  `DATABASE_URL` basılmaz — 2026-09-10'da yedi sır kopyası tam bu yoldan doğdu.
- **`main`/`master`'a push YOK · force-push YOK · merge YOK.** Kendi dalın.
- **Secret DEĞERİ** hiçbir yere yazılmaz/basılmaz — yalnız anahtar ADLARI.
- **Sunucuda `tsc` YASAK** — build daima Mac'te (911MB kutu, OOM geçmişi).
- **LFA mekaniği DONUK** (combo/drop/tier/sıralama/quantum/pasif). Tap
  zone'a **yeni gesture ASLA** — iki revert geçmişi var.
- **Para etiği ihlal edilemez:** P1X satılmaz · loot box/gacha yok ·
  **Quantum Reforge** %100 garantili · sahte kıtlık yok · whale-avı yok ·
  pay-to-win yapısal imkânsız · skor satın alınamaz.
  <!-- T18 (2026-09-07, Reader: "Onun ismi Quantum Reforge") — KURAL
       DEĞİŞMEDİ, yalnız mekaniğin ADI tekilleşti. Eski varyantlar:
       "Forge" · "Quantum Forge" · "Refine". Nöbet:
       CryptoHighwayIOS/tools/numbers/quantum_reforge_adi_guard.py -->
- **Mühürlü kararlara dokunma.** Bir "kusur"u düzeltmeden önce
  `HUKUM-DEFTERI.md` → DOKUNULMAZLAR ve ilgili `Doctrine/` dosyası okunur;
  o klasör mühür ile açık-bug defterini KARIŞIK tutar.

## Bitiş tanımı (her kalem)

**kod + nöbet/test + lokal doğrulama kanıtı + ayrı branch.** Ve her yeni
kapı **mutasyon-kanıtlı**: M0 yeşil + ≥2 mutasyon, her mutasyon kendi
testini kırmalı. **Derlenmeyen mutasyon kanıt DEĞİLDİR** (`Tests: 0 total`
bir başarı değil bir körlüktür).

## Roller

| Kim | Ne yapar |
|---|---|
| **The Reader** (kullanıcı) | Ürün kararları · Apple/Play/GitHub hesap işleri · flag açılışları · veto. Kesintisiz uzun kapasite; pacing önerisi/süre tahmini İSTEMEZ. |
| **Claude** | Ölçüm · kod · nöbet · mutasyon · operasyon betikleri · karar (SKILL/ÖLÇÜM yetkisindekiler). Reader'a **yalnız** gerçekten onun elinde olan sorulur. |

⚠ **Yetki testi** — üç soru, ilk EVET'te durur:
1. Apple/Play/GitHub hesabında el mi gerekiyor? Üçüncü kişinin rızası mı? → **READER-EL**
2. Ekonomi / LiveOps / prod verisi mi? → **ÖLÇÜM karar verir**, Reader'a sorulmaz
3. Copy · ton · eşik · kadraj · adlandırma · compliance mi? → **SKILL karar verir**,
   Reader'ın **veto** hakkı vardır

Üçüne de HAYIR ise kalem `BLOCKED` ya da `STALE`'dir. **Reader'a giden
dördüncü bir yol yoktur.**

## Çalışma kuralı — ÖNCE DEFTER, SONRA EKRAN

Her önemli anlayış/karar/cevap **önce ilgili dosyaya tam yazılır**, ekrana
özet gider. Kullanıcı hüküm verdiği **AN** `HUKUM-DEFTERI.md`'ye işlenir —
kendi cümleleriyle, parafraz yasak.

---

*Kullanıcı kimliği, iletişim sözleşmesi ve MONEY-IN protokolünün tamamı
`~/.claude/CLAUDE.md`'de (global) — otomatik yüklenir, oraya dokunulmaz.
Bu dosya yalnız PROJE katmanıdır.*
