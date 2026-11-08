/**
 * SK I18N · TR onay okuması 2 uygulaması (Blok 146, 2026-10-09; KARAR 81 c)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Neden: `i18n.onaysiz.tr` defterinde 12 satır vardı (Blok 127 `boards:kulvar.play`
 * + `boards:sirada` · Blok 118 `events:soru` · Blok 128 `ors` 9). Yazan
 * onaylamaz; Blok 140 (yazmayan taze göz, `DENETIM-TR-ONAY-2-2026-10-09.md`
 * §A, §D) 12'sini okudu: 12 ONAY. Aynı okuma iki aynı-rol bulgusu verdi (§H):
 * SOR-2 `engelMetni` MASTER_TIER TR "<Kademe> Keyboard için" — EN cins isim
 * ("A <tier> keyboard"), eşya rolü → klavye (KARAR 57 d; RC-I9 istisnası
 * yalnız eşya ADI olarak basılan satır içindir, bu satır için kalkar) · SOR-3
 * aynı EN "can't be reforged" iki TR ("edilmez" / "edilemez") → tek söz
 * **edilemez**. Bu dilim okumayı UYGULAR, onay vermez: ONAY'lar listeden
 * çıkar, değişen satır (`ors:secici.trial`) listeye girer (sonraki okuma çıkarır).
 * Blok 166 (TR onay okuması 3, `DENETIM-TR-ONAY-3-2026-10-09.md` §C3 R1)
 * secici.trial'ı okudu → ONAY, defterden çıktı; okunan cümle P2'de bağlanır.
 *
 *   P1 defterde 140'ın ONAY'ı 0; 146'nın yazdığı secici.trial da (166 okudu)
 *      defterde değil (sonraki dilimlerin yazdığı yeni satır deftere girebilir
 *      — onu bu nöbet kırmaz)
 *   P2 onay okunan cümleyi bağlar: 12 satırın TR'si 140'ın okuduğu cümleyle
 *      bayt bayt aynı (TR değişirse satır deftere geri girmelidir)
 *   P3 SOR-2: MASTER_TIER TR her kademede "<Kademe> klavye için önce <Kademe>
 *      Master gerekir."; EN aynen ("A <Kademe> keyboard needs a <Kademe> Master first.")
 *   P4 SOR-3: EN'i "can't be reforged" olan her i18n satırının TR'si "reforge
 *      edilemez" taşır; TR i18n + ⓘ + `engelMetni`de "reforge edilmez" 0
 *
 * EN tipografik kesme farkı (Not-3) `tr-klavye-esya.test.ts` K6'da kilitli.
 */
import fs from 'fs';
import path from 'path';
import { engelMetni, type EngelKodu } from '../../src/features/sk-forge/engel.rules';
import { TIERS, type Tier } from '../../src/features/sk-klavye/keyboard.rules';

const KOK = path.resolve(__dirname, '../..');
const SK = path.join(KOK, 'src/content/sk');
const EV = path.join(SK, 'i18n');
const MANIFEST = path.join(SK, 'index.json');

const oku = (dil: 'en' | 'tr', g: string): Record<string, string> =>
  JSON.parse(fs.readFileSync(path.join(EV, dil, `${g}.json`), 'utf8'));
const tr = (b: string) => {
  const i = b.indexOf(':');
  return oku('tr', b.slice(0, i))[b.slice(i + 1)];
};
const onaysiz = (): string[] => JSON.parse(fs.readFileSync(MANIFEST, 'utf8')).i18n.onaysiz?.tr ?? [];
const gruplar = () => fs.readdirSync(path.join(EV, 'tr')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));

/** Blok 140 ONAY (12): anahtar → okunan TR cümle (denetim §A 9 + §D 3). */
export const ONAY_140: ReadonlyArray<readonly [string, string]> = [
  ['ors:defter.klavye', 'Klavye'],
  ['ors:durum.kapali', "Klavye reforge'u bu hesapta açık değil."],
  ['ors:durum.oturum', 'Klavyelerini görmek için giriş yap.'],
  ['ors:engel.kayip', "Bu Satoshi's Keyboard sonraki koruyucuya kaybedildi. Kaybedilen klavye reforge edilemez."],
  ['ors:engel.trial', 'Deneme klavyeleri reforge edilemez.'],
  ['ors:merdiven.sizinki', 'SENİN KLAVYEN'],
  ['ors:secici.baslik', 'KLAVYE VE MASTER'],
  ['ors:secici.klavyeler', 'KLAVYELER'],
  ['ors:secici.klavyeyok', 'Henüz klavye yok.'],
  ['boards:kulvar.play', 'Kripto piyasası'],
  ['boards:sirada', '{{p1}} SIRALANDI'],
  ['events:soru', "{{p1}}, {{p3}} UTC'de {{p2}} üstünde mi?"],
];
/** 146'nın yazdığı satır (SOR-3). Yazan onaylamadı; Blok 166 (TR onay okuması 3
 *  §C3 R1, yazmayan göz) okudu → ONAY: defterden çıktı, okunan cümle bağlıdır. */
export const DEGISEN_146 = { 'ors:secici.trial': 'Deneme · reforge edilemez' } as const;
/** Blok 166 okuması (§C3): okunan satır → okunan TR cümle. */
export const ONAY_166: ReadonlyArray<readonly [string, string]> = Object.entries(DEGISEN_146);

