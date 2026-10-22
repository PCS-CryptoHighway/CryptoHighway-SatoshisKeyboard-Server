/**
 * LFA KÜNYE UCU — gerçek DB · KARAR 106 S3 · Blok 313
 *
 * `GET /users/:id/items/kunye/lfa`: her LFA künye kodu (blueprint ∩ LFA motor
 * dalı) için TEK satır `{itemCode, name, description, imageUrl, sahip, level,
 * kusanili, hal, cumle{en,tr}, deger}`. Sayı motorun okuduğu sayıdır:
 * kuşanılıysa kuşanılı satırın seviyesi (motor `userItemEquipment` gameSlug
 * 'lfa' satırını okur), değilse sahip olunan en yüksek kopya (KARAR 67 kuralı);
 * sahip değilse level/deger null.
 *
 *   D1 altı kod, blueprint sırasıyla, her biri TEK satır (katalog satırı olmasa da)
 *   D2 kuşanılı: kuşanılı satırın seviyesi (daha yüksek kuşanılmamış kopya olsa da)
 *   D3 sahip + kuşanılmamış: en yüksek kopya; adet 0 satır sayılmaz
 *   D4 seviye 0 OMEGATSU: UYUYAN, deger 1 (motor max(1, 0)), cümle bayt bayt
 *   D5 sahip değil: level/deger null, uyuyan cümle; katalogda yoksa ad null
 *   D6 ad/açıklama/resim DB `Item` satırından; TR açıklama ContentTranslation'dan
 *   D7 başka oyunun kuşanımı (gameSlug ≠ 'lfa') kuşanılı sayılmaz
 *   D8 HTTP kontrolcüsü `{ data: [...] }`, 200
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const modul = (): any => require('../../src/features/items/kunye/kunye.lfa');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const kontrolcu = (): any => require('../../src/features/user/item/kunye-lfa.controller');

const SIRA = ['ULTIMATE_MASTER', 'APS_MASTER', 'OMEGATSU_MASTER', 'FIRE_MASTER', 'ATACK_MASTER', 'PRISM_REFRACTOR'];

let userId = '';
let apsId = '';

beforeAll(async () => {
  await resetDatabase();

  userId = (
    await prisma.user.create({
      data: {
        id: 'kunye-313-user',
        email: 'kunye313@cryptohighway.test',
        username: 'kunye313',
        provider: 'password',
        platform: 'IOS',
        identities: {},
        status: 'ACTIVE',
      },
    })
  ).id;

  const game = await prisma.game.create({
    data: { name: 'Laser Focus Again', description: 'test', status: 'ACTIVE', icon: '', gameCode: 'LFA', slug: 'lfa' },
  });

  const esya = (itemCode: string, name: string) =>
    prisma.item.create({
      data: {
        itemCode,
        name,
        imageUrl: `https://placehold.co/200x200?text=${itemCode}`,
        description: `${name} — Blok 313 test eşyası`,
        status: 'ACTIVE',
        gameId: game.id,
      },
    });
  // PRISM_REFRACTOR bilerek katalogda YOK (D1/D5: satır yine döner, ad null)
  const ult = await esya('ULTIMATE_MASTER', 'Ultimate Master');
  const aps = await esya('APS_MASTER', 'APS Master');
  const omega = await esya('OMEGATSU_MASTER', 'Omegatsu Master');
  const fire = await esya('FIRE_MASTER', 'Fire Master');
  const atack = await esya('ATACK_MASTER', 'Attack Master');
  apsId = aps.id;
  void ult;

  const sahip = (itemId: string, level: number, quantity = 1) =>
    prisma.userItem.create({ data: { userId, itemId, level, quantity } });

  // APS: L3 kuşanılı (slot 1) + L12 kuşanılmamış → motor kuşanılı L3'ü okur
  const apsL3 = await sahip(aps.id, 3);
  await sahip(aps.id, 12);
  await prisma.userItemEquipment.create({ data: { userId, userItemId: apsL3.id, gameSlug: 'lfa', slot: 1 } });
  // FIRE: L2 + L7 + adedi 0 olan L40 → en yüksek SAHİP kopya 7
  await sahip(fire.id, 2);
  await sahip(fire.id, 7);
  await sahip(fire.id, 40, 0);
  // OMEGATSU: L0 kuşanılı
  const omegaL0 = await sahip(omega.id, 0);
  await prisma.userItemEquipment.create({ data: { userId, userItemId: omegaL0.id, gameSlug: 'lfa', slot: 2 } });
  // ATACK: L5 yalnız BAŞKA oyunda kuşanılı → LFA'da kuşanılı değil
  const atackL5 = await sahip(atack.id, 5);
  await prisma.userItemEquipment.create({
    data: { userId, userItemId: atackL5.id, gameSlug: 'crypto-market', slot: 1 },
  });
  // ULTIMATE: sahip değil

  await prisma.contentTranslation.create({
    data: { entityType: 'ITEM', entityId: aps.id, locale: 'tr', field: 'description', value: 'APS Master — TR açıklama' },
  });
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

const satirlar = async (dil = 'en') => {
  const s = (await modul().lfaKunyeSatirlari(userId, dil)) as Array<Record<string, any>>;
  expect(s.length).toBeGreaterThan(0); // vakum
  return s;
};
const satir = async (kod: string, dil = 'en') => {
  const r = (await satirlar(dil)).find(x => x.itemCode === kod);
  expect(r).toBeDefined();
  return r!;
};

describe('Blok 313 · LFA künye ucu (gerçek DB)', () => {
  it('D1 altı kod, blueprint sırasıyla, her biri tek satır', async () => {
    const s = await satirlar();
    expect(s.map(x => x.itemCode)).toEqual(SIRA);
  });

  it('D2 kuşanılı APS: kuşanılı satırın seviyesi (3), daha yüksek L12 değil', async () => {
    const r = await satir('APS_MASTER');
    expect([r.sahip, r.kusanili, r.level, r.deger, r.hal]).toEqual([true, true, 3, 3, 'DOLU']);
    expect(r.cumle).toEqual({
      en: "Each APS adds +100% to a strike's combo, ceiling 3 APS.",
      tr: 'Her APS vuruşun kombosuna +%100 ekler — tavan 3 APS.',
    });
  });

  it('D3 sahip + kuşanılmamış FIRE: en yüksek sahip kopya 7 (adet 0 L40 sayılmaz)', async () => {
    const r = await satir('FIRE_MASTER');
    expect([r.sahip, r.kusanili, r.level, r.deger, r.hal]).toEqual([true, false, 7, 7, 'DOLU']);
    expect(r.cumle.en).toBe('Holds up to 7 fire stacks. Ten APS feeds one.');
    expect(r.cumle.tr).toBe('En çok 7 fire yığını taşır. On APS bir fire yığını besler.');
  });

  it('D4 seviye 0 OMEGATSU kuşanılı: UYUYAN, deger 1 = motor max(1, 0)', async () => {
    const r = await satir('OMEGATSU_MASTER');
    expect([r.sahip, r.kusanili, r.level, r.deger, r.hal]).toEqual([true, true, 0, 1, 'UYUYAN']);
    expect(r.cumle).toEqual({
      en: 'Inside Omegatsu it multiplies 1x — the chain is unchanged at this rung.',
      tr: 'Omegatsu içinde 1x katlar — bu basamakta zincir değişmiyor.',
    });
  });

  it('D5 sahip değil: level/deger null; katalogda olmayan PRISM ad/açıklama/resim null', async () => {
    const u = await satir('ULTIMATE_MASTER');
    expect([u.sahip, u.kusanili, u.level, u.deger]).toEqual([false, false, null, null]);
    expect(u.name).toBe('Ultimate Master');
    expect(u.cumle.en).toBe('Ultimate pays +20% Gold on top of your Virtual $ · up to 1,000 Gold a day.');
    const p = await satir('PRISM_REFRACTOR');
    expect([p.sahip, p.level, p.deger, p.name, p.description, p.imageUrl]).toEqual([
      false,
      null,
      null,
      null,
      null,
      null,
    ]);
    expect([p.hal, p.cumle.en]).toEqual(['UYUYAN', 'Phase base stays at 10x here. Every rung adds exactly one.']);
  });

  it('D6 ad/açıklama/resim DB Item satırından; TR açıklama çeviriden, ad [K]', async () => {
    const en = await satir('APS_MASTER', 'en');
    expect([en.name, en.description, en.imageUrl]).toEqual([
      'APS Master',
      'APS Master — Blok 313 test eşyası',
      'https://placehold.co/200x200?text=APS_MASTER',
    ]);
    const tr = await satir('APS_MASTER', 'tr');
    expect([tr.name, tr.description]).toEqual(['APS Master', 'APS Master — TR açıklama']);
    // cümle iki dili her zaman taşır — locale cümleyi değiştirmez
    expect(tr.cumle).toEqual(en.cumle);
    expect(apsId).not.toBe('');
  });

  it('D7 başka oyunda kuşanılı ATACK LFA künyesinde kuşanılı değil', async () => {
    const r = await satir('ATACK_MASTER');
    expect([r.sahip, r.kusanili, r.level, r.deger]).toEqual([true, false, 5, 5]);
    expect(r.cumle.en).toBe('Every strike carries +5 combo.');
  });

  it('D8 HTTP kontrolcüsü 200 { data: [...] }', async () => {
    let govde: { data: Array<Record<string, unknown>> } | undefined;
    let durum = 0;
    const res = {
      status(k: number) {
        durum = k;
        return this;
      },
      json(b: { data: Array<Record<string, unknown>> }) {
        govde = b;
        return this;
      },
    };
    const next = jest.fn();
    await kontrolcu().getLfaKunyeHandler({ params: { id: userId }, locale: 'en' } as never, res as never, next);
    expect(next).not.toHaveBeenCalled();
    expect(durum).toBe(200);
    expect(Object.keys(govde!)).toEqual(['data']);
    expect(govde!.data.map(x => x.itemCode)).toEqual(SIRA);
    expect(govde!.data).toEqual(await satirlar('en'));
  });
});
