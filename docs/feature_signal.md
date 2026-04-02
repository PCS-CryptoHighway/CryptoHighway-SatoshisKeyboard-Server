# Signal (ETS V3) Feature

## Genel Bakis

Signal sistemi, admin tarafindan olusturulan kripto varlik dagitim sinyallerini kullanicilara iletir ve otomatik pozisyon yonetimi saglar. V3 ile execute gate, signalLocked pozisyonlar, cycle/snapshot gecmisi, streak/XP/level sistemi ve leaderboard eklenmistir.

---

## Mimari

### Dosya Yapisi

```
src/features/signal/
  signal.controller.ts     — HTTP handler'lar
  signal.route.ts          — Express route tanimlari
  signal.schema.ts         — Zod validation semalari
  signal.service.ts        — Ana servis (create, update, execute, react, progress)
  signal.cycle.service.ts  — Cycle lifecycle (snapshot, close, session)
  signal.progress.service.ts — Streak, XP, level hesaplama
  signal.leaderboard.service.ts — Streak & execution leaderboard
```

### Veritabani Modelleri

- **Signal** — Admin'in olusturdugu sinyal. `executeAllowed`, `executeRules` (cohort kurallar), `warningLabel`, `reasoning` alanlari.
- **SignalCycle** — Bir sinyalin yasam dongusu. `signalId`, `totalReturnPercent`, `totalReturnUsd`, `durationDays`.
- **SignalCycleSnapshot** — Cycle icindeki her guncellemenin anlk fotografi. `assets`, `marketTrend`, `executeCountAtSnapshot`.
- **SignalReaction** — Kullanici emoji reaksiyonu. `userId + signalId` unique.
- **UserSignalProgress** — Streak, XP, level, paidTier. `userId` unique.
- **UserSignalSession** — Kullanicinin bir cycle'a katilim kaydi.

---

## Temel Kavramlar

### Execute Gate (Cohort Rules)

Her sinyal `executeRules` JSON dizisi tasir. Kural yapisi:

```typescript
{
  label: string;              // Kural aciklamasi
  cohort: 'BEFORE_CUTOFF' | 'AFTER_CUTOFF' | 'NO_SESSION' | 'ALL';
  cutoffDate?: Date;          // BEFORE/AFTER icin
  action: 'APPLY_DISPLAYED' | 'OVERRIDE_ASSETS' | 'BLOCK';
  overrideAssets?: object[];  // OVERRIDE_ASSETS icin
  blockMessage?: string;      // BLOCK icin
}
```

Execute isteginde `checkExecuteGate()` kullanicinin cohort'unu belirler ve ilk eslesen kurali uygular.

### signalLocked Pozisyonlar

Execute edilen sinyal pozisyonlari `signalLocked: true` olarak acilir.

- **MANUAL** close → 403 hata (engellenir)
- **LIQUIDATION**, **STOP_LOSS**, **TAKE_PROFIT** → bypass (izin verilir)
- **SIGNAL_CLOSE** → Sinyal %100 CASH'e donunce otomatik kapatma

CryptoMarket sayfasindaki `getPositions()` sinyal pozisyonlarini gizler (`source: { not: 'SIGNAL' }`).

### Cycle & Snapshot

1. `createSignal()` → Yeni cycle acilir
2. `updateCurrentSignal()` → `addSnapshot(cycleId, signal)` ile anlk durum kaydedilir
3. %100 CASH → `closeCycle(cycleId)` ile cycle kapatilir, return hesaplanir

### Streak / XP / Level

- **Streak**: Ardisik UTC gunlerde execute veya reaction yapma sayaci
- **XP**: Execute = +10, Reaction = +3
- **Level**: 
  - Level 1: Default
  - Level 2: 316 gun streak VEYA paidTier >= 2 + 14 gun streak
  - Level 3: 640 gun streak VEYA paidTier >= 3 + 14 gun streak

---

## API Endpointleri

| Method | Path | Aciklama | Auth |
|--------|------|----------|------|
| POST | `/signals` | Sinyal olustur | ADMIN |
| GET | `/signals/current` | Aktif sinyal | Public |
| PATCH | `/signals/current` | Sinyal guncelle | ADMIN |
| GET | `/signals/history` | Cycle bazli gecmis | Auth |
| GET | `/signals/cards` | Sinyal kartlari | Auth |
| POST | `/signals/execute` | Sinyali uygula | Auth |
| GET | `/signals/can-execute` | Execute edilebilirlik | Auth |
| GET | `/signals/progress` | Streak/XP/Level | Auth |
| GET | `/signals/positions` | Sinyal pozisyonlari | Auth |
| POST | `/signals/:id/react` | Emoji reaksiyon | Auth |
| GET | `/signals/:id/reactions` | Reaksiyon sayaclari | Auth |
| GET | `/signals/leaderboard/streak` | Streak siralaması | Auth |
| GET | `/signals/leaderboard/executions` | Execute siralaması | Auth |
| POST | `/signals/apply` | *DEPRECATED* → execute | Auth |

---

## Socket.IO Events

| Event | Yön | Aciklama |
|-------|-----|----------|
| `signal:update` | Server → All | Sinyal olusturuldu/guncellendi |
| `signal:executed` | Server → User | Kullanici execute etti (pozisyon sonuclari) |

---

## Notification

- Topic: `NotificationTopic.SIGNAL` (kapatılamaz)
- Template'ler: `signal_created`, `signal_updated`, `signal_executed`
- Bulk gonderim: Aktif session'lu tum kullanicilara

---

## Wallet Entegrasyonu

### Unified Wallet (V3)
- `Wallet.usdBalance` + `Wallet.usdReserved` — ana bakiye alanlari
- Dual-write: Hem Wallet hem WalletPoolBalance atomik guncellenir

### Barbell Strategy
- **SIGNAL_FOLLOW**: Manuel trading tamamen engellenir, sinyaller %100 bakiye kullanir
- **BARBELL**: Manuel trading %10 TCM (Total Capital Management) limiti ile serbest
- TCM = usdBalance + usdReserved + tum acik pozisyon marginleri (SIGNAL dahil)
