/**
 * GÖREV SAYAÇLARI — tek gerçek kaynak.
 *
 * ═══ NİYE AYRI DOSYA ═══════════════════════════════════════════════════════
 * Metrik listesi `quest.service.ts` içinde yalnız bir TİP birleşimiydi.
 * Tip derlemede silinir: hiçbir nöbet ona bakamaz, hiçbir test onu sayamaz.
 * Sonuç ölçüldü (2026-09-09): kod BEŞ sayaç tetikliyordu, seed ise ÜÇ sayaca
 * görev tanımlıyordu. `FIGHTARENA_BOUT` ve `REFORGE_TRIAL_USE` her tetiklendi-
 * ğinde dinleyen tanım bulamıyor ve sessizce düşüyordu — oyuncu işi YAPIYOR,
 * sunucu SAYIYOR, karşılığında hiçbir şey olmuyor.
 *
 * Kodun kendi yorumu bunu zaten yazıyordu ("tanımlı quest yoksa … no-op") ama
 * bir yorum kapı değildir: boşluğu ANLATIR, KAPATMAZ.
 *
 * Bu dosya listeyi ÇALIŞMA ZAMANINA taşır; tip artık listeden TÜRETİLİR, yani
 * ikisi ayrışamaz.
 */

/** Kodun `tickQuest` ile tetiklediği sayaçların TAMAMI. */
export const QUEST_METRICS = [
  'OMEGATSU_COMPLETE',
  'LFA_DROP',
  'TRADE_COMPLETE',
  'FIGHTARENA_BOUT',
  'REFORGE_TRIAL_USE',
] as const;

export type QuestMetric = (typeof QUEST_METRICS)[number];

/**
 * GÖREVSİZ BIRAKILAN SAYAÇLAR — gerekçe ZORUNLU.
 *
 * Bir sayaç burada yazılıysa "unuttuk" değil "bilerek" demektir. Gerekçesiz
 * kayıt kapıdan geçmez; defterin `YAPILMAYACAK` kuralının aynısı.
 */
export const GOREVSIZ_METRIK: Partial<Record<QuestMetric, string>> = {
  FIGHTARENA_BOUT:
    "Fight Arena prod'da KARANLIK (FIGHTARENA_ENABLED kapalı) ve flag açılışı " +
    'Reader kararıdır. Bugün görev yazılsaydı, görev havuzu açıldığı gün ' +
    'oyuncuya TAMAMLANAMAZ bir günlük görev düşerdi: üç görevin biri ölü. ' +
    'Arena açıldığında bu satır silinir ve yerine tanım yazılır.',

  REFORGE_TRIAL_USE:
    'Sayaç ancak oyuncunun AKTİF bir Reforge trial hakkı varken tetiklenir ' +
    '(deployment.service: trial.tierLevel > keyboardLevel). Günün seti ise ' +
    'HERKESE aynı düşer — trial\'ı olmayan oyuncu için görev doğduğu an ölür. ' +
    'Kişiye özel uygunluk quest motorunda YOK; o motor işi ayrı bir kalemdir. ' +
    'Ayrıca hakkı bir günlük görev için harcatmak, verilen tadı ödüle çevirir.',
};

/** Ödül olarak verilebilecek item kodları — uydurma kod kapıdan geçmez. */
export const ODUL_ITEM_KODLARI = [
  'REFINEMENT_BOOST_SCROLL',
  'REFINEMENT_COPY_SCROLL',
] as const;
