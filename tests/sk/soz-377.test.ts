/**
 * SÖZ 377 NÖBETİ — hukuki metin + App Store abonelik TR metni (DERSLER KARAR 118 a, b + ek m · KARAR 96 · 104 a · 105 e)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Reader 10-22 15:2x hukuki ve App Store metnini orkestraya verdi; orkestra kararı KARAR 118 (a) + ek (m):
 * EN "equipment/gear" rolü her yüzeyde «teçhizat». Onay 76 §D-3 (hukuki iki metin) ve §D-6 (ASC TR metni)
 * bu iki yeri adıyla bırakmıştı. Aynı turda iOS feragatinin «eşit seviye kurban»ı KARAR 96 + 104 (a) sözüne
 * («aynı seviye feda») çekiliyor; Server feragati onun kaynağıdır, aynı söz burada da değişir.
 *
 *  H1 ÇAPA — feragat TR abonelik maddesi «Gold, teçhizat ve eşyalar» bayt bayt; EN eşi değişmedi.
 *  H2 ÇAPA — feragat TR Quantum Reforge maddesi «aynı seviye feda + 5 Boost Scroll» bayt bayt; EN eşi değişmedi.
 *  H3 ÇAPA — kullanım koşulları TR §5 ilk cümlesi «oyun-içi Gold, teçhizat ve eşya gibi» bayt bayt; EN eşi değişmedi.
 *  H4 TARAMA — hukuki metinlerin (feragat · kullanım koşulları · gizlilik) TR değerlerinde «ekipman» 0 · «kurban» 0 · «eşit seviye» 0.
 *  A1 ÇAPA — ASC TR metni premium «Aylık Gold ve tüm taban teçhizat seti.» · pro «Aylık Gold, Paragon teçhizat ve iki Master.»
 *     · ultimate «Final: aylık Gold, her eşya, her Master.» (105 e: Master tek biçim, büyük).
 *  A2 TARAMA — dört TR açıklamada «ekipman» 0 · «temel» 0 (118 b) · küçük «master» 0 (105 e); her biri ≤ 55 karakter.
 *  D1 DEFTER — `tools/nobet/soz377-onaysiz-tr.txt` boş: onay 78 (`DENETIM-TR-ONAY-78-HUKUKI-2026-10-22.md`) 8/8 ONAY;
 *     ters kural — onaylı 7 Server satırı deftere dönerse 🔴. Basic (§D-1 orkestra KARARI, KARAR 57 f · 105 d · 113)
 *     okuyanın baytıyla yazıldı → defter 0. A2 «parşömen» · «döküm» 0 (eşya adı Boost/Copy Scroll EN kalır).
 *
 * Karşılaştırma `toLocaleLowerCase('tr')`; sözcük başı `\p{L}` ile (JS `\b` Türkçe harfi tanımaz).
 * Saf test: veritabanı, Redis ve ağ yok. ASC betiği yalnız modül olarak okunur, hiçbir şey yazmaz.
 */
import { DEFAULT_DISCLAIMERS, DEFAULT_DISCLAIMERS_TR } from '../../src/features/app/disclaimer.config';
import { PRIVACY_TR, TERMS_EN, TERMS_TR } from '../../src/features/app/legal.route';
import { TR_METIN, SINIR } from '../../scripts/asc-abonelik-tr-metni';
import { readFileSync } from 'fs';
import { join } from 'path';

const trKucuk = (s: string) => s.toLocaleLowerCase('tr');
const sozVar = (metin: string, soz: string) => new RegExp(`(?<![\\p{L}_])${soz}`, 'u').test(trKucuk(metin));

const FERAGAT_TR = DEFAULT_DISCLAIMERS_TR.firstLaunch.body;
const FERAGAT_EN = DEFAULT_DISCLAIMERS.firstLaunch.body;
const KOSUL_TR_5 = TERMS_TR.find((s) => s.number === '5.')?.content ?? '';
const KOSUL_EN_5 = TERMS_EN.find((s) => s.number === '5.')?.content ?? '';
/** Onay 78 (8/8 ONAY, §L) — defter boş. Ters kural: onaylı satır deftere DÖNMEZ (dönerse 🔴). */
const DEFTER_BEKLENEN: string[] = [];
const ONAYLI = [
  'disclaimer.config.ts DEFAULT_DISCLAIMERS_TR.firstLaunch feragat.abonelik',
  'disclaimer.config.ts DEFAULT_DISCLAIMERS_TR.firstLaunch feragat.reforge',
  'legal.route.ts TERMS_TR 5. kosullar.5',
  'asc-abonelik-tr-metni.ts TR_METIN com.cryptohighway.sub.basic',
  'asc-abonelik-tr-metni.ts TR_METIN com.cryptohighway.sub.premium',
  'asc-abonelik-tr-metni.ts TR_METIN com.cryptohighway.sub.pro',
  'asc-abonelik-tr-metni.ts TR_METIN com.cryptohighway.sub.ultimate',
];

