import fs from 'fs';
import path from 'path';
import request from 'supertest';
import prisma from '../../src/core/config/db';
import app from '../../src/app';
import { resetDatabase } from '../utils/resetDatabase';
import { createMockIdToken } from '../../src/test-support/firebase-auth.mock';
import {
  REKOR_ANAHTARLARI,
  rekorlariOku,
  yuksekSuIsaretiYaz,
} from '../../src/features/user/user-record.service';
import { handleLeaderboardJob } from '../../src/features/leaderboard/leaderboard.handler';

/**
 * KULLANICI REKOR DEFTERİ — 20.46 (2026-09-06).
 *
 * Oyuncunun tüm-zamanlar rekoru YALNIZ telefonda duruyordu: telefon değişince,
 * uygulama silinip kurulunca, ikinci cihazdan girilince KAYBOLUYORDU. Zorluk
 * mülkiyet kanıtıdır — mülk taşınabilmelidir.
 *
 * Çivilenen üç kural:
 *   1. YALNIZ YÜKSELİR (`GREATEST`) — rekor düşmez, eşzamanlı iki koşu
 *      birbirini EZMEZ (20.38 WATCH yarışının aynı sınıfı).
 *   2. ANAHTAR KÜMESİ KAPALI — defter genel amaçlı çöplük değildir.
 *   3. `source` ayrımı korunur: `server` (koşunun ölçümü) ↔ `client`
 *      (20.46 öncesi taşıma). "Kaçı gerçekten ölçüldü" sayılabilsin.
 *
 * MUTASYON: `GREATEST` → `EXCLUDED."value"` ⇒ test 2 kırmızı ·
 * kapalı küme kontrolü sökülür ⇒ test 4 kırmızı ·
 * `source` CASE'i sökülür ⇒ test 5 kırmızı ·
 * `seed` ucu `client` yerine `server` damgalar ⇒ test 7 kırmızı.
 */

const EK = `rek${Date.now()}`;
const UID = `${EK}-u`;
const EMAIL = `${UID}@t.local`;
const COMBO = 'lfa.peakCombo';

