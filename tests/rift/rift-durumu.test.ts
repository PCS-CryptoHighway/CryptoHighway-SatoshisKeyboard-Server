/**
 * RIFT DURUMU UCU (2026-08-28)
 *
 * ═══ BU DOSYANIN ÇİVİLEDİĞİ ÜÇ İDDİA ═════════════════════════════════════
 *
 * 1. 🔴 **İSTEMCİ HESAPLAMAZ, OKUR.** Direnç · kalan · sonraki anahtar
 *    derinliği sunucudan gelir. İstemcide `direnc()` tekrar yazılsaydı denge
 *    ayarlandığı gün ekran bir sayı gösterir, sunucu başka bir sayıyla hüküm
 *    verirdi ([[feedback_muhur_kapsami_tiptir]]).
 * 2. 🔴 **DERİNLİK KADRONUNDUR, KİŞİSEL DEĞİL.** Rift CO-OP: havuz TÜM aktif
 *    katılımcıların madenciliğidir. Kişisel katkı AYRI alan (`yourMined`).
 * 3. 🔴 **UYDURMA YOK.** Sonraki anahtar kalmadıysa `null` — 0 ya da uydurma
 *    bir derinlik değil.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { photonSeed } from '../photon/seed/photon.start';
import { getRiftState, getMyActiveRoom } from '../../src/features/photon/room/room.service';
import { direnc, ANAHTAR_DERINLIKLERI } from '../../src/features/photon/rift/rift.config';
import { derinlikHesapla } from '../../src/features/photon/rift/rift.engine';
import { MINE_COOLDOWN_MS } from '../../src/features/photon/room/room.config';

const ODA = 'rift-durum-odasi';
let a: string;
let b: string;

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await photonSeed();
  const us = await prisma.user.findMany({ take: 2, select: { id: true } });
  a = us[0].id;
  b = us[1].id;
}, 120000);

beforeEach(async () => {
  await prisma.participant.deleteMany({});
  await prisma.room.deleteMany({});
});

async function odaKur(aMined: number, bMined: number) {
  const g = await prisma.game.findFirstOrThrow({ select: { id: true } });
  await prisma.room.create({
    data: {
      photonRoomId: ODA, hostId: a, gameId: g.id, maxPlayers: 4,
      status: 'RUNNING', depth: 1,
    },
  });
  // ⚠ `actorNumber` oda başına BENZERSİZ — iki katılımcıya aynı numarayı
  // vermek şema kısıtını çiğner (test ilk yazımda tam bunu yaptı).
  let no = 1;
  for (const [uid, n] of [[a, aMined], [b, bMined]] as const) {
    await prisma.participant.create({
      data: { photonRoomId: ODA, userId: uid, status: 'ACTIVE', actorNumber: no++, comboCount: n },
    });
  }
}

describe('rift durumu ucu', () => {
  it('🔴 VAKUM: uç GERÇEKTEN durum döndürüyor', async () => {
    await odaKur(0, 0);
    const s = await getRiftState(ODA, a);
    expect(s.photonRoomId).toBe(ODA);
    expect(s.depth).toBeGreaterThan(0);
    expect(s.activePlayers).toBe(2);
  });

  it('🔴 DERİNLİK KADRONUN: havuz İKİ oyuncunun toplamı', async () => {
    // Tek başına yetmeyen, birlikte yeten bir miktar seç — motordan türet.
    const gereken = direnc(1);
    await odaKur(gereken - 1, 1); // tek başına yetmez, TOPLAM tam yeter
    const s = await getRiftState(ODA, a);
    expect(s.pooled).toBe(gereken);
    expect(s.depth).toBe(derinlikHesapla(gereken).derinlik);
    // Ve kişisel katkı AYRI — kadro ilerlemesiyle karıştırılmaz.
    expect(s.yourMined).toBe(gereken - 1);
    const sb = await getRiftState(ODA, b);
    expect(sb.yourMined).toBe(1);
    expect(sb.pooled).toBe(s.pooled); // havuz ikisinde de AYNI
  });

  it('🔴 DİRENÇ VE KALAN MOTORDAN — istemci formül taşımaz', async () => {
    // 🔴 TAHTA AYIRICI SEÇİLDİ. İlk yazımım 3 madencilikle koşuyordu ⇒ derinlik
    // 1'de kalıyordu ve `direnc(1)` zaten taban değere eşit; "direnci sabitle"
    // mutasyonu YEŞİL geçti (`feedback_mutasyon_yesil_kalirsa` · sebep 2:
    // iddia ayırt etmeyen bir noktayı ölçüyordu). Şimdi derinlik 1'den BÜYÜK.
    const birinciyiGec = direnc(1); // tam bir derinlik atlatır
    await odaKur(birinciyiGec, 0);
    const s = await getRiftState(ODA, a);
    const beklenen = derinlikHesapla(birinciyiGec);
    expect(beklenen.derinlik).toBeGreaterThan(1); // ① tahta gerçekten ayırıcı
    expect(s.depth).toBe(beklenen.derinlik);
    expect(s.remaining).toBe(beklenen.sonrakineKalan);
    expect(s.resistance).toBe(direnc(beklenen.derinlik));
    // ② Ve direnç TABAN değerden FARKLI — sabit bir sayı buradan geçemez.
    expect(s.resistance).not.toBe(direnc(1));
    // Bekleme süresi de sunucudan: istemci kendi sabitini TUTMAZ.
    expect(s.mineCooldownMs).toBe(MINE_COOLDOWN_MS);
  });

  it('🔴 SONRAKİ ANAHTAR MOTORUN TABLOSUNDAN — ve yoksa `null`', async () => {
    await odaKur(0, 0);
    const s = await getRiftState(ODA, a);
    const derinlikler = Object.keys(ANAHTAR_DERINLIKLERI).map(Number).sort((x, y) => x - y);
    expect(s.nextKeyDepth).toBe(derinlikler.find(d => d > s.depth) ?? null);
    expect(s.nextKeyDepth).not.toBe(0); // uydurma yok

    // Tüm anahtar derinliklerini geçmiş bir kadroda `null` olmalı.
    const enDerin = derinlikler[derinlikler.length - 1];
    let toplam = 0;
    for (let d = 1; d <= enDerin; d++) toplam += direnc(d);
    await prisma.participant.updateMany({ where: { photonRoomId: ODA }, data: { comboCount: toplam } });
    const s2 = await getRiftState(ODA, a);
    expect(s2.depth).toBeGreaterThan(enDerin);
    expect(s2.nextKeyDepth).toBeNull();
  });

  it('🔴 AYRILAN OYUNCU HAVUZA SAYILMAZ', async () => {
    await odaKur(5, 5);
    const once = await getRiftState(ODA, a);
    await prisma.participant.updateMany({
      where: { photonRoomId: ODA, userId: b },
      data: { status: 'LEFT' },
    });
    const sonra = await getRiftState(ODA, a);
    expect(sonra.pooled).toBe(once.pooled - 5);
    expect(sonra.activePlayers).toBe(1);
  });
});

/**
 * ÇAĞIRANIN AKTİF ODASI — çıkmazı kapatan uç (2026-08-28)
 *
 * 🔴 BAYRAK AÇILDIKTAN SONRA ÖLÇÜLDÜ: oyuncu rift açıp ekrandan çıkıyor, geri
 * döndüğünde ekran yine "RIFT AÇ" diyordu ve basınca **409** yiyordu. Kural
 * doğruydu, ÇIKIŞ yoktu.
 */