describe('SÖZ 377 — hukuki metin + ASC TR metni', () => {
  it('H1 çapa: feragat TR abonelik maddesi «teçhizat» bayt bayt, EN değişmedi', () => {
    expect(FERAGAT_TR).toContain(
      '• Abonelikler oyun içi içeriğin kilidini açar — Gold, teçhizat ve eşyalar; bir kısmı süregelen oyun içi etkiler taşır.',
    );
    expect(FERAGAT_EN).toContain(
      '• Subscriptions unlock in-game content — Gold, equipment and items — some of which carry ongoing in-game effects.',
    );
  });

  it('H2 çapa: feragat TR Quantum Reforge maddesi «aynı seviye feda» bayt bayt, EN değişmedi', () => {
    expect(FERAGAT_TR).toContain(
      '• Quantum Reforge yükseltme sistemi her denemeden önce kesin başarı olasılığını gösterir. Maksimum kaynak (aynı seviye feda + 5 Boost Scroll) deterministik %100 garantili yükseltme verir — her zaman rastlantısal olmayan bir yol vardır.',
    );
    expect(FERAGAT_EN).toContain('(equal-level sacrifice + 5 Boost Scrolls)');
  });

  it('H3 çapa: kullanım koşulları TR §5 «teçhizat» bayt bayt, EN değişmedi', () => {
    expect(KOSUL_TR_5.startsWith(
      'Uygulama; oyun-içi Gold, teçhizat ve eşya gibi sanal içerik ile birlikte abonelik geçerli olduğu sürece aktif kalan sürekli pasif oyun-içi bonuslar sağlayan otomatik yenilenen abonelikler (Basic, Premium, Pro, Ultimate) sunar.',
    )).toBe(true);
    expect(KOSUL_EN_5).toContain('such as Gold, equipment, and items');
  });

  it('H4 tarama: hukuki metinlerin (feragat · koşullar · gizlilik) TR değerlerinde «ekipman» · «kurban» · «eşit seviye» 0', () => {
    const tr = [
      ...Object.values(DEFAULT_DISCLAIMERS_TR).flatMap((b) => (typeof b === 'object' && b ? Object.values(b) : [b])),
      ...[...TERMS_TR, ...PRIVACY_TR].flatMap((s) => [s.title, s.content]),
    ].filter((x): x is string => typeof x === 'string');
    expect(tr.length).toBeGreaterThan(10);
    const ihlal = tr.flatMap((m) =>
      ['ekipman', 'kurban', 'eşit seviye'].filter((s) => sozVar(m, s)).map((s) => `${s} ← ${m.slice(0, 60)}`),
    );
    expect(ihlal).toEqual([]);
  });

  it('A1 çapa: ASC TR basic + premium + pro + ultimate açıklaması bayt bayt', () => {
    expect(TR_METIN['com.cryptohighway.sub.basic'].aciklama).toBe('Aylık Gold, Boost ve Copy Scroll, başlangıç eşyası.');
    expect(TR_METIN['com.cryptohighway.sub.premium'].aciklama).toBe('Aylık Gold ve tüm taban teçhizat seti.');
    expect(TR_METIN['com.cryptohighway.sub.pro'].aciklama).toBe('Aylık Gold, Paragon teçhizat ve iki Master.');
    expect(TR_METIN['com.cryptohighway.sub.ultimate'].aciklama).toBe('Final: aylık Gold, her eşya, her Master.');
  });

  it('A2 tarama: dört TR açıklamada «ekipman» · «temel» · «parşömen» · «döküm» · küçük «master» 0; her biri ≤ 55', () => {
    const ihlal = Object.entries(TR_METIN).flatMap(([pid, m]) => [
      ...(['ekipman', 'temel', 'parşömen', 'döküm'].filter((s) => sozVar(m.aciklama, s)).map((s) => `${pid}: ${s}`)),
      ...(/(?<![\p{L}_])master/u.test(m.aciklama) ? [`${pid}: küçük master`] : []),
      ...([...m.aciklama].length > 55 ? [`${pid}: ${[...m.aciklama].length} > 55`] : []),
    ]);
    expect(SINIR.aciklama).toBe(55);
    expect(ihlal).toEqual([]);
  });

  it('D1 defter: onay 78 sonrası boş; onaylı satır deftere dönmez (ters kural)', () => {
    const defter = readFileSync(join(__dirname, '../../tools/nobet/soz377-onaysiz-tr.txt'), 'utf8')
      .split('\n').map((s) => s.split('#')[0].trim()).filter(Boolean);
    expect(defter.filter((s) => ONAYLI.includes(s))).toEqual([]);
    expect([...defter].sort()).toEqual([...DEFTER_BEKLENEN].sort());
  });
});
