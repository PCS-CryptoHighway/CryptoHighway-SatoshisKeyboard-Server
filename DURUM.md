# DURUM.md — save point (son güncelleme: 2026-08-29)

> **Yeni oturum buradan devam eder.** Bu dosyayı oku, `AKTİF GÖREV`in
> altındaki `SONRAKİ ADIM`ı al ve yürüt — soru sorma, plan yapma, başla.
> Bir adım bittiğinde bu dosyayı **aynı turda** güncelle: iş `TAMAMLANANLAR`a
> taşınır, yeni `SONRAKİ ADIM` yazılır. Güncellenmemiş DURUM.md = bitmemiş iş.
> Çalışma dizini: bir **git worktree** (`.claude/worktrees/kusak-0`), dal
> `asc-gonderim-kapisi`. `main`e push YOK.
>
> 🔴 **ÖNCELİK (T9, Reader):** **iOS + BACKEND önce.** Android/Play sıraya
> girmez — kaynak değil, dönüştürülecek eski bir RN sürümü (Kuşak 3). Ve
> sınır birebir: *"sunucuyu backendi ve IOS u bozma"*.

---

## AKTİF GÖREV

**Rapor 08'in ORTA bulguları** (§2) — kritikler bitti, sıra O kovasında:

| # | Kusur | Neden |
|---|---|---|
| **O-2** | `applyMutationTx` idempotency check-then-insert ⇒ eşzamanlı replay'de P2002 → oyuncuya **500** | Çift grant OLMUYOR (tx geri sarılıyor) ama ikinci istek `replayed:true` yerine 500 alıyor |
| **O-3** | `updateSubscriptionStatus` check-then-insert ⇒ eşzamanlı webhook'ta P2002 → 409 → **Apple sonsuz retry** | `upsert` olmalıydı |
| **O-4** | `purchase` idempotent-hit dalı **REFUNDED**'a bakmıyor ⇒ iade edilmiş işlem "başarılı" görünüyor | İstemci transaction'ı finish ediyor |
| **O-5** | Refund kaynak eşleştirme `findFirst + OR` **sırasız** ⇒ yanlış Purchase iade edilebilir | `orderBy` yok |
| **O-6** | `originalTransactionId ?? ''` boş-dize sentinel'i | Boş dize taşıyan TÜM satırlar aynı kovaya düşüyor |
| **O-7** | Askı kaldırma yalnız `UserItem`'a bakıyor, **P1X borcunu görmüyor** | P1X borçlusu hatalı askıdan çıkıyor |

## 🔴 AÇIK — §4q · ÜRÜNLER İNCELEMEYE GİREMEDİ (2026-08-29)

**Durum:** uygulama `WAITING_FOR_REVIEW` (gönderim `a84f2c27`) ama
**13 ürünün 0'ı** iliştirilmiş. Yani 1.2 onaylanırsa uygulama yayınlanır ve
**hiçbir şey satılamaz**.

**Ne yapıldı:** Reader onayıyla `kapi:ilistir` koşuldu. Adım 1-2 çalıştı
(gönderim iptal → yeni gönderim) ⇒ **kuyruk sıfırlandı (~47 saat)**. Adım
3'te 14 kalemin 14'ü `409 · unknown relationship` aldı. Doğru uçlarla
yeniden yazıldı (`kapi:tamamla`) ⇒ **uygulama incelemeye geri girdi**, ama
ürünler yine giremedi (`409 · cannot be reviewed`).

**🔬 SEBEP ÖLÇÜLDÜ — araçta değil, API'de.** Apple'ın kendisine saydırıldı
(`kapi:sozluk` · `kapi:engel`, ikisi de salt-okur):

| Soru | Cevap |
|---|---|
| `reviewSubmissionItems` ilişkileri | yalnız 5; `inAppPurchaseV2`/`subscription` **400 geçersiz** |
| `appStoreVersions` ürün ilişkisi | **YOK** (12 ilişkinin hiçbiri) |
| `inAppPurchaseSubmissions` / `subscriptionSubmissions` | **VAR** ama 13/13 `409` |
| Ürünlerde eksik | **YOK** — 13/13 yerelleştirme ✓ fiyat ✓ görsel ✓ not ✓ bölge ✓ |

⇒ **Hiç yayınlanmamış uygulamada ürünleri ilk incelemeye sokmanın API yolu
YOK.** Kalan yol **ASC arayüzü** — reçete `READER_RUNBOOK §4q`.

