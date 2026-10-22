/**
 * KÜNYE + SEED FIRE SÖZÜ · APS CÜMLESİ ↔ KOD (Blok 310 · DERSLER KARAR 107 · onay 35 §D-1/D-3/D-4)
 * ════════════════════════════════════════════════════════════════════════════════
 *
 * KARAR 107: Fire Master'ın biriktirdiği birim EN "fire stack(s)" · TR «fire yığını» —
 * ekranda her yüzeyde görünen söz bu. Künye «köz / embers» ve seed "fire charge" bu söze
 * iner; oyuncu metninde «köz» / "embers" / "fire charge" 0. Kod adları değişmez.
 *
 *  F1 SÖZ 0 — künye kataloğunun bütün dize yaprakları + iki seed kaynağının FIRE_MASTER
 *     açıklaması: köz · ember(s) · fire charge(s) yok (JS `u` bayrağı: Türkçe harf
 *     katlanır; `git grep` sayımı bu Mac'te kanıt değil — ORTAK "TR sayım tuzağı").
 *  F2 SÖZ VAR — künye FIRE_MASTER EN "fire stack", TR «fire yığın»; seed "fire stack".
 *  F3 SEED ↔ KOD (§D-4) — iki seed kaynağı aynı cümle; "damage" değil "combo" (fire tick
 *     komboya ekler); cümledeki her sayı kod sabitinden: 10 APS ↔ birikim eşiği · +1 combo
 *     ↔ tick başına yığın başına +1 · 0.1s ↔ FIRE_TICK_MS · 100s ↔ FIRE_EXPIRY_MS.
 *     Künye "Ten APS feeds one" / «On APS» aynı eşiğe bağlı.
 *  A1 APS CÜMLESİ ↔ KOD (§D-3) — `lfa.service.ts` `appliedCombo += appliedCombo ×
 *     min(APS, seviye)`: cümle bu çarpanı söyler (APS başına +%100 · kombo · tavan {n} APS),
 *     "kadar / equal to / damage / hasar" demez. Yüzde koddaki katsayıdan, pencere (1 sn =
 *     "APS") koddan, tavan = seviye (`cpsMasterLimit = max(…, level)` + `oku`).
 *
 * Saf test: veritabanı ve Redis yok. Seed modülleri import edilmez (yan etkili) — kaynak okunur.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import * as katalog from '../../src/features/items/kunye/kunye.katalog';
import { DAL_KAYDI } from '../../src/features/items/kunye/kunye.katalog';

const KOK = join(__dirname, '../..');
const oku = (yol: string) => readFileSync(join(KOK, yol), 'utf-8');

const YASAK = /köz|\bembers?\b|fire charges?/iu;
const SEED_KAYNAKLARI = ['src/seed/start.ts', 'src/scripts/migrate-items.ts'];

/** Künye kataloğunun bütün dize yaprakları (kod yolu/sembol alanları hariç). */
function yapraklar(d: unknown, yol: string, out: [string, string][]): void {
  if (typeof d === 'string') out.push([yol, d]);
  else if (d && typeof d === 'object') {
    for (const [k, v] of Object.entries(d)) {
      if (k === 'dosya' || k === 'sembol' || k === 'statAnahtari' || k === 'blueprintAnahtari') continue;
      yapraklar(v, `${yol}.${k}`, out);
    }
  }
}

/** Bir seed kaynağındaki FIRE_MASTER açıklaması (`description:` ya da `desc:`). */
function seedAciklamasi(yol: string): string {
  const kaynak = oku(yol);
  const m = kaynak.match(/itemCode: 'FIRE_MASTER',[\s\S]{0,120}?desc(?:ription)?: '([^']+)'/);
  if (!m) throw new Error(`${yol}: FIRE_MASTER açıklaması bulunamadı`);
  return m[1];
}

function sabit(kaynak: string, desen: RegExp, ad: string): number {
  const m = kaynak.match(desen);
  if (!m) throw new Error(`kod sabiti bulunamadı: ${ad} — kod değiştiyse cümle yeniden ölçülür`);
  return Number(m[1].replace(/_/g, ''));
}

const REDIS = oku('src/features/lfa/lfa.redis.ts');
const FIRE_WORKER = oku('src/workers/lfa-fire.worker.ts');
const SERVIS = oku('src/features/lfa/lfa.service.ts');

