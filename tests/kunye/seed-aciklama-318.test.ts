/**
 * SEED EŞYA AÇIKLAMASI ↔ MOTOR (Blok 318 · onay 37 §I b · onay 38 D-2 · DERSLER KARAR 109)
 * ════════════════════════════════════════════════════════════════════════════════
 *
 * KARAR 109: oyuncuya gösterilen her eşya sayısı motorun uyguladığı sayıdır; künye
 * sözüyle aynı rol aynı söz. Seed açıklaması `game/lfa` DTO'su ve künye ucu
 * (`katalog.description`) ile RN Classic kartına gider (onay 35 D-4 kalıbı).
 * Motor HASAR uygulamaz: `LFA_CONFIG.ACTIONS[*].damage` hiçbir yerde okunmaz; eşyalar
 * KOMBO ekler ya da çarpar. Bu yüzden açıklamada "damage" / «hasar» 0.
 *
 *  S1 SÖZ 0 — bütün eşya açıklaması kaynaklarında (seed + göç + Reader betikleri) EN
 *     "damage" ve "Limit" yok; TR çeviri tohumunda «hasar» yok (JS `u` bayrağı; `git grep`
 *     bu Mac'te TR'yi katlamaz — ORTAK "TR sayım tuzağı").
 *  S2 TEK CÜMLE — APS · OMEGATSU · ATACK · PRISM her kaynakta bayt bayt aynı cümle
 *     (grant-multiplier'ın "The Controller. " öneki ayrı tutulur).
 *  S3 SAYI = MOTOR — cümledeki her sayı ve kural motor sabitinden okunur.
 *  S4 MOTOR HASAR UYGULAMAZ — `damage` alanını okuyan kod 0 (S1'in gerekçesi ölçülür).
 *  S5 KÜNYE SÖZÜ — seed cümlesi künye şablonunun sözünü taşır; düz kesme (KARAR 91).
 *  S6 TR SATIRI (orkestra eki 3) — APS · OMEGATSU · FIRE için TR çeviri tohumu satırı var
 *     (yoksa TR oyuncu EN görür); her sayı motordan, söz künye TR şablonundan
 *     (KARAR 107 «fire yığını» · KARAR 109 max(1, L) · APS «… +%100 ekler … tavan»);
 *     TR biçimi: ondalık virgül, süre birimi «sn» (KARAR 57), düz kesme.
 *
 * Saf test: veritabanı ve Redis yok. Seed modülleri import edilmez (yan etkili) — kaynak okunur.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { DAL_KAYDI } from '../../src/features/items/kunye/kunye.katalog';
import { calculateItemStats } from '../../src/features/items/item.blueprint';

const KOK = join(__dirname, '../..');
const oku = (yol: string) => readFileSync(join(KOK, yol), 'utf-8');

const DIZE = `'(?:[^'\\\\\\n]|\\\\.)*'|"(?:[^"\\\\\\n]|\\\\.)*"`;
const cozDize = (lit: string) => lit.slice(1, -1).replace(/\\(['"\\])/g, '$1');

/** `itemCode: 'X', … description|desc: '…'` — bir kaynaktaki bir eşyanın açıklaması. */
function kayitAciklamasi(yol: string, kod: string): string {
  const re = new RegExp(`itemCode: '${kod}',[\\s\\S]{0,220}?desc(?:ription)?:\\s*(${DIZE})`);
  const m = oku(yol).match(re);
  if (!m) throw new Error(`${yol}: ${kod} açıklaması bulunamadı`);
  return cozDize(m[1]);
}

/** `X: '…'` sözlük satırı (polish betiği · TR çeviri tohumu). */
function sozlukDegeri(yol: string, kod: string): string {
  const m = oku(yol).match(new RegExp(`\\b${kod}:\\s*(${DIZE})`));
  if (!m) throw new Error(`${yol}: ${kod} değeri bulunamadı`);
  return cozDize(m[1]);
}

