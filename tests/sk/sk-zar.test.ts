/**
 * SK ZAR — commit-reveal zar, GERÇEK kayıtta (M2 · S2-a, 2026-09-28)
 * `M2-MIMARI-NOTU.md` §3.3 · §7.2: "`verifyRoll` gerçek log'da".
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  Z1 — İlk atış: açık tohum ve oyuncu tohumu doğar; nonce 0; hash =
 *       sha256(serverSeed); açık tohumun sırrı yüzeye (atisDTO/tohumDurumu)
 *       SIZMAZ.
 *  Z2 — Rotasyon: 20. atıştan sonra tohum açığa çıkar, yenisi açılır; her an
 *       TEK açık tohum; 21. atış yeni tohumda nonce 0.
 *  Z3 — `verifyRoll` DB'deki SkRoll + açığa çıkmış SkSeed satırlarında: hepsi
 *       true. MUTASYON: bps ±1 · başka clientSeed · başka nonce → false.
 *  Z4 — Oyuncu tohumu değişince açık tohum zorla açığa çıkar; geçersiz
 *       tohum 400 INVALID_CLIENT_SEED ve hiçbir şey yazılmaz.
 *  Z5 — Yarış: aynı oyuncunun eşzamanlı atışları ardışık, tekil nonce alır;
 *       20 sınırını birlikte aşsalar da tek açık tohum kalır.
 *  Z6 — `acikTohumlar`: açığa çıkanlar sırrıyla, açık olan yalnız hash'le.
 */
import { SkRollPurpose } from '@prisma/client';

import prisma from '../../src/core/config/db';
import { verifyRoll } from '../../src/features/sk-klavye/dice.rules';
import { sha256Hex } from '../../src/features/sk-cekirdek/sha256.rules';
import {
  TOHUM_DONUS,
  acikTohumlar,
  atisDTO,
  istemciTohumunuDegistir,
  tohumDurumu,
  zarAt,
} from '../../src/features/sk-zar/zar.service';
import { resetDatabase } from '../utils/resetDatabase';

const A = 'sk_zar_user_a_000000000000001';
const B = 'sk_zar_user_b_000000000000001';
const C = 'sk_zar_user_c_000000000000001';

async function kullanici(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.slice(0, 20),
      email: `${id}@test.local`,
      identities: { email: [`${id}@test.local`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
      birthDate: new Date('1990-01-01'),
    },
  });
}

const at = (uid: string, refId?: string) =>
  prisma.$transaction((tx) => zarAt(tx, uid, { purpose: SkRollPurpose.FORGE, refId }));

async function acikSayisi(uid: string) {
  return prisma.skSeed.count({ where: { userId: uid, revealedAt: null } });
}

