/**
 * K-11 · SOHBET KANALI YETKİ KAPISI — IDOR (KUŞAK 0.4, 2026-08-29)
 *
 * ═══ RAPOR 08 §K-11 ÜÇ MADDE SAYIYORDU — ÖLÇÜM İKİSİNİ AÇIK BULDU ═══════
 *  (1) `chat:subscribe` ham `dm:` anahtarı kabul ediyor → BAYAT. Ölçüldü:
 *      `kanalListesiCoz` `dm:` önekini zaten reddediyor ve anahtarı SUNUCU
 *      kuruyor (`dmPeers` + `dmKey`). O yarı kapanmış.
 *  (2) `GET /chat/history?channel=party:<roomId>` üyelik denetlemiyor → AÇIK.
 *  (3) WS `handleChatHistory` üyelik denetlemiyor → AÇIK.
 *  (+) Ve raporun saymadığı DÖRDÜNCÜSÜ: `chat:subscribe` `party:<roomId>`
 *      için de denetim yoktu — CANLI akış, geçmişten AYRI bir yoldur.
 *
 * ═══ KUSURUN ŞEKLİ: KURAL BİR YERDE ÇİVİLİ, İKİZLERİNDE DEĞİL ═══════════
 * `partiUyesiMi` ZATEN VARDI — ama `chat.socket.ts` içinde PRIVATE ve yalnız
 * GÖNDERİM yolunda. Yani bir yabancı party'ye mesaj YAZAMIYOR ama geçmişini
 * OKUYABİLİYORDU. Gizlilik açısından okuma en az yazma kadar ağırdır.
 *
 * ⇒ Kural, okumanın GEÇTİĞİ yere çakıldı: `listMessages`'ın içine. Böylece
 * HTTP, WS ve yarın eklenecek her okuma yolu onu MİRAS ALIR
 * ([[feedback_muhur_kapsami_tiptir]]).
 */
import prisma from '../../src/core/config/db';
import {
  dmKey,
  kanalOkumaYetkisi,
  listMessages,
  sendMessage,
} from '../../src/features/chat/chat.service';
import { HttpError } from '../../src/core/types/error';
import { resetDatabase } from '../utils/resetDatabase';

const EK = `chat${Date.now()}`;
let uye = '';
let yabanci = '';
let peer = '';
const ODA = `${EK}_room`;