⚠ **DÜRÜST KAYIT: 47 saatlik kuyruk bedeli ödendi ve hedefe ULAŞILMADI.**
Bedeli ödeten şey aracın ön kontrolüydü: "13/13 READY_TO_SUBMIT · tek aktif
gönderim · plan 14 kalem" diyordu ve **hepsi doğruydu** — ama POST'u hiç
denemediği için düşen adımı ölçmüyordu. Yanlışın şekli doğrununkiyle aynıydı.

**🔴 READER'DA:** ASC → App Store → 1.2 → *In-App Purchases and
Subscriptions* → 13 ürünü seç → Save. Sürüm incelemede olduğu için ASC izin
vermezse: iptal→ekle→gönder (kuyruk **ikinci kez** sıfırlanır) ya da bekle.
**Karar senin; tek başıma ikinci kez iptal etmem.**

---

## SONRAKİ ADIM

**O KOVASI BİTTİ.** Rapor 08 §2'nin altı kaleminin altısı da kapandı
(O-2·O-3·O-4·O-5·O-6) ya da **bayat çıktı** (O-7).

Sıradaki iş kolu Reader'ın vereceği brief ya da imlecin askıdaki kalemi.
✅ **K-2 prod drift ölçümü KOŞTU** (aşağıda, salt-okur). Geriye yalnız
**onarım kararı** kaldı ve o Reader'ın — prod veri mutasyonu.

### 🔬 K-2 PROD DRIFT ÖLÇÜMÜ KOŞTU — SALT OKUR (2026-08-29, Reader izniyle)

Prod'a **hiçbir dosya yazılmadı** (program `node --eval` argümanı olarak
geçti), **hiçbir satır güncellenmedi**. Aritmetik `Prisma.Decimal` ile —
değerler `Number` güvenli aralığının sınırında (8.8e15).

**69 `MemoryCore` satırının 21'i sapmış.** Ve tek bir aile değil, ÜÇ:

| Aile | Satır | Ne | Onarım güvenliği |
|---|---|---|---|
| **① AYRIM BOZUK, TOPLAM KORUNMUŞ** | **4** | `agg(B+R) == Σhavuz(B+R)` — kusur yalnız bakiye/rezerv ayrımını bozmuş | ✅ **GÜVENLİ** — para yaratmaz/yok etmez |
| **② SEED/TEST HESABI** | **12** | hepsi 2026-04-13 kaydı, **0 işlem**, tam **3000** — `MemoryCore.p1xBalance` şemada `@default(3000)` ama havuz satırları 0 ile yazılmış | ⚪ oyuncu parası DEĞİL |
| **③ GERÇEK ARTIK** | **5** | `decided` 190.939 · `reader` 28.677.442 · `decision` 43.043.642 · `ilkusta` 72.000.000 · `decide` 108.000.000 | 🔴 **READER KARARI** — gerçek yaratım |

**Gerçek hesaplardaki toplam artık: 251.912.023 P1X.**
⚠ Mertebeyi kaybetme: `decision`'ın bakiyesi 8,86e15; 43M artık onun
**%0,0000005'i**. Asıl büyük sayı artık değil, **yanlış sınıflandırma**:
4,5e15 P1X `p1xBalance`ta duruyor, oysa `p1xReserved`ta olmalıydı.

🔴 **VE ÖLÇÜM BİR ŞEYİ DE DOĞRULADI: SIZINTI DURMUŞ.** İki koşum arasında
`ilkusta` aktif oynadı ve aggregate'i **+668.603.233.758** değişti — ama
**sapması BİREBİR aynı kaldı** (ΔB 465.412.780.737.237). Yani `5e35d31`
düzeltmesi prod'da tutuyor; birikmiş fark **donmuş**, büyümüyor.

**ÖNERİ (karar senin, prod veri mutasyonu):**
1. **① (4 satır)** — şimdi onarılabilir, değer-nötr olduğu ÖLÇÜLDÜ.
2. **② (12 satır)** — test hesabı; onarım kozmetik, oyuncu etkisi sıfır.
3. **③ (5 satır)** — artığı sıfırlamak o hesapların gösterilen bakiyesini
   düşürür. Beşi de senin/ekibin hesabı görünüyor (13k–24k işlem).
   Karar senin; ben yazmam.

---

### 🔬 O-7 BAYAT ÇIKTI — kanıtıyla (2026-08-29)

İddia: *"askı kaldırma yalnız `UserItem`'a bakıyor, P1X borcunu görmüyor."*
**Koda karşı ölçüldü ve çürüdü.**