describe('çağıranın aktif odası', () => {
  it('🔴 VAKUM: aktif oda VARSA döner', async () => {
    await odaKur(0, 0);
    const oda = await getMyActiveRoom(a);
    expect(oda?.photonRoomId).toBe(ODA);
  });

  it('🔴 YOKSA `null` — 404 DEĞİL (odan yok bir hata değil, durum)', async () => {
    await prisma.participant.deleteMany({});
    await prisma.room.deleteMany({});
    await expect(getMyActiveRoom(a)).resolves.toBeNull();
  });

  it('🔴 KATILIMCI DA DÖNEBİLİR — rift CO-OP, davetli çıkmazda kalmaz', async () => {
    await odaKur(0, 0); // a ev sahibi, b katılımcı
    const odaB = await getMyActiveRoom(b);
    expect(odaB?.photonRoomId).toBe(ODA);
    expect(odaB?.hostId).toBe(a); // b ev sahibi değil ama odasını buluyor
  });

  it('🔴 AKTİFLİK TANIMI `createRoom` KAPISIYLA AYNI — iki kural ayrışamaz', async () => {
    await odaKur(0, 0);
    // Kapının aktif saydığı her durumda kurtarma ucu da odayı BULMALI.
    for (const durum of ['ACTIVE', 'RUNNING', 'SCORED'] as const) {
      await prisma.room.updateMany({ where: { photonRoomId: ODA }, data: { status: durum } });
      expect((await getMyActiveRoom(a))?.photonRoomId).toBe(ODA);
    }
    // Ve kapının aktif SAYMADIĞI durumlarda bulMAMALI.
    for (const durum of ['CANCELLED', 'FINISHED'] as const) {
      await prisma.room.updateMany({ where: { photonRoomId: ODA }, data: { status: durum } });
      expect(await getMyActiveRoom(a)).toBeNull();
    }
  });
});
