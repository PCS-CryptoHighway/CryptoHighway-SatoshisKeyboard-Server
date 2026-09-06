import request from 'supertest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { EARLY_USER_TOTAL_SLOTS } from '../../src/features/reward/early-user-reward.service';

/**
 * 🔴 SAHTE KITLIK NÖBETİ — /stats/user-count (18.14, 2026-09-06).
 *
 * ═══ KAPATTIĞI KUSUR ═════════════════════════════════════════════════════
 * Uç `prisma.user.count()` döndürüyor ve "ilk 10.000" kontenjanının kalanını
 * ondan çıkarıyordu. Ama kontenjanı TÜKETEN şey bir `User` satırı değil, bir
 * `EarlyUserReward` satırıdır. Prod'da ölçüldü: `User` 108 ↔ tüketilmiş
 * kontenjan 18 ⇒ uç *"9.892 yer kaldı"* derken gerçek 9.982'ydi.
 *
 * Şişme YAPISAL: ödül `if (!user?.email) return` ile korunuyor ⇒ MİSAFİR
 * hesap kontenjan tüketemez (prod'da 77 misafir vardı), bot sayılmaz,
 * Firebase karşılığı ölmüş satırlar sayılmaz.
 *
 * Bu bir "sayı hatası" değil bir KITLIK İDDİASIDIR (RN giriş ekranındaki
 * `EarlyBirdBanner` bundan besleniyor). Proje yasası: **sahte kıtlık yok.**
 */

const MISAFIR = 'kitlikMisafir0001';
const BOT = 'kitlikBot0001';
const ODULLU = 'kitlikOdullu0001';
const ODULSUZ = 'kitlikOdulsuz0001';

const kullanici = (id: string, ekstra: Record<string, unknown>) => ({
  id,
  username: id.toLowerCase(),
  name: id,
  identities: {},
  provider: 'password',
  platform: 'IOS' as const,
  avatarUrl: 'https://example.com/a.png',
  status: 'ACTIVE',
  ...ekstra,
});

beforeAll(async () => {
  await resetDatabase();
  await prisma.user.createMany({
    data: [
      // Misafir: ödül e-posta ister ⇒ kontenjan TÜKETEMEZ.
      kullanici(MISAFIR, { isGuest: true, email: null }),
      // Sistem botu: oyuncu değil.
      kullanici(BOT, { isBot: true, email: 'bot@cryptohighway.test' }),
      // Ödül almış gerçek oyuncu: kontenjanı TÜKETEN tek sınıf.
      kullanici(ODULLU, { email: 'odullu@cryptohighway.test' }),
      // Kayıtlı ama ödül almamış oyuncu (ör. kontenjan sonrası gelen).
      kullanici(ODULSUZ, { email: 'odulsuz@cryptohighway.test' }),
    ],
  });
  await prisma.earlyUserReward.create({ data: { userId: ODULLU, segment: 'GENERAL' } });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('/stats/user-count — kıtlık, TÜKETİLEN kontenjandan okunur', () => {
  it('🔴 VAKUM KORUMASI: kurulum gerçekten dolu (4 kullanıcı, 1 ödül)', async () => {
    // Bu olmadan aşağıdaki her iddia "0 = 0" diye yeşil kalabilirdi.
    expect(await prisma.user.count()).toBe(4);
    expect(await prisma.earlyUserReward.count()).toBe(1);
  });

  it('count = TÜKETİLEN kontenjan (4 kullanıcı var ama 1 slot gitti)', async () => {
    const r = await request(app).get('/stats/user-count');
    expect(r.status).toBe(200);
    expect(r.body.data.count).toBe(1);
    // Kusurun kendisi: 4 dönseydi misafir+bot+ödülsüz kontenjan yemiş sayılırdı.
    expect(r.body.data.count).not.toBe(4);
  });

  it('remaining GERÇEK kalan — kontenjan sabitinden türer', async () => {
    const r = await request(app).get('/stats/user-count');
    expect(r.body.data.limit).toBe(EARLY_USER_TOTAL_SLOTS);
    expect(r.body.data.remaining).toBe(EARLY_USER_TOTAL_SLOTS - 1);
    expect(r.body.data.isEarlyBirdActive).toBe(true);
  });

  it('eski sayı GİZLENMEDİ — `totalUsers` ayrı alanda durur', async () => {
    const r = await request(app).get('/stats/user-count');
    expect(r.body.data.totalUsers).toBe(4);
    // Ve iki sayı KARIŞTIRILMAZ.
    expect(r.body.data.totalUsers).not.toBe(r.body.data.count);
  });

  it('🔴 MİSAFİR EKLEMEK kıtlığı ARTIRMAZ — sahte aciliyet üretilemez', async () => {
    const once = await request(app).get('/stats/user-count');
    await prisma.user.create({
      data: kullanici('kitlikMisafir0002', { isGuest: true, email: null }),
    });
    const sonra = await request(app).get('/stats/user-count');
    expect(sonra.body.data.count).toBe(once.body.data.count);
    expect(sonra.body.data.remaining).toBe(once.body.data.remaining);
    // Ama görünmez de olmaz: toplam kullanıcı arttı.
    expect(sonra.body.data.totalUsers).toBe(once.body.data.totalUsers + 1);
    await prisma.user.delete({ where: { id: 'kitlikMisafir0002' } });
  });

  it('ÖDÜL VERİLİNCE kıtlık gerçekten azalır (sayaç ölü değil)', async () => {
    const once = await request(app).get('/stats/user-count');
    await prisma.earlyUserReward.create({ data: { userId: ODULSUZ, segment: 'PREREG' } });
    const sonra = await request(app).get('/stats/user-count');
    expect(sonra.body.data.count).toBe(once.body.data.count + 1);
    expect(sonra.body.data.remaining).toBe(once.body.data.remaining - 1);
    await prisma.earlyUserReward.delete({ where: { userId: ODULSUZ } });
  });
});

describe('🔴 KONTENJAN SABİTİ TEK YERDE (yapısal)', () => {
  const src = readFileSync(
    resolve(__dirname, '../../src/features/statistics/statistics.public.route.ts'),
    'utf8',
  )
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter(l => !l.trim().startsWith('*') && !l.trim().startsWith('//'))
    .join('\n');

  it('uç kendi 10.000\'ini TANIMLAMAZ — kapının sabitinden okur', () => {
    // VAKUM: dosya gerçekten bu ucu taşıyor mu.
    expect(src).toContain('/user-count');
    expect(src).toContain('EARLY_USER_TOTAL_SLOTS');
    // Yasanın ikinci bir kopyası olamaz.
    expect(/\b10[_ ]?000\b/.test(src)).toBe(false);
  });

  it('`count` KULLANICI sayısından türetilmez', () => {
    expect(src).toContain('getEarlyUserSlotsUsed()');
    expect(/const\s+count\s*=\s*await\s+getUserCount\(\)/.test(src)).toBe(false);
  });
});