| Ne ölçüldü | Sonuç |
|---|---|
| `resultedInSuspension` yazan dallar | **4/4 okundu** — TOPUP-GOLD · TOPUP-P1X · ITEM · PACK |
| `isUserStillNegative` dalları | **4/4 okundu** — itemId'li · PACK · TOPUP · varsayılan |
| Düşülen defter ↔ sorulan defter | **EŞLEŞİYOR**, ve dallar yapısal olarak birbirini dışlıyor: GOLD topup `itemId` YAZAR + `UserItem`ı düşer · P1X topup `itemId` YAZMAZ + `memoryCore`u düşer |
| P1X dalı gerçekten soruluyor mu | **EVET** — `memoryCore.poolBalances` toplamı `< 0` |
| Nöbeti var mı | **VAR** — `tests/refund/grace-recovery-clears.test.ts` → *"HÂLÂ NEGATİF: askı GERÇEKTEN uygulanır"* havuz bakiyesini **−1000** yapıp askıyı doğruluyor |

Kapanış zaten koda yazılıydı: 2026-08-19 düzeltmesi (*"düşülen defter ile
sorulan defter farklıydı"*). ⇒ Yapılacak iş YOK.

⚠ **Kalan GERÇEK ve ayrı bir kalem:** repoda `isSuspended: false` yazan
**hiçbir satır yok** — askı kodla geri alınamıyor. Bu bir kod kusuru değil,
eksik bir **operasyon yolu**; Reader kararı ister (destek akışı).

⚠ Her kalem **koda karşı ÖNCE ölçülür** — bu turda raporun 3 iddiası bayat,
2'si eksik kapsamlı çıktı.

### 🔴 KAPI ARTIK GERÇEKTEN ÖLÇÜYOR (2026-08-29, bu turda düzeltildi)

Tam süit **kararsızdı** ve bunu kimse ölçmemişti. İki ardışık koşum:

| koşum | kırmızı | süit | kurbanlar |
|---|---|---|---|
| 1 | 18 | 4 | `store` ikilisi + analytics + pre-registration |
| 2 | **86** | **14** | `store` ikilisi + **tamamen başka 12 dosya** |

Hiçbiri gerçek değildi: Postgres `max_connections=100` ve bağlantı sayısı
süit başına ~1 artıyordu (43. süitte **49** · 151. süitte **96**). Tavana
varınca sonraki SUÇSUZ testler `FATAL: sorry, too many clients already` ile
düşüyordu. Kök neden: teardown Prisma **singleton**'ını kapatıyordu ama
**19 dosya** kendi `new PrismaClient()`'ını açıyordu ve hiçbiri kapanmıyordu
(en pahalısı `src/seed/start.ts` — neredeyse her süit import ediyor).

⇒ 18'i singleton'a bağlandı (19.'su `tme.cron` — advisory kilit AYRI oturum
ister ve `finally`de `$disconnect` ediyor, meşru). Ölçüm: 32. süitte bağlantı
**0**. Cırcır: `tests/setup/prisma-baglanti-sizintisi.test.ts` — istisna
listesi bedava değil, **kapatmayı KANITLAMAK zorunda**.

⚠ **Bunun ağırlığı 5 (alet) değil 2 (iddia doğruluğu):** kararsız kapı hem
hayalet kırmızı üretir hem GERÇEK bir regresyonu onun içinde gizler.

---

## GÖREV LİSTESİ

- [x] ~~**rebase → K-5 · K-6 · K-7**~~ ✅ (10 test · 4 mutasyon)
- [x] ~~**O-6 · O-5**~~ ✅ — boş-dize sentinel'i `null` oldu (kolon zaten `String?`;
      aynı dosyadaki `PurchaseIncident` yazımı **zaten doğruydu**, tip onu yasaklıyordu)
      ve üç sırasız `findFirst + OR` **tek kapıya** indi: boş aday sorulmaz ·
      `transactionId` önce · `orderBy: { createdAt: 'desc' }`. **6 test · 4 mutasyon**
- [x] ~~**Süit bağlantı sızıntısı**~~ ✅ — kapı kararsızdı (18 ↔ 86 kırmızı, kurbanlar farklı)
- [x] ~~**O-4**~~ ✅ — **ve ölçüm suçluyu KAYDIRDI.** Sunucu yanıtı satırın
      tamamını döndürüyor, yani `status: "REFUNDED"` gövdede ZATEN vardı;
      **istemci okumuyordu** (`PurchaseVerificationData` yalnız `delivered`).
      Oyuncuya "Already yours ✓ nothing was charged" deniyordu — iki yarısı da
      yalan. Sunucu (`d9ca1f0`): consume tekrarı yapılmaz · ayrı log · `status`
      sözleşmesi çivili (**4 test · 3 mutasyon**). iOS (`b315862b`):
      `PackDeliveryOutcome.reversed` + dürüst EN/TR mesaj + İKİZ (Founder)
      (BUILD error:0 · strings_doctor 0 · 131 nöbet kırmızı yok)
