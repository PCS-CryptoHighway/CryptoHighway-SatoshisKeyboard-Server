/**
 * CLASH CANLI DÜRTÜSÜ — M4e (2026-08-27)
 *
 * ═══ BU DOSYANIN ÇİVİLEDİĞİ DÖRT İDDİA ═══════════════════════════════════
 *
 * 1. 🔴 **SIFIR TAHTA VERİSİ.** Dürtü hiçbir kart/slot/güç taşımaz. Maçın en
 *    ağır kusuru rakibin AÇILMAMIŞ hamlesini görmektir; o filtre TEK yerde
 *    (`getClashView` sorgusu). Kanal kart taşısaydı filtrenin ikinci kopyası
 *    doğardı ([[feedback_muhur_kapsami_tiptir]]).
 * 2. 🔴 **HEDEFLEME.** `opponentSubmitted` yalnız RAKİBE gider — teslim edene
 *    değil; o zaten HTTP cevabından biliyor.
 * 3. 🔴 **COMMIT SONRASI.** Reddedilen bir teslim hiçbir dürtü üretmez; aksi
 *    hâlde olmayan bir gerçek haber verilirdi.
 * 4. 🔴 **VAKUM.** Dürtü GERÇEKTEN yayınlanıyor — boş küme hüküm veremez.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { publisher } from '../../src/core/config/redis';
import {
  createClash,
  acceptClash,
  submitTurn,
  raiseStake,
  retreat,
} from '../../src/features/clash/clash.service';
import { CLASH_CHANNEL } from '../../src/features/clash/clash.socket';
import { matchmakeOnce } from '../../src/features/clash/clash.matchmaking';
import { CLASH_FLAG } from '../../src/features/clash/clash.service';
import { eldekiler, CLASH_HAVUZ, CLASH_TUR_SAYISI } from '../../src/features/clash/clash.engine';

const TOHUM = 'durtu-tohum-1';
let a: string;
let b: string;
let yayinlar: { kanal: string; govde: string }[] = [];
let spy: jest.SpyInstance;

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const users = await prisma.user.findMany({ take: 2, select: { id: true } });
  a = users[0].id;
  b = users[1].id;
  // ⚠ `updateMany` YETMEZ: satır yoksa sessizce 0 satır günceller ve testler
  // "Clash not available" ile düşer — eşleşmeyen bir `where` bir HATA değil,
  // bir NO-OP'tur. `upsert` satırı garanti eder (mac.test.ts emsali).
  await prisma.featureFlag.upsert({
    where: { key: CLASH_FLAG },
    update: { enabled: true, rolloutPercent: 100 },
    create: { key: CLASH_FLAG, enabled: true, rolloutPercent: 100, description: 'test' },
  });
}, 120000);

beforeEach(async () => {
  await prisma.clashPlay.deleteMany({});
  await prisma.clash.deleteMany({});
});

beforeEach(() => {
  yayinlar = [];
  spy = jest
    .spyOn(publisher, 'publish')
    // ⚠ `RedisArgument` (string | Buffer) — dar tip yazınca süit HİÇ KOŞMADI
    // ve `Tests: 0 total` verdi: aracın BAŞARISIZLIĞI başarısıyla aynı şekle
    // sahip ([[feedback_vakum_basari]]).
    .mockImplementation(async (kanal: unknown, govde: unknown) => {
      yayinlar.push({ kanal: String(kanal), govde: String(govde) });
      return 1;
    }) as unknown as jest.SpyInstance;
});
afterEach(() => spy.mockRestore());

const durtuler = () =>
  yayinlar
    .filter(y => y.kanal === CLASH_CHANNEL)
    .map(y => JSON.parse(y.govde).payload as Record<string, unknown>);

async function macKur(tohum = TOHUM) {
  const c = await createClash({ challengerId: a, opponentId: b, seed: tohum });
  await acceptClash({ clashId: c.id, userId: b });
  return c.id;
}
async function hamle(clashId: string, userId: string, etiket: 'A' | 'B', tur: number) {
  const oynanmis = new Set(
    (
      await prisma.clashPlay.findMany({ where: { clashId, userId }, select: { cardKey: true } })
    ).map(p => p.cardKey),
  );
  const u = eldekiler(TOHUM, etiket, tur).find(k => k.cost <= tur && !oynanmis.has(k.key));
  return u ? [{ cardKey: u.key, slot: (tur - 1) % 3 }] : [];
}

describe('clash canlı dürtüsü', () => {
  it('🔴 VAKUM: teslim GERÇEKTEN bir dürtü yayınlıyor', async () => {
    const id = await macKur();
    yayinlar = [];
    await submitTurn({ clashId: id, userId: a, moves: await hamle(id, a, 'A', 1) });
    const d = durtuler();
    expect(d.length).toBeGreaterThan(0);
    expect(d[0].clashId).toBe(id);
  });

  it('🔴 HEDEFLEME: `opponentSubmitted` YALNIZ rakibe gider', async () => {
    const id = await macKur();
    yayinlar = [];
    await submitTurn({ clashId: id, userId: a, moves: await hamle(id, a, 'A', 1) });
    const d = durtuler();
    expect(d).toHaveLength(1);
    expect(d[0].reason).toBe('opponentSubmitted');
    expect(d[0].userId).toBe(b); // teslim eden A — ona GİTMEZ
  });

  it('🔴 TUR AÇILINCA İKİSİNE BİRDEN', async () => {
    const id = await macKur();
    await submitTurn({ clashId: id, userId: a, moves: await hamle(id, a, 'A', 1) });
    yayinlar = [];
    await submitTurn({ clashId: id, userId: b, moves: await hamle(id, b, 'B', 1) });
    const d = durtuler();
    expect(d).toHaveLength(2);
    expect(d.every(x => x.reason === 'turnRevealed')).toBe(true);
    expect(new Set(d.map(x => x.userId))).toEqual(new Set([a, b]));
  });

  // ═══ EN AĞIR ÇİVİ ════════════════════════════════════════════════════
  it('🔴 SIFIR TAHTA VERİSİ: hiçbir dürtü kart/slot/güç taşımaz', async () => {
    const id = await macKur();
    yayinlar = [];
    // Bütün bir maç: her olay türü tetiklenir.
    for (let t = 1; t <= CLASH_TUR_SAYISI; t++) {
      await submitTurn({ clashId: id, userId: a, moves: await hamle(id, a, 'A', t) });
      if (t === 2) await raiseStake({ clashId: id, userId: a });
      await submitTurn({ clashId: id, userId: b, moves: await hamle(id, b, 'B', t) });
    }
    const d = durtuler();
    expect(d.length).toBeGreaterThan(5); // vakum koruması

    const anahtarlar = new Set(d.flatMap(x => Object.keys(x)));
    // ⚠ İZİN LİSTESİ — yasak listesi DEĞİL. Yasak listesi yazsaydım yarın
    // eklenen `power` alanı sessizce geçerdi ([[feedback_yokluk_iddiasi]]).
    expect([...anahtarlar].sort()).toEqual(
      ['clashId', 'reason', 'status', 'turn', 'userId'].sort(),
    );

    // Ve gövdenin HAM METNİNDE hiçbir kart anahtarı geçmemeli.
    const hamMetin = yayinlar.map(y => y.govde).join('|');
    for (const k of CLASH_HAVUZ) expect(hamMetin).not.toContain(k.key);
    expect(hamMetin).not.toContain('cardKey');
    expect(hamMetin).not.toContain('slot');
  });

  it('🔴 CIRCIR: dinleyici ile yayıncı AYNI kanal sabitini kullanır', () => {
    // ⚠ BU BİR KAYNAK ÇİVİSİDİR, davranış değil — ve neden olduğu yazılı:
    // "kanal adı değişir" mutasyonu YEŞİL kaldı, çünkü hem yayıncı hem test
    // aynı sabiti import ediyor. Gerçek risk TELİN KOPMASI: `wssOnline`
    // sabit yerine bir LİTERAL dinlerse yayın hiçbir yere gitmez ve hata
    // sessizdir — kanal "çalışıyor" görünür, hiçbir istemciye ulaşmaz.
    const wss = require('fs').readFileSync(
      require('path').join(__dirname, '../../src/sockets/wssOnline.ts'),
      'utf8',
    ) as string;
    expect(wss).toContain("import { CLASH_CHANNEL");
    // #466 sonrası abonelik `wsKanalinaAboneOl` yardımcısından geçer; yardımcı
    // gerçekten `subscriber.subscribe(kanal, dinleyici)` çağırmalı (#486).
    expect(wss).toMatch(/async function wsKanalinaAboneOl\([^)]*\)[^{]*\{[^}]*await subscriber\.subscribe\(kanal, dinleyici\)/);
    expect(wss).toMatch(/wsKanalinaAboneOl\(CLASH_CHANNEL,/);
    // Ve literalle abone olan bir satır GERİ GELMEMELİ (ne yardımcıyla ne çıplak).
    expect(wss).not.toMatch(/(?:subscriber\.subscribe|wsKanalinaAboneOl)\(\s*['"]clash:/);
  });

  it('🔴 EŞLEŞME DÜRTÜSÜ — kuyruktaki oyuncu yoklamak zorunda kalmaz', async () => {
    await prisma.clashQueue.deleteMany({});
    const puan = 0;
    await prisma.clashQueue.createMany({
      data: [
        { userId: a, points: puan },
        { userId: b, points: puan },
      ],
    });
    yayinlar = [];
    const kurulan = await matchmakeOnce();
    expect(kurulan.length).toBe(1); // vakum koruması: maç GERÇEKTEN kuruldu

    const d = durtuler();
    expect(d).toHaveLength(2);
    expect(d.every(x => x.reason === 'matched' && x.status === 'ACTIVE')).toBe(true);
    expect(new Set(d.map(x => x.userId))).toEqual(new Set([a, b]));
    expect(d.every(x => x.clashId === kurulan[0].clashId)).toBe(true);
  });

  it('🔴 COMMIT SONRASI: REDDEDİLEN teslim hiçbir dürtü üretmez', async () => {
    const id = await macKur();
    await submitTurn({ clashId: id, userId: a, moves: await hamle(id, a, 'A', 1) });
    yayinlar = [];
    // Aynı tur ikinci kez — servis reddeder.
    await expect(submitTurn({ clashId: id, userId: a, moves: [] })).rejects.toThrow();
    expect(durtuler()).toHaveLength(0);
  });

  it('🔴 BAHİS YÜKSELİNCE rakip haberdar olur — çekilme bedeli değişti', async () => {
    const id = await macKur();
    yayinlar = [];
    await raiseStake({ clashId: id, userId: a });
    const d = durtuler();
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ reason: 'raised', userId: b });
  });

  it('🔴 ÇEKİLME İKİSİNE BİRDEN — kazanan da bittiğini öğrenmeli', async () => {
    const id = await macKur();
    yayinlar = [];
    await retreat({ clashId: id, userId: a });
    const d = durtuler();
    expect(d).toHaveLength(2);
    expect(d.every(x => x.reason === 'completed' && x.status === 'COMPLETED')).toBe(true);
    expect(new Set(d.map(x => x.userId))).toEqual(new Set([a, b]));
  });
});