const JSON_SEED = 'src/seed/item.seed.json';
function jsonAciklamasi(kod: string): string {
  const satir = (JSON.parse(oku(JSON_SEED)) as Array<{ itemCode?: string; description?: string }>).find(
    s => s.itemCode === kod,
  );
  if (!satir?.description) throw new Error(`${JSON_SEED}: ${kod} açıklaması yok`);
  return satir.description;
}

const START = 'src/seed/start.ts';
const MIGRATE = 'src/scripts/migrate-items.ts';
const MASTER = 'src/seed/master-items.seed.ts';
const GRANT = 'src/seed/grant-multiplier.seed.ts';
const POLISH = 'scripts/polish-item-content.ts';
const TR_TOHUM = 'src/seed/content-translation.seed.ts';
const ONEK = 'The Controller. ';

/** Her eşya için açıklama kaynakları (yer → cümle). */
function kaynaklar(): Record<string, Array<[string, string]>> {
  const grant = kayitAciklamasi(GRANT, 'ATACK_MASTER');
  return {
    APS_MASTER: [START, MIGRATE, MASTER].map(y => [y, kayitAciklamasi(y, 'APS_MASTER')]),
    OMEGATSU_MASTER: [START, MIGRATE, MASTER].map(y => [y, kayitAciklamasi(y, 'OMEGATSU_MASTER')]),
    ATACK_MASTER: [
      [MIGRATE, kayitAciklamasi(MIGRATE, 'ATACK_MASTER')],
      [MASTER, kayitAciklamasi(MASTER, 'ATACK_MASTER')],
      [JSON_SEED, jsonAciklamasi('ATACK_MASTER')],
      [GRANT, grant.startsWith(ONEK) ? grant.slice(ONEK.length) : grant],
    ],
    PRISM_REFRACTOR: [
      [MIGRATE, kayitAciklamasi(MIGRATE, 'PRISM_REFRACTOR')],
      [JSON_SEED, jsonAciklamasi('PRISM_REFRACTOR')],
      [POLISH, sozlukDegeri(POLISH, 'PRISM_REFRACTOR')],
    ],
  };
}

/** S1 kapsamı: bütün eşya açıklaması kaynaklarının her açıklaması. */
function butunAciklamalar(): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const y of [START, MIGRATE, MASTER, GRANT]) {
    for (const m of oku(y).matchAll(new RegExp(`itemCode: '([A-Z0-9_]+)',[\\s\\S]{0,220}?desc(?:ription)?:\\s*(${DIZE})`, 'g'))) {
      out.push([`${y}:${m[1]}`, cozDize(m[2])]);
    }
  }
  for (const s of JSON.parse(oku(JSON_SEED)) as Array<{ itemCode?: string; description?: string }>) {
    if (s.itemCode && s.description) out.push([`${JSON_SEED}:${s.itemCode}`, s.description]);
  }
  const blok = oku(POLISH).match(/const DESCRIPTIONS[\s\S]*?\n};/)?.[0] ?? '';
  for (const m of blok.matchAll(new RegExp(`\\b([A-Z][A-Z0-9_]+):\\s*(${DIZE})`, 'g'))) out.push([`${POLISH}:${m[1]}`, cozDize(m[2])]);
  return out;
}

function trTohumu(): Array<[string, string]> {
  const blok = oku(TR_TOHUM).match(/const ITEM_TR[\s\S]*?\n};/)?.[0] ?? '';
  return [...blok.matchAll(new RegExp(`\\b([A-Z][A-Z0-9_]+):\\s*(${DIZE})`, 'g'))].map(m => [`${TR_TOHUM}:${m[1]}`, cozDize(m[2])]);
}

const REDIS = oku('src/features/lfa/lfa.redis.ts');
const SERVIS = oku('src/features/lfa/lfa.service.ts');

function sayi(kaynak: string, desen: RegExp, ad: string): number {
  const m = kaynak.match(desen);
  if (!m) throw new Error(`motor satırı bulunamadı: ${ad} — kod değiştiyse cümle yeniden ölçülür`);
  return Number(m[1]);
}

const tek = (kod: string) => kaynaklar()[kod][0][1];

