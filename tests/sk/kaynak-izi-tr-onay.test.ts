/**
 * X54 · KAYNAK İZİ TR ONAY MÜHRÜ (Onay 244, `DENETIM-TR-ONAY-244.md`)
 *
 * Neden: kaynak izi balonları (`kayit.json` → `GET /sk/kaynak-izi` → iOS / web balonu) bugüne dek hiçbir TR
 * onayından geçmeden indi (Onay 244 bulgusu). Oyuncuya görünen her TR satırı başka bir gözden geçer: defter
 * `tools/nobet/kaynak-izi-tr-onay.json` her alanın onaylı baytını (sha256(NFC)[:12]) ve onay numarasını taşır.
 *
 *  M1 oyuncuya giden her TR alanı (`oyuncuKaydi` ile aynı liste) defterde: mühürlü · bekleyen · onaysız (yeni alan → 🔴)
 *  M2 bayt defterdekine eşit (onaydan sonra değişen bayt → 🔴; yeniden onay + `tr-onay-muhur.py muhurle`)
 *  M3 defterde olup kayıtta olmayan alan yok (bayat defter)
 *  M4 balon alanı «onaysız» olamaz: yeni balon onaysız inemez (yalnız `bekleyen`de, gerekçesiyle)
 *  M5 her mühürün onayı `onaylar`da, belgesiyle · bir alan tek bölümde
 *  V  vakum: mühürlü ≥ 400 (Onay 244: 407 alan)
 * Saf (DB yok).
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const KAYIT = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/kaynak-izi/kayit.json'), 'utf8')) as {
  kayitlar: Array<{
    kod: string;
    balon: Record<string, { tr: string } | null>;
    kaynak?: { canli_olcum?: { sonuc_dil?: { tr: string } } | null };
    gercek_karsilik?: { metin: { tr: string } } | null;
  }>;
};
type Defter = {
  onaylar: Record<string, { belge: string; tarih: string }>;
  muhur: Record<string, { sha: string; onay: number }>;
  bekleyen?: Record<string, { sha: string; neden: string }>;
  onaysiz: Record<string, string>;
};
const DEFTER = JSON.parse(fs.readFileSync(path.join(KOK, 'tools/nobet/kaynak-izi-tr-onay.json'), 'utf8')) as Defter;
const BEKLEYEN = DEFTER.bekleyen ?? {};

const sha = (s: string) => createHash('sha256').update(s.normalize('NFC'), 'utf8').digest('hex').slice(0, 12);

/** `kaynak-izi.service.ts › oyuncuKaydi` oyuncuya bu alanları taşır (balon dört alan · ölçüm satırı · gerçek karşılık). */
function alanlar(): Map<string, string> {
  const o = new Map<string, string>();
  for (const k of KAYIT.kayitlar) {
    for (const b of ['kisa', 'kaynak', 'oyunda', 'gercekte']) {
      const d = k.balon[b];
      if (d) o.set(`${k.kod}.balon.${b}`, d.tr);
    }
    const s = k.kaynak?.canli_olcum?.sonuc_dil;
    if (s) o.set(`${k.kod}.sonuc_dil`, s.tr);
    if (k.gercek_karsilik) o.set(`${k.kod}.gercek_karsilik`, k.gercek_karsilik.metin.tr);
  }
  return o;
}
const A = alanlar();

describe('X54 · kaynak izi TR onay mührü (Onay 244)', () => {
  it('M1 · oyuncuya giden her TR alanı defterde (yeni alan onaysız inemez)', () => {
    const eksik = [...A.keys()].filter((k) => !(k in DEFTER.muhur) && !(k in BEKLEYEN) && !(k in DEFTER.onaysiz));
    expect(eksik).toEqual([]);
  });

  it('M2 · bayt defterdekine eşit (onaydan sonra değişen satır yeniden onaya gider)', () => {
    const fark: string[] = [];
    for (const [k, v] of A) {
      const beklenen = DEFTER.muhur[k]?.sha ?? BEKLEYEN[k]?.sha ?? DEFTER.onaysiz[k];
      if (beklenen !== undefined && beklenen !== sha(v)) fark.push(`${k} «${v}»`);
    }
    expect(fark).toEqual([]);
  });

  it('M3 · defterde olup kayıtta olmayan alan yok', () => {
    const bayat = [...Object.keys(DEFTER.muhur), ...Object.keys(BEKLEYEN), ...Object.keys(DEFTER.onaysiz)].filter((k) => !A.has(k));
    expect(bayat).toEqual([]);
  });

  it('M4 · balon alanı onaysız bölümde duramaz; bekleyen gerekçeli', () => {
    expect(Object.keys(DEFTER.onaysiz).filter((k) => k.includes('.balon.'))).toEqual([]);
    for (const [k, b] of Object.entries(BEKLEYEN)) expect([k, b.neden.length > 20]).toEqual([k, true]);
  });

  it('M5 · her mühürün onayı belgesiyle `onaylar`da; bir alan tek bölümde', () => {
    for (const [k, m] of Object.entries(DEFTER.muhur)) expect([k, String(m.onay) in DEFTER.onaylar]).toEqual([k, true]);
    for (const o of Object.values(DEFTER.onaylar)) expect(o.belge).toMatch(/^DENETIM-TR-ONAY-\d+\.md$/);
    const ikili = Object.keys(DEFTER.muhur).filter((k) => k in BEKLEYEN || k in DEFTER.onaysiz)
      .concat(Object.keys(BEKLEYEN).filter((k) => k in DEFTER.onaysiz));
    expect(ikili).toEqual([]);
  });

  it('V · vakum: Onay 244 mühürü ≥ 400 alan; bütün kayıtların kısa balonu mühürlü ya da bekleyen', () => {
    expect(Object.values(DEFTER.muhur).filter((m) => m.onay === 244).length).toBeGreaterThanOrEqual(400);
    for (const k of KAYIT.kayitlar) expect([k.kod, `${k.kod}.balon.kisa` in DEFTER.muhur || `${k.kod}.balon.kisa` in BEKLEYEN]).toEqual([k.kod, true]);
  });
});