beforeAll(async () => {
  await resetDatabase();
  for (const id of [A, B, C]) await kullanici(id);
}, 120_000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('SK zar (commit-reveal)', () => {
  it('Z1 · ilk atış: tohumlar doğar, nonce 0, sır sızmaz', async () => {
    expect(TOHUM_DONUS).toBe(20);
    const a = await at(A, 'strike-1');
    expect(a.nonce).toBe(0);
    expect(a.rotated).toBe(false);
    expect(a.clientSeed).toMatch(/^[0-9a-f]{16}$/);
    expect(a.bps).toBeGreaterThanOrEqual(0);
    expect(a.bps).toBeLessThan(10_000);

    const tohum = await prisma.skSeed.findUniqueOrThrow({ where: { id: a.seedId } });
    expect(tohum.hash).toBe(sha256Hex(tohum.serverSeed));
    expect(tohum.hash).toBe(a.seedHash);
    expect(tohum.revealedAt).toBeNull();
    const cuzdan = await prisma.skWallet.findUniqueOrThrow({ where: { userId: A } });
    expect(cuzdan.clientSeed).toBe(a.clientSeed);
    expect(cuzdan.connectedAt).toBeNull(); // zar bağlanma yazmaz

    const roll = await prisma.skRoll.findUniqueOrThrow({ where: { id: a.rollId } });
    expect(roll).toMatchObject({ nonce: 0, bps: a.bps, purpose: 'FORGE', refId: 'strike-1' });
    // sır sızmaz: ne atış DTO'su ne yüzey durumu açık tohumun serverSeed'ini taşır
    expect(atisDTO(roll, tohum).serverSeed).toBeNull();
    const d = await tohumDurumu(A);
    expect(JSON.stringify(d)).not.toContain(tohum.serverSeed);
    expect(d.seed).toEqual({ hash: tohum.hash, nonceCount: 1, rotateAt: 20 });
  });

  it('Z2 · 20. atıştan sonra tohum döner, tek açık tohum', async () => {
    const ilk = await prisma.skSeed.findFirstOrThrow({ where: { userId: A, revealedAt: null } });
    let son;
    for (let i = 1; i < TOHUM_DONUS; i++) {
      son = await at(A);
      expect(son.nonce).toBe(i);
      expect(await acikSayisi(A)).toBe(1);
    }
    expect(son!.rotated).toBe(true);
    expect(son!.nextSeedHash).not.toBe(ilk.hash);
    const eski = await prisma.skSeed.findUniqueOrThrow({ where: { id: ilk.id } });
    expect(eski.revealedAt).not.toBeNull();
    expect(eski.nonceCount).toBe(20);
    expect(await prisma.skRoll.count({ where: { seedId: ilk.id } })).toBe(20);

    const yirmibir = await at(A);
    expect(yirmibir.seedId).not.toBe(ilk.id);
    expect(yirmibir.nonce).toBe(0);
    expect(yirmibir.seedHash).toBe(son!.nextSeedHash);
    expect(await acikSayisi(A)).toBe(1);
  });

  it('Z3 · verifyRoll gerçek log\'da: hepsi true; mutasyon false', async () => {
    const satirlar = await prisma.skRoll.findMany({
      where: { userId: A, seed: { revealedAt: { not: null } } },
      include: { seed: true },
      orderBy: { nonce: 'asc' },
    });
    expect(satirlar.length).toBe(20); // vakum: gerçekten kayıt var
    for (const r of satirlar) {
      const girdi = { serverSeed: r.seed.serverSeed, hash: r.seed.hash, clientSeed: r.clientSeed, nonce: r.nonce, bps: r.bps };
      expect(verifyRoll(girdi)).toBe(true);
      expect(verifyRoll({ ...girdi, bps: (r.bps + 1) % 10_000 })).toBe(false);
      expect(verifyRoll({ ...girdi, bps: (r.bps + 9_999) % 10_000 })).toBe(false);
      expect(verifyRoll({ ...girdi, clientSeed: r.clientSeed + '0' })).toBe(false);
      expect(verifyRoll({ ...girdi, hash: sha256Hex('x') })).toBe(false);
    }
    // aynı sırla farklı nonce aynı bps'i tekrar etmez (en az bir fark: sabit zar yok)
    expect(new Set(satirlar.map((r) => r.bps)).size).toBeGreaterThan(1);
    // açığa çıkmış tohumun atışı DTO'da sırrı taşır
    expect(atisDTO(satirlar[0], satirlar[0].seed).serverSeed).toBe(satirlar[0].seed.serverSeed);
  });

  it('Z4 · oyuncu tohumu değişince tohum zorla döner; geçersizi 400', async () => {
    const once = await prisma.skSeed.findFirstOrThrow({ where: { userId: A, revealedAt: null } });
    const cuzdanOnce = await prisma.skWallet.findUniqueOrThrow({ where: { userId: A } });
    await expect(istemciTohumunuDegistir(A, 'xyz')).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_CLIENT_SEED' });
    await expect(istemciTohumunuDegistir(A, 'abc1234')).rejects.toMatchObject({ code: 'INVALID_CLIENT_SEED' }); // 7 hane
    expect((await prisma.skWallet.findUniqueOrThrow({ where: { userId: A } })).clientSeed).toBe(cuzdanOnce.clientSeed);
    expect(await prisma.skSeed.count({ where: { userId: A, revealedAt: null, id: once.id } })).toBe(1);

    const r = await istemciTohumunuDegistir(A, 'DEADBEEF00');
    expect(r.clientSeed).toBe('deadbeef00');
    expect(r.revealed?.id).toBe(once.id);
    expect(r.revealed?.serverSeed).toBe(once.serverSeed);
    expect(r.seed.hash).not.toBe(once.hash);
    expect(await acikSayisi(A)).toBe(1);
    const sonraki = await at(A);
    expect(sonraki.clientSeed).toBe('deadbeef00');
    expect(sonraki.nonce).toBe(0);
    expect(sonraki.seedHash).toBe(r.seed.hash);
  });

  it('Z5 · yarış: eşzamanlı atışlar tekil ardışık nonce, 20 sınırında tek açık tohum', async () => {
    const ilk = await Promise.all(Array.from({ length: 8 }, () => at(B)));
    expect(ilk.map((x) => x.nonce).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(new Set(ilk.map((x) => x.seedId)).size).toBe(1);

    // 15 → toplam 23: sınırı yarış içinde aşar
    const ikinci = await Promise.all(Array.from({ length: 15 }, () => at(B)));
    expect(ikinci.filter((x) => x.rotated).length).toBe(1);
    expect(await acikSayisi(B)).toBe(1);
    const tohumlar = await prisma.skSeed.findMany({ where: { userId: B }, include: { _count: { select: { rolls: true } } } });
    expect(tohumlar.length).toBe(2);
    for (const t of tohumlar) expect(t._count.rolls).toBe(t.nonceCount);
    expect(tohumlar.map((t) => t._count.rolls).sort((a, b) => a - b)).toEqual([3, 20]);
  });

  it('Z6 · açığa çıkmış tohumlar sırrıyla, açık tohum yalnız hash', async () => {
    await at(C);
    const bos = await acikTohumlar(C);
    expect(bos.revealed).toEqual([]);
    expect(bos.active).toMatchObject({ nonceCount: 1, rotateAt: 20 });
    expect(Object.keys(bos.active!)).toEqual(['hash', 'nonceCount', 'rotateAt']);

    const a = await acikTohumlar(A);
    expect(a.revealed.length).toBe(2); // Z2 dönüşü + Z4 zorla dönüş
    for (const t of a.revealed) expect(sha256Hex(t.serverSeed)).toBe(t.hash);
    const acik = await prisma.skSeed.findFirstOrThrow({ where: { userId: A, revealedAt: null } });
    expect(JSON.stringify(a)).not.toContain(acik.serverSeed);
  });
});