beforeAll(async () => {
  await resetDatabase();
  await prisma.user.create({
    data: {
      id: UID,
      email: EMAIL,
      username: UID.slice(0, 20),
      identities: {},
      provider: 'password',
      platform: 'ios',
      status: 'ACTIVE',
    } as never,
  });
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('rekor defteri — monotonik, kapalı küme, kaynak ayrımı', () => {
  it('🔴 VAKUM: kullanıcı var, defteri boş, anahtar kümesi dolu', async () => {
    expect(await prisma.user.count({ where: { id: UID } })).toBe(1);
    expect(await rekorlariOku(UID)).toEqual({});
    expect(REKOR_ANAHTARLARI.length).toBeGreaterThan(0);
  });

  it('🔴 YALNIZ YÜKSELİR: 100 → 50 (değişmez) → 150 (yükselir)', async () => {
    expect(await yuksekSuIsaretiYaz(UID, COMBO, '100')).toBe('100');
    // Daha düşük değer rekoru DÜŞÜREMEZ — dönüş null, defter 100'de kalır.
    expect(await yuksekSuIsaretiYaz(UID, COMBO, '50')).toBeNull();
    expect((await rekorlariOku(UID))[COMBO]).toBe('100');
    expect(await yuksekSuIsaretiYaz(UID, COMBO, '150')).toBe('150');
    expect((await rekorlariOku(UID))[COMBO]).toBe('150');
  });

  it('🔴 BÜYÜK SAYI: 51 MİLYAR Int4 sınırını aşar ama defter taşımaz', async () => {
    // `LfaLeaderboard.bestScore` bu değeri 2147483647'ye KIRPIYOR; defter kırpmaz.
    const dev = '51000000000';
    expect(await yuksekSuIsaretiYaz(UID, COMBO, dev)).toBe(dev);
    expect((await rekorlariOku(UID))[COMBO]).toBe(dev);
  });

  it('🔴 KAPALI KÜME + geçersiz değer reddedilir', async () => {
    await expect(yuksekSuIsaretiYaz(UID, 'lfa.uydurmaAnahtar', '5')).rejects.toThrow(
      /REKOR_ANAHTARI_GECERSIZ/,
    );
    await expect(yuksekSuIsaretiYaz(UID, COMBO, '-5')).rejects.toThrow(/REKOR_DEGERI_GECERSIZ/);
    await expect(yuksekSuIsaretiYaz(UID, COMBO, '1.5')).rejects.toThrow(/REKOR_DEGERI_GECERSIZ/);
    // Sıfır bir rekor değildir (satır açmaz).
    expect(await yuksekSuIsaretiYaz(UID, 'lfa.bestScore', '0')).toBeNull();
    expect((await rekorlariOku(UID))['lfa.bestScore']).toBeUndefined();
  });

  it('🔴 KAYNAK AYRIMI: düşük `client` yazımı `server` damgasını EZMEZ', async () => {
    await yuksekSuIsaretiYaz(UID, 'lfa.bestScore', '900', 'server');
    await yuksekSuIsaretiYaz(UID, 'lfa.bestScore', '100', 'client'); // düşük → hiçbir şey
    const s1 = await prisma.userRecord.findFirst({ where: { userId: UID, key: 'lfa.bestScore' } });
    expect({ deger: s1?.value.toFixed(0), kaynak: s1?.source }).toEqual({
      deger: '900',
      kaynak: 'server',
    });
    // Yüksek `client` yazımı hem değeri hem damgayı günceller.
    await yuksekSuIsaretiYaz(UID, 'lfa.bestScore', '1200', 'client');
    const s2 = await prisma.userRecord.findFirst({ where: { userId: UID, key: 'lfa.bestScore' } });
    expect({ deger: s2?.value.toFixed(0), kaynak: s2?.source }).toEqual({
      deger: '1200',
      kaynak: 'client',
    });
  });

  it('🔴 EŞZAMANLI yazımda kayıp yok: paralel 5 yazımın en büyüğü kalır', async () => {
    const degerler = ['7000', '9000', '8000', '9500', '8500'];
    await Promise.all(degerler.map(d => yuksekSuIsaretiYaz(UID, 'lfa.bestScore', d, 'server')));
    // Oku-değiştir-yaz olsaydı son yazan kazanır ve 9500 kaybolabilirdi.
    expect((await rekorlariOku(UID))['lfa.bestScore']).toBe('9500');
  });

  it('🔴 UÇLAR: GET okur · POST seed yalnız yükseltir, kapalı kümeyi süzer, `client` damgalar', async () => {
    const jeton = `Bearer ${createMockIdToken(UID, EMAIL, true)}`;

    const get1 = await request(app).get('/users/me/records').set('Authorization', jeton);
    expect(get1.status).toBe(200);
    expect(get1.body.records[COMBO]).toBe('51000000000');

    const seed = await request(app)
      .post('/users/me/records/seed')
      .set('Authorization', jeton)
      .send({
        [COMBO]: '99',                    // düşük → yazılmaz
        'lfa.bestScore': '99999',         // yüksek → yazılır
        'uydurma.anahtar': '123456789',   // kapalı küme dışı → SÜZÜLÜR
      });
    expect(seed.status).toBe(200);
    expect(seed.body.yazilan).toEqual({ 'lfa.bestScore': '99999' });
    expect(seed.body.records[COMBO]).toBe('51000000000');
    expect(seed.body.records['uydurma.anahtar']).toBeUndefined();

    const satir = await prisma.userRecord.findFirst({
      where: { userId: UID, key: 'lfa.bestScore' },
    });
    expect(satir?.source).toBe('client');

    // Kimliksiz istek defteri göremez.
    const yetkisiz = await request(app).get('/users/me/records');
    expect(yetkisiz.status).toBe(401);
  }, 60000);

  it('🔴 KABLOLAMA: LFA sıralama işi rekor defterine YAZAR (combo + skor)', async () => {
    // Koşu sonu yolu: `lfa.socket.ts` bayraklanmamış koşuda bu işi kuyruğa koyar.
    // Dönem tahtaları sıfırlanır; defter kalır — bu testin çivilediği şey o.
    await handleLeaderboardJob({
      kind: 'LFA',
      userId: UID,
      score: 123456,
      mr: 12.5,
      scoredAt: new Date().toISOString(),
      peakCombo: '99000000000',
    });
    const rekorlar = await rekorlariOku(UID);
    expect(rekorlar[COMBO]).toBe('99000000000');
    expect(rekorlar['lfa.bestScore']).toBe('123456');

    // Daha DÜŞÜK bir koşu rekoru düşürmez (dönem tahtası düşebilir, defter düşmez).
    await handleLeaderboardJob({
      kind: 'LFA',
      userId: UID,
      score: 5,
      mr: 1,
      scoredAt: new Date().toISOString(),
      peakCombo: '7',
    });
    const sonra = await rekorlariOku(UID);
    expect({ combo: sonra[COMBO], skor: sonra['lfa.bestScore'] }).toEqual({
      combo: '99000000000',
      skor: '123456',
    });
  }, 60000);

  it('🔴 YAPISAL: koşu sonu yolu zirveyi işe GERÇEKTEN koyuyor (soket testle kapsanmıyor)', () => {
    // Bu bir metin nöbeti: WS koşu-sonu yolu bu süitte çalıştırılamıyor
    // (gerçek soket oturumu ister). Kablolamayı çivileyen tek kapı bu —
    // kaldırılırsa defter sessizce boş kalırdı ve hiçbir test kırılmazdı.
    const kaynak = fs.readFileSync(
      path.join(process.cwd(), 'src/features/lfa/lfa.socket.ts'),
      'utf-8',
    );
    const yorumsuz = kaynak.replace(/^\s*\/\/.*$/gm, '');
    // VAKUM: iş gerçekten burada kuyruğa giriyor (desen tutmazsa boş yeşil olurdu).
    expect(yorumsuz).toContain("leaderboardQueue.add('lfa-score'");
    expect(yorumsuz).toContain('peakCombo: finalState.peak_combo');
  });
});