const yapraklar = (o: unknown, out: string[] = []): string[] => {
  if (typeof o === 'string') out.push(o);
  else if (o && typeof o === 'object') for (const v of Object.values(o)) yapraklar(v, out);
  return out;
};
const KODLAR: EngelKodu[] = [
  'LEGEND_LOST', 'TRIAL', 'MAX', 'MASTER_MISSING', 'MASTER_LEVEL', 'MASTER_TIER', 'MATERIAL_REQUIRED',
  'MATERIAL_NOT_IDENTICAL', 'MATERIAL_IN_USE', 'NO_COPY_SCROLL', 'NO_BOOST_SCROLL', 'NO_GOLD', 'NO_FUNDS', 'NO_KEYS',
];

/** Blok 426 (KARAR 123 S2) onaylı bir satırı yeniden yazdı: cins isim «reforge» ek almaz. Yeni bayt onay 94'ün
 *  defterindeydi; onay 94-S ONAYladı → `tools/nobet/ek391_onayli.txt` (Blok 391 emsali); 140'ın okuması tarihçe olarak kalır. */
const SONRA_426: Record<string, string> = { 'ors:durum.kapali': 'Klavye reforge işlemi bu hesapta açık değil.' };
/** X68-S (KARAR 121 c + 136 harf): «Reforge» ad olarak büyük harf. Yazan onaylamadı; Onay 254 (başka göz) ONAYladı →
 *  `tools/nobet/ek391_capa.json` yeni halka «onay254»; 140 ve 426 okumaları tarihçe olarak kalır. */
const SONRA_X68: Record<string, string> = { 'ors:durum.kapali': 'Klavye Reforge işlemi bu hesapta açık değil.' };

describe('SK i18n · TR onay okuması 2 uygulaması (Blok 146, KARAR 81 c)', () => {
  it('P1 · defterde 140 ONAY\'ı 0; Blok 166 (TR onay okuması 3 §C3) secici.trial\'ı okudu → defterden çıktı', () => {
    expect(ONAY_140.length).toBe(12);
    const d = onaysiz();
    expect(ONAY_140.map(([b]) => b).filter((b) => d.includes(b))).toEqual([]);
    expect(ONAY_166.map(([b]) => b).filter((b) => d.includes(b))).toEqual([]);
  });

  it('P2 · onay okunan cümleyi bağlar: 12 + 1 (166) onaylı satır deftere değil, okunan TR\'ye eşit', () => {
    const d = onaysiz();
    const ayrisan = [...ONAY_140, ...ONAY_166].filter(([b, okunan]) => d.includes(b) || tr(b) !== (SONRA_X68[b] ?? SONRA_426[b] ?? okunan)).map(
      ([b, okunan]) => `${b}: «${tr(b)}» (okunan «${SONRA_X68[b] ?? SONRA_426[b] ?? okunan}»)${d.includes(b) ? ' · defterde' : ''}`,
    );
    expect(ayrisan).toEqual([]);
  });

  it('P3 · SOR-2: MASTER_TIER TR her kademede "<Kademe> klavye için…"; EN aynen', () => {
    const sapan = TIERS.flatMap((t) => {
      const m = engelMetni({ kod: 'MASTER_TIER', kademe: t.id as Tier });
      const bekle = { en: `A ${t.name} keyboard needs a ${t.name} Master first.`, tr: `${t.name} klavye için önce ${t.name} Master gerekir.` };
      return m.en === bekle.en && m.tr === bekle.tr ? [] : [`${t.id}: EN «${m.en}» TR «${m.tr}»`];
    });
    expect(TIERS.length).toBeGreaterThan(0);
    expect(sapan).toEqual([]);
  });

  it('P4 · SOR-3: "can\'t be reforged" → TR "reforge edilemez"; "reforge edilmez" her yerde 0', () => {
    const eslesen = gruplar().flatMap((g) => {
      const en = oku('en', g);
      const t = oku('tr', g);
      return Object.keys(en).filter((k) => /can[’']t be reforged/i.test(en[k])).map((k) => [`${g}:${k}`, t[k]] as const);
    });
    expect(eslesen.length).toBeGreaterThanOrEqual(4); // engel.kayip · engel.trial · secici.kayipnosuz · secici.trial
    expect(eslesen.filter(([, v]) => !/reforge edilemez/.test(v ?? '')).map(([b, v]) => `${b} «${v}»`)).toEqual([]);
    expect(tr('ors:secici.trial')).toBe(DEGISEN_146['ors:secici.trial']);

    const i18nTr = gruplar().flatMap((g) => Object.entries(oku('tr', g)).map(([k, v]) => [`${g}:${k}`, v] as const));
    const info = fs
      .readdirSync(path.join(SK, 'info-tr'))
      .filter((f) => f.endsWith('.json'))
      .flatMap((f) => yapraklar(JSON.parse(fs.readFileSync(path.join(SK, 'info-tr', f), 'utf8'))).map((v) => [f, v] as const));
    const engel = KODLAR.flatMap((kod) =>
      (kod === 'MASTER_TIER' ? TIERS.map((t) => engelMetni({ kod, kademe: t.id as Tier })) : [engelMetni({ kod, seviye: 3, gold: 1500, usd: 10, keys: 100, haveKeys: 0, keysEarnable: true })]).map(
        (m) => [`engelMetni ${kod}`, m.tr] as const,
      ),
    );
    const eski = [...i18nTr, ...info, ...engel].filter(([, v]) => /reforge edilmez/i.test(v)).map(([y, v]) => `${y} «${v}»`);
    expect(eski).toEqual([]);
  });
});
