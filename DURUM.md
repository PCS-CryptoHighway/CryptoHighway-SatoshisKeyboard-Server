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

🔴 **ÖNCE ÇAKIŞMA KARARI — kod yazmadan önce bu çözülür.**

`refund.service.ts` **iki dalda birden** değişti:
- `worktree-kusak-0` → KUŞAK 0.1 abonelik iade **clawback**'i (PR bekliyor)
- `asc-gonderim-kapisi` → bu dal (şu an buradayız)

İki seçenek:
1. **PR birleşince** bu dalı `main`den rebase et, sonra refund üçlüsüne başla (temiz)
2. PR beklemeden başla ve birleşmede elle çöz (hızlı ama çakışma kesin)

⇒ **Öneri: (1).** Bu yüzden PR'ın açılması bir "sonra bakarız" değil,
sıradaki işin ÖN KOŞULU. PR açılmadıysa refund üçlüsü yerine çakışmayan bir
kalem seçilir (aşağıdaki BACKLOG'dan **K-16**).

Ölçüm sırası (kod yazmadan önce, her seferinde): kusuru **koda karşı doğrula**
— rapor bayat olabilir; bu turda §1.6.1'in 1. maddesi ve K-11'in bir maddesi
bayat çıktı.

---

## GÖREV LİSTESİ

- [ ] **Çakışma kararı** (yukarıda) → sonra K-5 · K-6 · K-7
- [ ] **K-16** — `activeMission` (4 çağrı) + `mission.service.ts:173` (1 çağrı)
      `applyMutation` zinciri DIŞINDA ve meta'sız: bugün bilinen çift-mint yok
      ama bir gün olursa **defterde izi kalmaz** (mutabakat/geri alma yapılamaz)
- [ ] **Prod drift ölçümü (K-2 kuyruğu)** — aggregate ↔ havuz toplamı
      karşılaştıran **salt-okur** sorgu; onarım koşumu ancak ondan sonra ve
      Reader onayıyla (prod veri mutasyonu)
- [ ] O-2 · O-3 · O-4 · O-5 · O-6 · O-7 (orta bulgular, rapor 08 §2)

## 🔴 READER'IN ELİNDE (kod bunları bekler)

| Kalem | Durum | Ne yapılacak |
|---|---|---|
| **KUŞAK 0 taslak PR** | dal `worktree-kusak-0` origin'de, 5 commit | https://github.com/PCS-CryptoHighway/CryptoHighwayServer/pull/new/worktree-kusak-0 · gövde `~/.claude/plans/kusak-0-pr.md` |
| **GitHub izni** | ölçüldü: token GEÇERLİ, org **OAuth App kısıtlaması** → 403 | Klasik PAT (`repo` scope) → `~/.claude/secrets/github-pat`, ya da uygulamayı org'da onayla |
| **Play izni** | ölçüldü: SA jetonu ALIYOR, Play API **403 no permission** | API'yi aç + GCP `cyriptohighway` bağla + `firebase-adminsdk-fbsvc@…`ye "Edit store listing" ver |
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

### 2026-08-29 · dal `worktree-kusak-0` (KUŞAK 0, 5 commit, PR bekliyor)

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
