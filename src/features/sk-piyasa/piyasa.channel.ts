/**
 * SK PİYASA YAYIN KANALI — tek ad, tek gerçek (M3-C, 2026-09-28).
 *
 * `leaderboard.channel.ts` emsali: yayıncı (`piyasa.service.ts` /
 * `manip.service.ts`) ile abone (`sockets/wssOnline.ts` › `'sk'` konusu, S4-A
 * açar) farklı katmanlarda yaşıyor; kanal adı iki yere ayrı yazılmaz.
 * Mesaj gizli veri taşımaz; istemci REST'ten yeniden okur
 * (`M3-MIMARI-NOTU.md` §4.3).
 *
 * ⚠ Bu dosyanın hiçbir yan etkisi yoktur (sıfır import).
 */
export const SK_PIYASA_KANALI = 'sk:piyasa';

export type SkPiyasaMesaji =
  | { tur: 'sk:token'; launchId: string; seq: number }
  | { tur: 'sk:manip'; instrument: string };
