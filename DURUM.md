# DURUM.md — save point (son güncelleme: 2026-08-29)

> **Yeni oturum buradan devam eder.** Bu dosyayı oku, `AKTİF GÖREV`in
> altındaki `SONRAKİ ADIM`ı al ve yürüt — soru sorma, plan yapma, başla.
> Bir adım bittiğinde bu dosyayı **aynı turda** güncelle: iş `TAMAMLANANLAR`a
> taşınır, yeni `SONRAKİ ADIM` yazılır. Güncellenmemiş DURUM.md = bitmemiş iş.
> Çalışma dizini: bir **git worktree** (`.claude/worktrees/kusak-0`), dal
> `asc-gonderim-kapisi`. `main`e push YOK.

---

## AKTİF GÖREV

**Rapor 08'in refund üçlüsü** — üçü de para + sessiz kayıp sınıfı, üçü de
`refund.service.ts` / `refund.controller.ts` içinde:

| # | Kusur | Neden ağır |
|---|---|---|
| **K-5** | Atomik olmayan read-modify-write (`newGoldQty = okunan - decBy` → `update`) | Okuma-yazma penceresinde araya giren bir grant (atomik `increment`) **tamamen silinir**. PACK dalı döngüde tekrarladığı için pencere daha geniş. Aynı serviste P1X tarafı satır kilidiyle DOĞRU yapıyor — item tarafı almamış. |
| **K-6** | `reverseRefund` idempotency `$transaction` DIŞINDA | İki eşzamanlı REFUND_REVERSED ikisi de `reversedAt === null` görür → item/gold **iki kez** geri yüklenir. |
| **K-7** | Google iade webhook'u TÜM hataları yutup **200** dönüyor | Pub/Sub 200'ü ACK sayar, bir daha göndermez → iade **kalıcı kaybolur**. Apple tarafında aynı sınıf DOĞRU yazılmış; bu dosyada ters. |

## SONRAKİ ADIM

🔴 **ÇAKIŞMA KARARI — PR AÇILDI, ama BİRLEŞMEDİ.**

`refund.service.ts` **iki dalda birden** değişti:
- `worktree-kusak-0` → KUŞAK 0.1 abonelik iade **clawback**'i → **PR #3 açık (draft)**
- `asc-gonderim-kapisi` → bu dal (şu an buradayız)

⚠ PR'ın AÇILMASI çakışmayı çözmez; **birleşmesi** çözer. O yüzden:

✅ **PR #3 BİRLEŞTİ** (`5f0e57e`, 2026-08-29 09:41Z) ⇒ çakışma kalktı.
✅ **K-16 İNDİ** (bekleme sırasında yapıldı).

**SIRADAKİ:**
1. `git fetch origin main && git rebase origin/main`
2. Sonra **K-5 · K-6 · K-7** (refund üçlüsü) — her biri koda karşı ÖNCE ölçülür

Ölçüm sırası (her kalemde, kod yazmadan önce): kusuru **koda karşı doğrula**
— rapor bayat olabilir; bu turda §1.6.1'in 1. maddesi ve K-11'in bir maddesi
bayat çıktı.

---

## GÖREV LİSTESİ

- [ ] **rebase → K-5 · K-6 · K-7** (refund üçlüsü)
- [x] ~~**K-16**~~ ✅ — kapsam raporun **4 katı** çıktı (5 → 18 → **21**, son artışı
      DERLEYİCİ buldu). `meta` artık zorunlu: deftersiz para hareketi **derlenmiyor**
- [ ] **Prod drift ölçümü (K-2 kuyruğu)** — aggregate ↔ havuz toplamı
      karşılaştıran **salt-okur** sorgu; onarım koşumu ancak ondan sonra ve
      Reader onayıyla (prod veri mutasyonu)
- [ ] O-2 · O-3 · O-4 · O-5 · O-6 · O-7 (orta bulgular, rapor 08 §2)

## 🔴 READER'IN ELİNDE (kod bunları bekler)

| Kalem | Durum | Ne yapılacak |
|---|---|---|
| ~~KUŞAK 0 taslak PR~~ | ✅ **AÇILDI — [PR #3](https://github.com/PCS-CryptoHighway/CryptoHighwayServer/pull/3)** (draft · 5 commit · 23 dosya) | Birleştirmek Reader'ın kararı |
| ~~GitHub izni~~ | ✅ **VERİLDİ** — klasik PAT `~/.claude/secrets/github-pat` (600). Org OAuth kısıtlaması PAT'ı etkilemiyor: `GET /user` 200 · `GET /repos` 200 | 🔴 **Kalan temizlik:** ilk (sızan) token hâlâ canlı — github.com/settings/tokens → **"Never used"** olanı sil |
| **Play izni** | ölçüldü (3×): SA jetonu ALIYOR, Play API **403 "caller does not have permission"**. Hata mesajı `SERVICE_DISABLED` DEĞİL ⇒ **API açık, eksik olan konsol yetkisi** | 🔴 **"API access" sayfasında GÖRÜNMEZ** (GCP projesi bağlı değilse listelenmez). Doğru yol: Play Console → **Users and permissions** → **Invite new users** → e-posta `firebase-adminsdk-fbsvc@cyriptohighway.iam.gserviceaccount.com` → app `com.pcs.cryptohighway` → izin **"Edit store listing, pricing & distribution"** |
| **Play konsol metni** | paket HAZIR | `~/.claude/plans/play-listeleme-uyum-paketi.md` — kopyala-yapıştır |
| **iOS D25** | sunucu tarafı HAZIR | iOS "Delete Account" düğmesi `DELETE /users/me`'yi çağırmıyor — **başka depo** |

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
