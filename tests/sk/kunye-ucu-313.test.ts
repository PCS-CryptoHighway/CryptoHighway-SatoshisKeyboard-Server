/**
 * LFA KÜNYE UCU — SÖZLEŞME (DB'siz) · KARAR 106 S3 · Blok 313
 *
 * Mimari 298 §5 S3 + §7 K4: Server künyesinin cümlesini istemciye bir uçla aç
 * (`GET /users/:id/items/kunye/lfa`). İstemcide formül 0; cümle Server'ın
 * `DAL_KAYDI` şablonu, sayı motorun okuduğu sayı. Gerçek DB davranışı
 * `tests/kunye/kunye-lfa-ucu-313.test.ts`te. Burada:
 *
 *   S1 LFA künye kümesi Server'dan türetilir: blueprint anahtarı ∩ dalı
 *      `src/features/lfa/` altında olan (REFINE_MASTER · KEYBOARD dışarıda)
 *   S2 `cumle` künye şablonu + motor değeriyle BAYT BAYT (EN + TR, sabit vektörler)
 *   S3 `cumle` = `blok1Derle` (ikinci doldurucu yok) — her kod × seviye
 *   S4 sahip olunmayan satır: level/deger null, cümle +0 kopyanın hâli
 *   S5 OMEGATSU gösterim = motor: `calculateItemStats` = `max(1, L)`; motor aynen
 *   S6 blueprint add-only: OMEGATSU `minStats` tabanı; öteki yedi blueprint aynen
 *   S7 rota `/kunye/lfa` `/:itemId`ten ÖNCE, kontrolcüye bağlı
 *   S8 openapi 200 şeması: satır alanları + nullable'lar
 *   S9 satır anahtar kümesi birebir
 *
 * Modül tembel yüklenir ki taban kırmızısı her yasada ayrı sayılsın.
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

import { ITEM_BLUEPRINTS, calculateItemStats } from '../../src/features/items/item.blueprint';
import { DAL_KAYDI } from '../../src/features/items/kunye/kunye.katalog';
import { blok1Derle } from '../../src/features/items/kunye/kunye.derle';

const KOK = path.resolve(__dirname, '../..');
const oku = (yol: string) => fs.readFileSync(path.join(KOK, yol), 'utf8');
const YOL = '/users/{id}/items/kunye/lfa';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const modul = (): any => require('../../src/features/items/kunye/kunye.lfa');

const LFA_KODLARI = [
  'ULTIMATE_MASTER',
  'APS_MASTER',
  'OMEGATSU_MASTER',
  'FIRE_MASTER',
  'ATACK_MASTER',
  'PRISM_REFRACTOR',
];
const SATIR_ALANLARI = [
  'itemCode',
  'name',
  'description',
  'imageUrl',
  'sahip',
  'level',
  'kusanili',
  'hal',
  'cumle',
  'deger',
].sort();

const KATALOG = { name: 'Test', description: 'd', imageUrl: 'https://placehold.co/1' };
const sahipSatir = (itemCode: string, level: number, kusanili = false) =>
  modul().lfaKunyeSatiriDerle({ itemCode, katalog: KATALOG, sahip: true, level, kusanili });
const sahipsizSatir = (itemCode: string) =>
  modul().lfaKunyeSatiriDerle({ itemCode, katalog: null, sahip: false, level: null, kusanili: false });

describe('Blok 313 · LFA künye ucu sözleşmesi', () => {
  it('S1 LFA künye kümesi = blueprint ∩ LFA motor dalı (6, blueprint sırası)', () => {
    expect(modul().LFA_KUNYE_KODLARI).toEqual(LFA_KODLARI);
    // türetme: her üye blueprint anahtarı + dalı lfa motorunda
    for (const kod of LFA_KODLARI) {
      expect(kod in ITEM_BLUEPRINTS).toBe(true);
      expect(DAL_KAYDI[kod].dosya.startsWith('src/features/lfa/')).toBe(true);
    }
    // dışarıda kalan iki blueprint: dalı LFA motorunda değil
    const disarida = Object.keys(ITEM_BLUEPRINTS).filter(k => !LFA_KODLARI.includes(k)).sort();
    expect(disarida).toEqual(['KEYBOARD', 'REFINE_MASTER']);
    for (const kod of disarida) expect(DAL_KAYDI[kod].dosya.startsWith('src/features/lfa/')).toBe(false);
  });

  it('S2 cümle künye şablonu + motor değeriyle bayt bayt (EN + TR)', () => {
    const vektor: Array<[string, number, string, string, number, string]> = [
      [
        'APS_MASTER',
        3,
        "Each APS adds +100% to a strike's combo, ceiling 3 APS.",
        'Her APS vuruşun kombosuna +%100 ekler — tavan 3 APS.',
        3,
        'DOLU',
      ],
      ['OMEGATSU_MASTER', 5, 'Inside Omegatsu the chain multiplies 5x.', 'Omegatsu içinde zincir 5x katlanır.', 5, 'DOLU'],
      [
        'OMEGATSU_MASTER',
        0,
        'Inside Omegatsu it multiplies 1x — the chain is unchanged at this rung.',
        'Omegatsu içinde 1x katlar — bu basamakta zincir değişmiyor.',
        1,
        'UYUYAN',
      ],
      [
        'OMEGATSU_MASTER',
        1,
        'Inside Omegatsu it multiplies 1x — the chain is unchanged at this rung.',
        'Omegatsu içinde 1x katlar — bu basamakta zincir değişmiyor.',
        1,
        'UYUYAN',
      ],
      [
        'FIRE_MASTER',
        7,
        'Holds up to 7 fire stacks. Ten APS feeds one.',
        'En çok 7 fire yığını taşır. On APS bir fire yığını besler.',
        7,
        'DOLU',
      ],
      [
        'FIRE_MASTER',
        0,
        'It holds no fire stack at this rung — the fire is lit one rung up.',
        'Bu basamakta fire yığını tutmuyor — ateş bir basamak yukarıda yanıyor.',
        0,
        'UYUYAN',
      ],
      [
        'PRISM_REFRACTOR',
        1010,
        'Omegatsu phase base rises from 10x to 1,020x.',
        "Omegatsu faz tabanı 10x'ten 1.020x'e çıkar.",
        1020,
        'DOLU',
      ],
      [
        'ULTIMATE_MASTER',
        10,
        'Ultimate pays +70% Gold on top of your Virtual $ · up to 1,000 Gold a day.',
        "Ultimate, Sanal $'ının üstüne +%70 Gold öder · günde en çok 1.000 Gold.",
        70,
        'DOLU',
      ],
      ['ATACK_MASTER', 4, 'Every strike carries +4 combo.', 'Her vuruş +4 kombo taşır.', 4, 'DOLU'],
    ];
    for (const [kod, lvl, en, tr, deger, hal] of vektor) {
      const s = sahipSatir(kod, lvl);
      expect(`${kod}@${lvl}|${s.cumle.en}`).toBe(`${kod}@${lvl}|${en}`);
      expect(`${kod}@${lvl}|${s.cumle.tr}`).toBe(`${kod}@${lvl}|${tr}`);
      expect(`${kod}@${lvl}|${s.deger}|${s.hal}`).toBe(`${kod}@${lvl}|${deger}|${hal}`);
      expect(s.level).toBe(lvl);
    }
  });

  it('S3 cümle ve değer blok1Derle ile aynı (tek doldurucu) — her kod × seviye', () => {
    for (const kod of LFA_KODLARI) {
      for (const lvl of [0, 1, 2, 3, 5, 10, 11, 1010]) {
        const s = sahipSatir(kod, lvl);
        const b = blok1Derle({ itemCode: kod, level: lvl, setKodu: null } as never);
        expect(s.cumle).toEqual({ en: b.cumleEN, tr: b.cumleTR });
        expect(s.deger).toBe(b.deger);
        expect(s.deger).toBe(DAL_KAYDI[kod].oku(lvl)); // motor okuması
        expect(s.hal).toBe(b.hal);
        expect(s.cumle.en.length).toBeGreaterThan(10); // vakum: boş cümle yok
        expect(s.cumle.tr.length).toBeGreaterThan(10);
      }
    }
  });

  it('S4 sahip olunmayan: level/deger null, cümle +0 kopyanın hâli, katalog yoksa ad null', () => {
    for (const kod of LFA_KODLARI) {
      const s = sahipsizSatir(kod);
      const b0 = blok1Derle({ itemCode: kod, level: 0, setKodu: null } as never);
      expect(s.sahip).toBe(false);
      expect(s.kusanili).toBe(false);
      expect(s.level).toBeNull();
      expect(s.deger).toBeNull();
      expect(s.name).toBeNull();
      expect(s.description).toBeNull();
      expect(s.imageUrl).toBeNull();
      expect(s.cumle).toEqual({ en: b0.cumleEN, tr: b0.cumleTR });
      expect(s.cumle.en.length).toBeGreaterThan(10);
      expect(s.hal).toBe(b0.hal);
    }
    // uyuyanı olan beşi uyuyan cümlesini, ULTIMATE +0'ın gerçek cümlesini taşır
    expect(sahipsizSatir('ATACK_MASTER').cumle.en).toBe(DAL_KAYDI.ATACK_MASTER.uyuyanEN);
    expect(sahipsizSatir('ATACK_MASTER').hal).toBe('UYUYAN');
    expect(sahipsizSatir('ULTIMATE_MASTER').cumle.en).toBe(
      'Ultimate pays +20% Gold on top of your Virtual $ · up to 1,000 Gold a day.',
    );
  });

  it('S5 OMEGATSU gösterim = motor: calculateItemStats = max(1, L); motor aynen', () => {
    for (const lvl of [0, 1, 2, 3, 5, 10, 11, 1010, 11010]) {
      const g = calculateItemStats('OMEGATSU_MASTER', lvl)!.omegatsuMultiplier;
      expect(`OMEGATSU@${lvl}:${g}`).toBe(`OMEGATSU@${lvl}:${Math.max(1, lvl)}`);
      expect(g).toBe(DAL_KAYDI.OMEGATSU_MASTER.oku(lvl));
    }
    // motor DEĞİŞMEDİ (Orkestra kararı: gösterim motora hizalanır, motor değil)
    expect(oku('src/features/lfa/lfa.service.ts')).toContain(
      'effects.mugetsuMultiplier = Math.max(effects.mugetsuMultiplier, level);',
    );
    expect(oku('src/features/lfa/lfa.redis.ts')).toContain('BigInt(Math.max(1, omegatsuItemMul))');
  });

  it('S6 blueprint add-only: OMEGATSU minStats tabanı; öteki yedi aynen', () => {
    const o = ITEM_BLUEPRINTS.OMEGATSU_MASTER as unknown as Record<string, unknown>;
    expect(o.baseStats).toEqual({ omegatsuMultiplier: 0 });
    expect(o.minStats).toEqual({ omegatsuMultiplier: 1 });
    expect([o.standardScaling, o.paragonScaling, o.translationKey]).toEqual([
      1,
      1,
      'item_stats.omegatsu_multiplier',
    ]);
    const defter: Record<string, [Record<string, number>, number, number, string]> = {
      ULTIMATE_MASTER: [{ usdMultiplier: 20 }, 5, 1, 'item_stats.usd_multiplier'],
      APS_MASTER: [{ apsBonus: 0 }, 1, 1, 'item_stats.aps_bonus'],
      FIRE_MASTER: [{ fireStackLimit: 0 }, 1, 1, 'item_stats.fire_stacks'],
      ATACK_MASTER: [{ comboDamageBonus: 0 }, 1, 1, 'item_stats.combo_damage'],
      REFINE_MASTER: [{ refineCap: 0 }, 1, 1, 'item_stats.refine_cap'],
      KEYBOARD: [{ leverageMultiplier: 1 }, 1, 1, 'item_stats.leverage_multiplier'],
      PRISM_REFRACTOR: [{ phaseMultiplierBonus: 0 }, 1, 1, 'item_stats.phase_multiplier_bonus'],
    };
    for (const [kod, [base, std, par, tk]] of Object.entries(defter)) {
      const b = ITEM_BLUEPRINTS[kod] as unknown as Record<string, unknown>;
      expect([kod, b.baseStats, b.standardScaling, b.paragonScaling, b.translationKey]).toEqual([
        kod,
        base,
        std,
        par,
        tk,
      ]);
      expect(`${kod}:${'minStats' in b}`).toBe(`${kod}:false`);
    }
  });

  it('S7 rota /kunye/lfa, /:itemId’ten önce ve kontrolcüye bağlı', () => {
    const r = oku('src/features/user/item/user.item.route.ts');
    const kunye = r.indexOf("router.get('/kunye/lfa', getLfaKunyeHandler);");
    const itemId = r.indexOf("router.get('/:itemId'");
    expect(kunye).toBeGreaterThan(-1);
    expect(itemId).toBeGreaterThan(kunye);
    expect(r).toMatch(/import \{ getLfaKunyeHandler \} from '\.\/kunye-lfa\.controller';/);
  });

  describe('S8 openapi', () => {
    const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'openapi-313-'));
    const cikti = path.join(klasor, 'openapi.json');
    let spec: any;

    beforeAll(() => {
      execFileSync(process.execPath, ['--no-deprecation', path.join(KOK, 'tools/openapi/yaz.mjs'), '--cikti', cikti], {
        cwd: KOK,
        encoding: 'utf8',
        timeout: 60_000,
      });
      spec = JSON.parse(fs.readFileSync(cikti, 'utf8'));
    }, 60_000);

    afterAll(() => fs.rmSync(klasor, { recursive: true, force: true }));

    it('S8 200 şeması data[] satırı: alanlar zorunlu, nullable olanlar belgeli', () => {
      const sema = spec.paths[YOL]?.get?.responses?.['200']?.content?.['application/json']?.schema;
      expect(sema).toBeDefined();
      const satir = sema.properties?.data?.items;
      expect(satir).toBeDefined();
      expect([...satir.required].sort()).toEqual(SATIR_ALANLARI);
      expect(satir.properties.sahip).toMatchObject({ type: 'boolean' });
      expect(satir.properties.kusanili).toMatchObject({ type: 'boolean' });
      expect(satir.properties.level).toMatchObject({ type: 'integer', nullable: true });
      expect(satir.properties.deger).toMatchObject({ type: 'number', nullable: true });
      expect(satir.properties.name).toMatchObject({ type: 'string', nullable: true });
      expect(satir.properties.hal.enum).toEqual(['DOLU', 'UYUYAN']);
      const cumle = satir.properties.cumle;
      expect([...cumle.required].sort()).toEqual(['en', 'tr']);
      expect(cumle.properties.en).toMatchObject({ type: 'string' });
      expect(cumle.properties.en.nullable).not.toBe(true);
      expect(cumle.properties.tr).toMatchObject({ type: 'string' });
    });
  });

  it('S9 satır anahtar kümesi birebir; cumle yalnız en + tr', () => {
    const s = sahipSatir('APS_MASTER', 2, true);
    expect(Object.keys(s).sort()).toEqual(SATIR_ALANLARI);
    expect(Object.keys(s.cumle).sort()).toEqual(['en', 'tr']);
    expect(s.kusanili).toBe(true);
    expect(s.sahip).toBe(true);
    expect([s.name, s.description, s.imageUrl]).toEqual([KATALOG.name, KATALOG.description, KATALOG.imageUrl]);
  });
});