- [x] ~~**O-2**~~ ✅ — idempotency oku-sonra-yaz'dı; sahiplenme artık transaction'ın
      İLK yazısı (`createMany`+`skipDuplicates`). **4 test · 3 mutasyon**
      ⚠ Nöbetin sınırı yazıldı: 8-eşzamanlı davranış testi yarışı fiilen
      sürmüyor (yerel DB sıralıyor); çivileyen iddia YAPISAL sıra + M2
- [x] ~~**O-3**~~ ✅ — webhook yaratması aynı desen; **ve ölçüm ikinci bir açık
      buldu:** webhook'la doğan abonelik **rol almıyordu** (erken `return`).
      İki dal birleştirildi. **4 test · 3 mutasyon**
- [x] ~~**O-7**~~ ✅ **BAYAT** (yukarıda, kanıtıyla) — yapılacak iş yok
- [x] ~~**K-16**~~ ✅ — kapsam raporun **4 katı** çıktı (5 → 18 → **21**, son artışı
      DERLEYİCİ buldu). `meta` artık zorunlu: deftersiz para hareketi **derlenmiyor**
- [x] ~~**Prod drift ölçümü (K-2 kuyruğu)**~~ ✅ **KOŞTU** (salt-okur) —
      21/69 satır sapmış, ÜÇ aile, sızıntı DURMUŞ. Onarım kararı Reader'da
- [ ] O-2 · O-3 · O-4 · O-5 · O-6 · O-7 (orta bulgular, rapor 08 §2)

## 🔴 READER'IN ELİNDE (kod bunları bekler)

