/**
 * Signal eğilim sözü — bildirim gövdesindeki `{{marketTrend}}` yuvası için, YERELE GÖRE.
 *
 * 🔴 NEDEN VAR (2026-10-08, iOS sk-k6-tr bulgusu): üç Signal bildirimi
 * (`signal_created` · `signal_updated` · `signal_executed`) TR gövdede
 * *"Eğilim: UPTREND."* diyordu: şablon EN+TR, değişken yalnız sinyalin ham
 * veri değeri. `periyot-etiketi.ts`in ikizi.
 *
 * ⚠ VERİ DEĞİŞMEZ: `marketTrend` / `currentMarket` sinyalin kayıtlı değeridir
 * (intel paneli, tohum, mission.service); enum'a ve kayda dokunulmaz. Yalnız
 * oyuncuya giden söz yerel haritasıdır; `renderString` cihazın diline göre
 * çözer. Şablon yuvası korunur (prod şablonuna yeni yazım gerekmez).
 *
 * ⚠ BİLİNMEYEN DEĞER BOŞ KALMAZ: intel paneli serbest metin kabul eder;
 * tanınmayan değer her dilde ham yazılır.
 *
 * ⚠ SAF DOSYA — Prisma/Redis/kuyruk YOK.
 *
 * Sözler (TR/EN lock-step, büyük harf etiket dili): UPTREND → YÜKSELİŞ ·
 * DOWNTREND → DÜŞÜŞ · SIDEWAYS → YATAY (ajan `egilim.yatay` "Yatay gidiyor") ·
 * BULLISH → BOĞA · BEARISH → AYI · NEUTRAL → NÖTR · N/A (değer yok) → YOK.
 */
import type { YerelMetin } from '../leaderboard/reward/periyot-etiketi';

const ETIKET: Readonly<Record<string, YerelMetin>> = {
  UPTREND: { 'tr-TR': 'YÜKSELİŞ', 'en-US': 'UPTREND' },
  DOWNTREND: { 'tr-TR': 'DÜŞÜŞ', 'en-US': 'DOWNTREND' },
  SIDEWAYS: { 'tr-TR': 'YATAY', 'en-US': 'SIDEWAYS' },
  BULLISH: { 'tr-TR': 'BOĞA', 'en-US': 'BULLISH' },
  BEARISH: { 'tr-TR': 'AYI', 'en-US': 'BEARISH' },
  NEUTRAL: { 'tr-TR': 'NÖTR', 'en-US': 'NEUTRAL' },
};

export function egilimEtiketi(deger: string | null | undefined): YerelMetin {
  if (deger == null || deger.trim() === '') return { 'tr-TR': 'YOK', 'en-US': 'N/A' };
  const etiket = ETIKET[deger.trim().toUpperCase()];
  if (etiket) return etiket;
  return { 'tr-TR': deger, 'en-US': deger };
}