describe('Blok 318 — seed eşya açıklaması motora bağlı (KARAR 109)', () => {
  it('S1 — eşya açıklamalarında "damage" / "Limit" 0; TR tohumunda «hasar» 0 (vakum: ≥ 40 + ≥ 15)', () => {
    const en = butunAciklamalar();
    const tr = trTohumu();
    expect(en.length).toBeGreaterThanOrEqual(40);
    expect(tr.length).toBeGreaterThanOrEqual(15);
    const ihlal = [
      ...en.filter(([, v]) => /\bdamage\b|\bLimit\b/i.test(v)),
      ...tr.filter(([, v]) => /hasar/iu.test(v)),
    ].map(([k, v]) => `${k} = ${v}`);
    expect(ihlal).toEqual([]);
  });

  it('S2 — dört eşyanın cümlesi her kaynakta aynı (vakum: 13 kaynak)', () => {
    const k = kaynaklar();
    expect(Object.values(k).flat().length).toBe(13);
    const sapma: string[] = [];
    for (const [kod, satirlar] of Object.entries(k)) {
      for (const [yol, cumle] of satirlar) if (cumle !== satirlar[0][1]) sapma.push(`${kod} ${yol}: "${cumle}" ≠ "${satirlar[0][1]}"`);
    }
    expect(sapma).toEqual([]);
    expect(kayitAciklamasi(GRANT, 'ATACK_MASTER').startsWith(ONEK)).toBe(true);
  });

  it('S3a — APS_MASTER: APS başına +%100 kombo (katsayı motordan), tavan = eşya seviyesi', () => {
    const m = tek('APS_MASTER').match(/^Each APS adds \+(\d+)% to a strike's combo\. The APS ceiling equals item level\.$/);
    expect(m).not.toBeNull();
    const bas = SERVIS.indexOf('// APS_MASTER:');
    const blok = SERVIS.slice(bas, SERVIS.indexOf('// OMEGATSU_MASTER', bas));
    expect(sayi(blok, /apsHistory\.filter\(ts => ts > now - (\d+)\)/, 'APS penceresi')).toBe(1000); // "APS" = son 1 sn
    const k = blok.match(/appliedCombo \+= \(appliedCombo \* cpsMasterBonus(?: \* (\d+))?\);/);
    expect(k).not.toBeNull();
    expect(Number(m![1])).toBe(100 * (k![1] ? Number(k![1]) : 1));
    expect(blok).toContain('Math.min(recentAps, effects.cpsMasterLimit)');
    expect(SERVIS).toContain('effects.cpsMasterLimit = Math.max(effects.cpsMasterLimit, level);');
  });

  it('S3b — OMEGATSU_MASTER: yalnız Omegatsu içinde, zincir eşya seviyesiyle katlanır, taban motorun max(N, L)si', () => {
    const m = tek('OMEGATSU_MASTER').match(/^Inside Omegatsu the chain multiplies by item level, minimum (\d+)x\.$/);
    expect(m).not.toBeNull();
    expect(sayi(REDIS, /const omegatsuItemMulBN = BigInt\(Math\.max\((\d+), omegatsuItemMul\)\);/, 'Omegatsu taban')).toBe(Number(m![1]));
    expect(REDIS).toMatch(/isOmegatsuActive && actionType !== "Ultimate" && actionType !== "Omegatsu"\s*\?\s*phaseBaseMul \* omegatsuStreakMul \* omegatsuItemMulBN/);
    expect(SERVIS).toContain('effects.mugetsuMultiplier = Math.max(effects.mugetsuMultiplier, level);');
    expect(DAL_KAYDI.OMEGATSU_MASTER.oku(0)).toBe(Number(m![1])); // künye ile aynı taban
  });

  it('S3c — ATACK_MASTER: her vuruş seviye başına +N kombo (N blueprint + motordan) · EN = TR sayı', () => {
    const en = tek('ATACK_MASTER').match(/^Every strike carries \+(\d+) combo per item level\.$/);
    const tr = sozlukDegeri(TR_TOHUM, 'ATACK_MASTER').match(/^Her vuruş eşya seviyesi başına \+(\d+) kombo taşır\.$/u);
    expect(en).not.toBeNull();
    expect(tr).not.toBeNull();
    const n = Number(en![1]);
    expect(Number(tr![1])).toBe(n);
    for (const l of [1, 7, 10, 250]) expect(calculateItemStats('ATACK_MASTER', l)?.comboDamageBonus).toBe(n * l);
    expect(calculateItemStats('ATACK_MASTER', 0)?.comboDamageBonus).toBe(0);
    expect(SERVIS).toContain('effects.comboDamageBonus += stats.comboDamageBonus;');
    expect(SERVIS).toContain('appliedCombo += effects.comboDamageBonus;');
  });

  it('S3d — PRISM_REFRACTOR: Omegatsu faz tabanı 10x, seviye başına +1x (motor) · EN = TR sayı', () => {
    const en = tek('PRISM_REFRACTOR').match(/^Omegatsu phase base rises from (\d+)x by \+(\d+)x per item level\.$/);
    const tr = sozlukDegeri(TR_TOHUM, 'PRISM_REFRACTOR').match(/^Omegatsu faz tabanı (\d+)x'ten eşya seviyesi başına \+(\d+)x yükselir\.$/u);
    expect(en).not.toBeNull();
    expect(tr).not.toBeNull();
    const taban = sayi(REDIS, /const phaseBaseMul = (\d+)n \+ BigInt\(Math\.max\(0, phaseMultiplierBonus\)\);/, 'faz tabanı');
    expect(Number(en![1])).toBe(taban);
    expect(Number(tr![1])).toBe(taban);
    expect(SERVIS).toContain('effects.phaseMultiplierBonus += level;'); // seviye başına +1
    expect(Number(en![2])).toBe(1);
    expect(Number(tr![2])).toBe(1);
    expect(DAL_KAYDI.PRISM_REFRACTOR.oku(0)).toBe(taban);
  });

  it('S4 — motor hasar uygulamaz: eylem `damage` alanını okuyan kod 0', () => {
    expect(oku('src/features/lfa/lfa.config.ts')).toMatch(/Normal: \{ aps: 1, damage: 1, combo: 1 \}/);
    const yollar = ['src/features/lfa/lfa.service.ts', 'src/features/lfa/lfa.redis.ts', 'src/workers/lfa-fire.worker.ts',
      'src/workers/lfa-decay.worker.ts', 'src/sockets/wssOnline.ts'];
    for (const y of yollar) expect(`${y}:${/\.damage\b|\[['"]damage['"]\]/.test(oku(y))}`).toBe(`${y}:false`);
    expect(SERVIS).toContain('let appliedCombo = baseStats.combo;');
  });

  it('S6 — APS · OMEGATSU · FIRE TR satırı: sayı motordan, söz künye TR şablonundan', () => {
    const d = DAL_KAYDI;
    const aps = sozlukDegeri(TR_TOHUM, 'APS_MASTER').match(/^Her APS vuruşun kombosuna \+%(\d+) ekler\. APS tavanı eşya seviyesine eşittir\.$/u);
    expect(aps).not.toBeNull();
    expect(Number(aps![1])).toBe(Number(tek('APS_MASTER').match(/\+(\d+)%/)![1])); // EN ile aynı, EN motordan (S3a)
    expect(sozlukDegeri(TR_TOHUM, 'APS_MASTER')).toContain(d.APS_MASTER.sablonTR.split(' — tavan')[0]);

    const omg = sozlukDegeri(TR_TOHUM, 'OMEGATSU_MASTER').match(/^Omegatsu içinde zincir eşya seviyesi kadar katlanır, en az (\d+)x\.$/u);
    expect(omg).not.toBeNull();
    expect(sayi(REDIS, /const omegatsuItemMulBN = BigInt\(Math\.max\((\d+), omegatsuItemMul\)\);/, 'Omegatsu taban')).toBe(Number(omg![1]));
    expect(sozlukDegeri(TR_TOHUM, 'OMEGATSU_MASTER')).toContain(d.OMEGATSU_MASTER.sablonTR.split(' {n}x')[0]);

    const fire = sozlukDegeri(TR_TOHUM, 'FIRE_MASTER').match(
      /^Her (\d+) APS bir fire yığını ekler\. Her fire yığını (\d+(?:,\d+)?) sn'de bir \+(\d+) kombo ekler\. Ömür (\d+) sn\.$/u,
    );
    expect(fire).not.toBeNull();
    const WORKER = oku('src/workers/lfa-fire.worker.ts');
    expect(sayi(REDIS, /while \(fireApsAccumulator >= (\d+) && fireStacks < fireStackLimit\)/, 'birikim eşiği')).toBe(Number(fire![1]));
    expect(Math.round(Number(fire![2].replace(',', '.')) * 1000)).toBe(sayi(WORKER, /const FIRE_TICK_MS = (\d+);/, 'FIRE_TICK_MS'));
    expect(WORKER).toContain('comboBN += BigInt(currentStacks);'); // tick başına yığın başına +1
    expect(Number(fire![3])).toBe(1);
    const omurMs = Number((WORKER.match(/const FIRE_EXPIRY_MS = ([\d_]+);/) ?? ['', 'NaN'])[1].replace(/_/g, ''));
    expect(Number(fire![4]) * 1000).toBe(omurMs);
    expect(sozlukDegeri(TR_TOHUM, 'FIRE_MASTER')).toContain('fire yığın');
    expect(sozlukDegeri(TR_TOHUM, 'FIRE_MASTER')).not.toMatch(/köz|hasar|combo/iu);
    expect(d.FIRE_MASTER.sablonTR).toContain('fire yığın'); // künye aynı söz (KARAR 107)

    for (const kod of ['APS_MASTER', 'OMEGATSU_MASTER', 'FIRE_MASTER']) {
      const v = sozlukDegeri(TR_TOHUM, kod);
      expect(`${kod}:${v.includes('\u2019')}`).toBe(`${kod}:false`);
      expect(`${kod}:${/\d\.\d/.test(v)}`).toBe(`${kod}:false`); // TR ondalık virgül
    }
  });

  it('S5 — seed cümlesi künye sözünü taşır; kıvrık kesme 0 (KARAR 91)', () => {
    const d = DAL_KAYDI;
    const duz = (s: string) => s.replace(/\u2019/g, "'");
    expect(tek('APS_MASTER')).toContain(d.APS_MASTER.sablonEN.split(', ceiling')[0]);
    expect(d.APS_MASTER.sablonEN).toContain('ceiling');
    expect(tek('APS_MASTER')).toContain('ceiling');
    expect(tek('OMEGATSU_MASTER')).toContain(d.OMEGATSU_MASTER.sablonEN.split(' {n}x')[0]);
    expect(tek('ATACK_MASTER')).toContain(d.ATACK_MASTER.sablonEN.split('+{n}')[0]);
    expect(sozlukDegeri(TR_TOHUM, 'ATACK_MASTER')).toContain(d.ATACK_MASTER.sablonTR.split(' +{n}')[0]);
    expect(sozlukDegeri(TR_TOHUM, 'ATACK_MASTER')).toContain(d.ATACK_MASTER.sablonTR.split('+{n} ')[1]);
    expect(tek('PRISM_REFRACTOR')).toContain(d.PRISM_REFRACTOR.sablonEN.split(' to {n}x')[0]);
    expect(sozlukDegeri(TR_TOHUM, 'PRISM_REFRACTOR')).toContain(duz(d.PRISM_REFRACTOR.sablonTR).split(" {n}x'e")[0]);
    const hepsi = [...Object.values(kaynaklar()).flat().map(([, v]) => v), kayitAciklamasi(GRANT, 'ATACK_MASTER'),
      sozlukDegeri(TR_TOHUM, 'ATACK_MASTER'), sozlukDegeri(TR_TOHUM, 'PRISM_REFRACTOR')];
    expect(hepsi.filter(v => v.includes('\u2019'))).toEqual([]);
  });
});