| Kalem | Durum | Ne yapılacak |
|---|---|---|
| ~~KUŞAK 0 taslak PR~~ | ✅ **AÇILDI — [PR #3](https://github.com/PCS-CryptoHighway/CryptoHighwayServer/pull/3)** (draft · 5 commit · 23 dosya) | Birleştirmek Reader'ın kararı |
| ~~GitHub izni~~ | ✅ **VERİLDİ** — klasik PAT `~/.claude/secrets/github-pat` (600). Org OAuth kısıtlaması PAT'ı etkilemiyor: `GET /user` 200 · `GET /repos` 200 | 🔴 **Kalan temizlik:** ilk (sızan) token hâlâ canlı — github.com/settings/tokens → **"Never used"** olanı sil |
| ~~Play izni~~ | ✅ **VERİLDİ** — yoklama `403` → `404` (erişim açık) | — |
| ⏸ **Play listelemesi** | **KUŞAK 3'E PARK EDİLDİ (T9)** — Android kaynak değil, dönüştürülecek eski RN sürümü. Metin API ile yazıldı (200) ama commit **`400 · no data safety declaration`** ile reddedildi ⇒ **canlıda değişiklik YOK** | Sırası gelince: Data Safety formu → sonra metin+IARC. Paket + cevap taslağı `~/.claude/plans/play-listeleme-uyum-paketi.md` |
| ~~iOS D25~~ | ✅ **RAPOR BAYAT ÇIKTI (2026-08-29 ölçümü)** — iOS silme uçtan uca ÇALIŞIYOR: `UserViewModel:407` önce `DELETE /users/{uid}` çağırıyor, başarılıysa Firebase'i siliyor, düşerse "hiçbir şey silinmedi". Sıra BİLİNÇLİ (2026-08-10 kararı, gerekçesi kodda) | Yapılacak iş YOK. `DELETE /users/me` bir bug düzeltmesi değil, sözleşme sıkılaştırması (kimlik yoldan değil jetondan) |

---

## TAMAMLANANLAR

### 2026-08-29 · dal `asc-gonderim-kapisi` (6 commit)

| Commit | İş |
|---|---|
| `c23e685` | `kapi:gonderim` npm girişi — 6 kardeşinin vardı, bunun yoktu |
| `1ddd21c` | **Metadata penceresi tersine döndü** (runbook'un bayat hükmü düzeltildi) + 🔴 **sıra tuzağı** yazıldı |
| `4e92169` | `COMPLETE` ONAY DEĞİL — iptal edilen gönderim de öyle görünüyordu |
| `51f122d` | iOS deposu yolu **6 yerde** kopyalanmıştı → tek çözücü `src/test-support/ios-repo.ts` |
| `c496c55` | **K-13** kimlik töreni yarışı (7 test · 4 mutasyon) |
| `1084652` | **K-2** aggregate ↔ havuz desync (6 test · 4 mutasyon) |

**ASC KAPANDI:** `ALLOW_WRITE=1 npm run kapi:metadata` → 8/8 HTTP 200
(yasaklı `[tr] subtitle = Billionaire Simulation` GİTTİ) → `kapi:gonderim`
→ **1.2 `WAITING_FOR_REVIEW`** · `kapi:sapma` **0 sapma**.

### 2026-08-29 · dal `asc-gonderim-kapisi` — refund üçlüsü

`c68359f` **K-5 · K-6 · K-7** — 10 test · 4 mutasyon.
· K-5: 4 noktada oku-hesapla-yaz → tek geçiş `itemMiktariniDegistir` (atomik)
· K-6: `reversedAt` sahiplenmesi transaction'ın İLK adımına, koşullu
· K-7: ayrıştırma hatası 200 (kalıcı) · işleme hatası **503** (Pub/Sub retry)
🪞 M2 ilk turda yeşil kaldı — `Promise.all` çakışmayı garanti etmiyor;
emsal `kontenjan-yarisi` gibi yapısal iddia eklendi.
⚠ Rebase sonrası `--force-with-lease` gerekti (kendi dalım, kimse dokunmamış).

### 2026-08-29 · dal `asc-gonderim-kapisi` — K-16

`(bu commit)` **K-16** deftersiz para hareketi artık DERLENMİYOR · 7 test ·
3 mutasyon · üç `tsc` kapsamı da 0 · süit 2665, 11 kırmızı artmadı.
🪞 M1 ilk turda yeşil kaldı (mutasyon `meta?` değil VARSAYILAN verdi) —
nöbet sertleştirildi, iki şekli de arıyor.

### 2026-08-29 · operasyon (kod dışı)

- **Süreklilik motoru kuruldu** — `CLAUDE.md` · `DURUM.md` · `HUKUM-DEFTERI.md` · `THE_NEW_READER.md`
- **KUŞAK 0 taslak PR #3 açıldı** (API ile; açık PR var mı diye ÖNCE bakıldı, ikinci kopya açılmadı)
- **GitHub izni çözüldü** — org OAuth App kısıtlaması ölçüldü (403), klasik PAT ile aşıldı
- ⚠ **Bir token sızdı ve iptal edilecek** — `!` öneki + `read -p` (bash) hataları bendeydi;
  komut zsh'de test edilerek düzeltildi (`read -rs "T?PAT: "`). Diskteki geçmişte iz: **0 satır**.

### 2026-08-29 · dal `worktree-kusak-0` (KUŞAK 0, 5 commit — [PR #3](https://github.com/PCS-CryptoHighway/CryptoHighwayServer/pull/3) draft)

`80fbccc` mock ödeme FAIL-CLOSED (K-8) · `a70d111` abonelik iadesi CLAWBACK
(K-3) · `fffd67c` sohbet IDOR (K-11, 7 mutasyon) · `6345b26` hesap silme 22
FK'sız tablo + GDPR m.20 export (K-12·D25, 9 mutasyon) · `4a86bea` sandbox
alımı `starter_099` penceresini yakıyordu (§1.6.1, 3 mutasyon).

---

## BACKLOG (sırası gelmedi, unutulmadı)

- **TME FAZ 2b — ARK** (`phaseMask`/`standPhase` + `phaseOf(mask)`, sonra
  iOS `StandArcView`). Bayrak açılışı `TME_STAND_ENABLED` **Reader kararı**
  (defter tutmaya başlamak geri alınamaz).
- **Çapraz-depo nöbetlerinin sessiz yeşili** — iOS deposu yoksa hâlâ
  sessizce yeşil (jest'te "uyarı" durumu yok). Bu makinede depo VAR ve
  ölçüm koşuyor; deposuz ortamda körlük geri gelir.
- **`tests/store/` 11 kırmızı** — belgeli kasıtlı borç, ARTMAMALI. Bu sayı
  her tam süit koşumunda kontrol edilir.
- Clash eşleştirme sonrası: kart yetenekleri · alan etkileri · iOS istemcisi.
- Rift/photon: `submit-score` hâlâ istemci-güvenli; `/photon` gate KALIR.