async function mkUser(tag: string): Promise<string> {
  const id = `${EK}${tag}`.slice(0, 40);
  await prisma.user.create({
    data: {
      id,
      email: `${id}@t.local`,
      username: id,
      identities: {},
      provider: 'password',
      platform: 'ios',
      status: 'ACTIVE',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
  return id;
}

beforeAll(async () => {
  await resetDatabase();
  uye = await mkUser('uye');
  yabanci = await mkUser('yab');
  peer = await mkUser('peer');

  // `Participant.photonRoomId` FK'lı — gerçek bir Room (ve Game) gerekir.
  const game = await prisma.game.create({
    data: {
      name: `G${EK}`,
      description: 'test',
      status: 'ACTIVE',
      icon: '',
      gameCode: `gc${EK}`.slice(0, 40),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
  await prisma.room.create({
    data: { hostId: uye, gameId: game.id, photonRoomId: ODA, status: 'ACTIVE' },
  });

  // Yalnız `uye` odanın AKTİF katılımcısı.
  await prisma.participant.create({
    data: { photonRoomId: ODA, actorNumber: 1, userId: uye, status: 'ACTIVE' },
  });

  // Partide ve DM'de birer mesaj — okunacak bir şey OLMALI, yoksa "403"
  // ile "zaten boştu" aynı şekle sahip olurdu.
  await sendMessage({ senderId: uye, channel: { kind: 'party', roomId: ODA }, body: 'parti sırrı' });
  await prisma.chatMessage.create({
    data: { channel: dmKey(uye, peer), senderId: uye, body: 'özel mesaj' },
  });
  await sendMessage({ senderId: uye, channel: { kind: 'world' }, body: 'herkese' });
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('K-11 · saf yetki fonksiyonu — kanal adı bir YETKİ DEĞİLDİR', () => {
  it('🔴 VAKUM KORUMASI: üye GERÇEKTEN yetkili (yoksa "hepsi red" anlamsız olurdu)', async () => {
    expect(await kanalOkumaYetkisi(uye, `party:${ODA}`)).toBe(true);
    expect(await kanalOkumaYetkisi(uye, dmKey(uye, peer))).toBe(true);
    expect(await kanalOkumaYetkisi(yabanci, 'world')).toBe(true);
  });

  it('üye OLMAYAN party kanalına yetkisiz', async () => {
    expect(await kanalOkumaYetkisi(yabanci, `party:${ODA}`)).toBe(false);
  });

  it('TARAF OLMAYAN DM kanalına yetkisiz', async () => {
    expect(await kanalOkumaYetkisi(yabanci, dmKey(uye, peer))).toBe(false);
  });

  it.each([
    ['party:', 'boş roomId'],
    ['dm:', 'boş taraf listesi'],
    ['', 'boş kanal'],
    ['admin', 'uydurulmuş kanal'],
    ['world2', 'dünyaya BENZEYEN kanal'],
    ['PARTY:' + ODA, 'büyük harf — önek eşleşmez'],
  ])('FAIL-CLOSED: bilinmeyen kanal yetki DOĞURMAZ — "%s" (%s)', async (kanal, _n) => {
    expect(await kanalOkumaYetkisi(uye, kanal)).toBe(false);
  });
});

describe('K-11 · okuma yolu — kapı `listMessages`in İÇİNDE', () => {
  const oku = (viewerId: string, channel: string) => listMessages({ viewerId, channel });

  it('🔴 VAKUM: üye parti geçmişini GERÇEKTEN okuyor', async () => {
    const m = await oku(uye, `party:${ODA}`);
    expect(m.length).toBeGreaterThan(0);
    expect(m[0].body).toContain('parti');
  });

  it('🔴 üye OLMAYAN parti geçmişi → 403 (brief kriteri)', async () => {
    await expect(oku(yabanci, `party:${ODA}`)).rejects.toMatchObject({
      statusCode: 403,
      code: 'CHAT_FORBIDDEN',
    });
  });

  it('🔴 yabancı DM geçmişi → 403', async () => {
    await expect(oku(yabanci, dmKey(uye, peer))).rejects.toMatchObject({ statusCode: 403 });
  });

  it('world herkese açık kalır — kapı fazla kapatmıyor', async () => {
    const m = await oku(yabanci, 'world');
    expect(m.length).toBeGreaterThan(0);
  });

  it('DM tarafları KENDİ sohbetlerini okur (iki yönde de)', async () => {
    expect((await oku(uye, dmKey(uye, peer))).length).toBeGreaterThan(0);
    expect((await oku(peer, dmKey(uye, peer))).length).toBeGreaterThan(0);
  });

  it('403 bir HttpError\'dır — controller onu 500\'e çevirmez', async () => {
    await expect(oku(yabanci, `party:${ODA}`)).rejects.toBeInstanceOf(HttpError);
  });
});

describe('K-11 · KURAL TEK KAYNAKTA — kopya geri gelemez', () => {
  // Kuralın GEÇTİĞİ iki yüzey. Biri servise devretmezse kusur geri doğar.
  const TASIYAN_DOSYALAR = [
    'src/features/chat/chat.socket.ts',
    'src/sockets/wssOnline.ts',
  ];

  /** Yorumları düş — kusuru ANLATAN yorum onu geri getirmiş sayılmasın. */
  function yalnizKod(mutlakYol: string): string {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const fs = require('fs');
    return fs
      .readFileSync(mutlakYol, 'utf-8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map((l: string) => (l.trimStart().startsWith('//') ? '' : l))
      .join('\n');
  }

  it('`partiUyesiMi` chat.service\'ten ihraç ediliyor', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const svc = require('../../src/features/chat/chat.service');
    expect(typeof svc.partiUyesiMi).toBe('function');
    expect(typeof svc.kanalOkumaYetkisi).toBe('function');
  });

  it.each(TASIYAN_DOSYALAR)('%s kuralı KENDİ yazmıyor — serviste okuyor', dosya => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const path = require('path');
    const kod = yalnizKod(path.join(process.cwd(), dosya));

    expect({
      // (a) AD kopyası — `async function partiUyesiMi…`
      adKopyasi: /async\s+function\s+partiUyesiMi/.test(kod),
      // (b) 🔴 ŞEKİL kopyası — ad değişse de yakalanır. Kusur ikinci kez
      //     doğarsa muhtemelen BAŞKA bir adla doğar; adı kovalayan nöbet onu
      //     kaçırırdı ([[feedback_hatirlamak_mekanizma_degil]]).
      sekilKopyasi: /prisma\.participant\.count/.test(kod),
      // (c) Ve gerçekten devrediyor mu — "yok" ile "hiç kullanmıyor" ayrı şey.
      serviseDevrediyor: /partiUyesiMi/.test(kod),
      neden:
        'Aynı kuralın iki kopyası bir gün ayrışır ve biri sessizce açık kalır — ' +
        'bu kusur tam olarak öyle doğdu (gönderim korunuyordu, okuma açıktı).',
    }).toMatchObject({ adKopyasi: false, sekilKopyasi: false, serviseDevrediyor: true });
  });
});