describe('Blok 310 — künye/seed fire sözü (KARAR 107) + APS cümlesi koda bağlı', () => {
  it('F1 — künye + seed FIRE_MASTER metninde köz / ember(s) / fire charge 0 (vakum: ≥ 40 yaprak)', () => {
    const y: [string, string][] = [];
    yapraklar(katalog, 'katalog', y);
    for (const s of SEED_KAYNAKLARI) y.push([`${s}:FIRE_MASTER`, seedAciklamasi(s)]);
    expect(y.length).toBeGreaterThanOrEqual(40);
    const ihlal = y.filter(([, v]) => YASAK.test(v)).map(([k, v]) => `${k} = ${v}`);
    expect(ihlal).toEqual([]);
  });

  it('F2 — künye FIRE_MASTER EN "fire stack", TR «fire yığın»; seed "fire stack"', () => {
    const f = DAL_KAYDI.FIRE_MASTER;
    for (const en of [f.sablonEN, f.uyuyanEN]) expect(en).toMatch(/\bfire stacks?\b/);
    for (const tr of [f.sablonTR, f.uyuyanTR]) expect(tr).toMatch(/fire yığın/u);
    for (const s of SEED_KAYNAKLARI) expect(seedAciklamasi(s)).toMatch(/\bfire stacks?\b/);
  });

  it('F3 — seed cümlesi iki kaynakta aynı, "combo" der ve her sayısı kod sabitinden gelir', () => {
    const [a, b] = SEED_KAYNAKLARI.map(seedAciklamasi);
    expect(b).toBe(a);
    expect(a).not.toMatch(/damage|charge/i);

    const esik = sabit(REDIS, /while \(fireApsAccumulator >= (\d+) && fireStacks < fireStackLimit\)/, 'birikim eşiği');
    expect(REDIS).toContain(`fireApsAccumulator -= ${esik};`);
    const tickMs = sabit(FIRE_WORKER, /const FIRE_TICK_MS = ([\d_]+);/, 'FIRE_TICK_MS');
    const omurMs = sabit(FIRE_WORKER, /const FIRE_EXPIRY_MS = ([\d_]+);/, 'FIRE_EXPIRY_MS');
    expect(FIRE_WORKER).toContain('comboBN += BigInt(currentStacks);'); // tick başına yığın başına +1

    const m = a.match(/^Every (\d+) APS adds a fire stack\. Each fire stack adds \+(\d+) combo every ([\d.]+)s\. (\d+)s lifetime\.$/);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBe(esik);
    expect(Number(m![2])).toBe(1);
    expect(Number(m![3]) * 1000).toBe(tickMs);
    expect(Number(m![4]) * 1000).toBe(omurMs);

    // Künye "Ten APS feeds one" / «On APS bir … besler» aynı eşik.
    const SOZ: Record<number, [string, string]> = { 10: ['Ten APS feeds one', 'On APS bir fire yığını besler'] };
    expect(SOZ[esik]).toBeDefined();
    expect(DAL_KAYDI.FIRE_MASTER.sablonEN).toContain(SOZ[esik][0]);
    expect(DAL_KAYDI.FIRE_MASTER.sablonTR).toContain(SOZ[esik][1]);
  });

  it('A1 — APS_MASTER cümlesi kodun çarpanını söyler: APS başına +%100 kombo, tavan {n} APS', () => {
    const bas = SERVIS.indexOf('// APS_MASTER:');
    const son = SERVIS.indexOf('// OMEGATSU_MASTER', bas);
    expect(bas).toBeGreaterThan(0);
    const blok = SERVIS.slice(bas, son);

    const pencere = sabit(blok, /apsHistory\.filter\(ts => ts > now - (\d+)\)/, 'APS penceresi');
    expect(pencere).toBe(1000); // "APS" = son 1 sn'deki eylem sayısı
    expect(blok).toContain('Math.min(recentAps, effects.cpsMasterLimit)');
    expect(SERVIS).toContain('effects.cpsMasterLimit = Math.max(effects.cpsMasterLimit, level);');
    expect(DAL_KAYDI.APS_MASTER.statAnahtari).toBe('cpsMasterLimit');
    expect([0, 1, 7, 250].map(DAL_KAYDI.APS_MASTER.oku)).toEqual([0, 1, 7, 250]); // tavan = seviye

    const carpan = blok.match(/appliedCombo \+= \(appliedCombo \* cpsMasterBonus(?: \* (\d+))?\);/);
    expect(carpan).not.toBeNull();
    const yuzde = 100 * (carpan![1] ? Number(carpan![1]) : 1);

    const { sablonEN: en, sablonTR: tr } = DAL_KAYDI.APS_MASTER;
    expect(Number(en.match(/\+(\d+)%/)?.[1])).toBe(yuzde);
    expect(Number(tr.match(/\+%(\d+)/u)?.[1])).toBe(yuzde);
    expect(en).toMatch(/\bcombo\b/);
    expect(tr).toMatch(/kombo/u);
    expect(en).toContain('ceiling {n} APS');
    expect(tr).toContain('tavan {n} APS');
    expect(en).not.toMatch(/equal to|damage/i);
    expect(tr).not.toMatch(/kadar|hasar/iu);
  });
});
