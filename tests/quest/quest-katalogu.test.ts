/**
 * GÖREV KATALOĞU NÖBETİ — "sayaç sayıyor ama kimse dinlemiyor" kusuru.
 *
 * ═══ NİYE VAR (ölçüm 2026-09-09) ═════════════════════════════════════════
 * `tickQuest` kodun beş yerinden BEŞ ayrı sayaçla çağrılıyordu; seed ise
 * yalnız ÜÇ sayaca görev tanımlıyordu. `FIGHTARENA_BOUT` ve
 * `REFORGE_TRIAL_USE` her tetiklenişte dinleyen tanım bulamıyor, sessizce
 * düşüyordu. Kusur görünmezdi: hata yok, log yok, sayaç artıyor, karşılığı
 * yok. Ağırlık merdiveninin 1. basamağı — SESSİZ KAYIP.
 *
 * Kodun kendi yorumu durumu zaten YAZIYORDU ("tanımlı quest yoksa … no-op").
 * Bir yorum boşluğu anlatır, kapatmaz. Kapatan şey budur.
 */

import fs from 'fs';
import path from 'path';

import {
  QUEST_METRICS,
  GOREVSIZ_METRIK,
  ODUL_ITEM_KODLARI,
} from '../../src/features/quest/quest.metrics';
import { QUEST_KATALOGU } from '../../src/features/quest/quest.katalogu';

/** `quest.service.ts` günün setini bu boyutta seçer. Havuz bundan büyük
 *  olmazsa `todaysDefinitions` her gün TÜM havuzu döndürür — rotasyon ölür. */
const DAILY_SET_SIZE = 3;

/** Gerekçe bir CÜMLE olmalı; "yok" ya da "sonra" bir gerekçe değildir. */
const MIN_GEREKCE = 40;

const SRC = path.join(__dirname, '..', '..', 'src');

/** Yorumları ATAR — bir yorum kodu taklit edebilir, sayılmamalı. */
function yorumsuz(kod: string): string {
  return kod.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

function tsDosyalari(kok: string): string[] {
  const cikti: string[] = [];
  for (const ad of fs.readdirSync(kok)) {
    const tam = path.join(kok, ad);
    const st = fs.statSync(tam);
    if (st.isDirectory()) cikti.push(...tsDosyalari(tam));
    else if (ad.endsWith('.ts')) cikti.push(tam);
  }
  return cikti;
}

/** Kodun GERÇEKTEN tetiklediği sayaçlar — çağrı biçiminden okunur. */
function tetiklenenMetrikler(): Map<string, string[]> {
  const bulunan = new Map<string, string[]>();
  for (const dosya of tsDosyalari(SRC)) {
    const kod = yorumsuz(fs.readFileSync(dosya, 'utf-8'));
    const re = /tickQuest\s*\(\s*[^,)]+,\s*'([A-Z_]+)'/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(kod)) !== null) {
      const yer = path.relative(SRC, dosya);
      bulunan.set(m[1], [...(bulunan.get(m[1]) ?? []), yer]);
    }
  }
  return bulunan;
}

describe('görev kataloğu — sessiz sayaç nöbeti', () => {
  const katalogMetrikleri = new Set(QUEST_KATALOGU.map(q => q.metric));

  it('G1 · her sayacın ya görevi ya YAZILI gerekçesi vardır', () => {
    const sahipsiz: string[] = [];
    for (const metrik of QUEST_METRICS) {
      const gorevVar = katalogMetrikleri.has(metrik);
      const gerekce = GOREVSIZ_METRIK[metrik];
      if (!gorevVar && !(gerekce && gerekce.trim().length >= MIN_GEREKCE)) {
        sahipsiz.push(metrik);
      }
    }
    expect(sahipsiz).toEqual([]);
  });

  it('G2 · bir sayaç hem görevli hem görevsiz olamaz', () => {
    const celiskili = Object.keys(GOREVSIZ_METRIK).filter(m =>
      katalogMetrikleri.has(m as (typeof QUEST_METRICS)[number]),
    );
    expect(celiskili).toEqual([]);
  });

  it('G3 · katalogdaki her sayaç TANINIR (yazım hatası kapıdan geçmez)', () => {
    const bilinen = new Set<string>(QUEST_METRICS);
    const yabanci = QUEST_KATALOGU.filter(q => !bilinen.has(q.metric)).map(q => q.code);
    expect(yabanci).toEqual([]);
  });

  it('G4 · katalog bütünlüğü — kod tekil, hedef pozitif, ödül tanınır, P1X yok', () => {
    const kodlar = QUEST_KATALOGU.map(q => q.code);
    expect(new Set(kodlar).size).toBe(kodlar.length);

    const izinliItem = new Set<string>(ODUL_ITEM_KODLARI);
    for (const q of QUEST_KATALOGU) {
      expect(q.target).toBeGreaterThanOrEqual(1);
      expect(q.rewardGold).toBeGreaterThanOrEqual(0);
      expect(q.title.trim().length).toBeGreaterThan(0);
      expect(q.line.trim().length).toBeGreaterThan(0);
      for (const oduI of q.rewardItems ?? []) {
        expect(izinliItem.has(oduI.itemCode)).toBe(true);
        expect(oduI.quantity).toBeGreaterThanOrEqual(1);
      }
      // Para etiği: görev P1X dağıtmaz — o para oyunun içinden kazanılır.
      expect(JSON.stringify(q).toUpperCase()).not.toContain('P1X');
    }
  });

  it('G5 · ilan edilen her sayaç kodda GERÇEKTEN tetiklenir', () => {
    const tetiklenen = tetiklenenMetrikler();
    // Nöbetin kendisi vakuma düşmesin: en az bir çağrı bulunmalı.
    expect(tetiklenen.size).toBeGreaterThan(0);
    const olu = QUEST_METRICS.filter(m => !tetiklenen.has(m));
    expect(olu).toEqual([]);
  });

  it('G6 · havuz günün setinden BÜYÜK olmalı — yoksa rotasyon yoktur', () => {
    expect(QUEST_KATALOGU.length).toBeGreaterThan(DAILY_SET_SIZE);
  });
});
