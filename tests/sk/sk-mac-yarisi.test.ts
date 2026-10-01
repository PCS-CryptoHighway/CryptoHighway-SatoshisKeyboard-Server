/**
 * Maç bitişi ↔ terminal emri YARIŞI (onarım 2026-09-30; DURUM "Açık/devir": terminal `matchId` yarışı)
 *
 * Kusur: `pozisyonAc` maçın durumunu (`macBaglami`) transaction DIŞINDA
 * okuyordu; bitiş yolları açıkları kapatıp SONRA sonucu yazıyordu. Bitişle
 * aynı anda gelen emir bitmiş maça (DONE seans / düello, elenmiş koltuk)
 * "hayalet" pozisyon açabiliyordu: sonuç ve ödeme o pozisyonu görmüyor,
 * satır AÇIK kalıyordu.
 *
 * Onarım: açılış maç satırını `FOR SHARE` kilitleyip durumu kilidin altında
 * yeniden okur (`macKilidi`, bitmişse 409 `MATCH_OVER`); bitişin sonuç
 * transaction'ı aynı satırı `FOR UPDATE` alır ve kilidin altında açık kalmışsa
 * sonucu yazmaz, açıkları yeniden kapatıp dener (`kapatVeYaz`).
 *
 * ═══ NE ÖLÇER (iki istek paralel, sıra DETERMİNİSTİK: enjekte kapılar) ═══
 *  Y1 — ODAK, sıra "emir kapıyı geçti → bitiş tamamlandı → emir yazar":
 *       emir 409 MATCH_OVER, seansa satır eklenmez, para değişmez.
 *  Y2 — ODAK, sıra "bitiş açıkları kapattı → emir açıldı → bitiş yazar":
 *       bitiş yeni açığı da kapatır; AÇIK satır 0; sonuç + ödeme onu sayar.
 *  Y3 — ODAK, "bitiş defteri okudu → emir açıldı VE kapandı → bitiş yazar":
 *       işlem sayısı ve nakit defterle birebir (kaçan kapanış yok).
 *  Y4 — ODAK vade bitişi (worker yolu), Y2 sırası. equity < 1 $ bitişi
 *       vade kararından sonra AYNI `odakBitir` kodundan geçer (ayrı yol yok).
 *  Y5 — DÜELLO pes etme, Y1 sırası: 409 MATCH_OVER.
 *  Y6 — DÜELLO pes etme, Y2 sırası: açık 0, nakit (aEquity) defterle birebir.
 *  Y7 — ROYALE, Y1 sırası: (a) 3 koltuk, elenen koltuk (royale sürer) ·
 *       (b) 2 koltuk, royale biter · (c) royale iptal (CANCELLED, koltuk
 *       elenmemiş) → emir 409 MATCH_OVER.
 *  Y8 — ROYALE, Y2 sırası: (a) elenenin · (b) kazananın arada açılan
 *       pozisyonu kapanır; koltuk nakdi ve ödeme defterle birebir.
 *  Y10 — KİLİT: bitişin sonuç transaction'ı maç satırını tutarken gelen
 *       emir BEKLER (odak · düello · royale); bitiş yazınca 409 MATCH_OVER.
 *       (Kilitsiz açılış ya da kilitsiz sonuç bu testte hayalet satır bırakır.)
 *  Y9 — tükenme: açık her denemede yeniden doğarsa 3 denemeden sonra 409
 *       `MATCH_BUSY` (sonuç yazılmaz; worker sonraki tikte dener).
 */
import { SkRoyale } from '@prisma/client';

import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import * as macService from '../../src/features/sk-arena/mac.service';
import { AcikPozisyonKaldi, kapatVeYaz, MAC_BITIS_DENEME } from '../../src/features/sk-arena/mac.service';
import { ARENA } from '../../src/features/sk-arena/arena.rules';
import { duelloKur, pesEt } from '../../src/features/sk-arena/duel';
import { koltukAl, royaleIptal, royaleTakvimi, royaleTik } from '../../src/features/sk-arena/royale';
import { varsayilanKopru, type OdakTerminalKoprusu } from '../../src/features/sk-lfk/lfk.odak-koprusu';
import { odakBasla, odakBitir, odakErkenBitir } from '../../src/features/sk-lfk/lfk.service';
import { pozisyonAc, pozisyonuKapat } from '../../src/features/sk-terminal/terminal.service';
import type { AcilisGovdesi } from '../../src/features/sk-terminal/terminal.schema';
import type { TerminalFiyatKaynagi } from '../../src/features/sk-terminal/terminal.fiyat';
import { resetDatabase } from '../utils/resetDatabase';

const P1X_PER_DOLAR = 100;
const FIYAT = 100_000;

const oyuncu = (h: string) => `sk_yaris_player_${h}_000000000001`;
const [E, F, G, H, A, B] = ['e', 'f', 'g', 'h', 'a', 'b'].map(oyuncu);
const [R1, R2, R3, R4, R5, S1, S2, T1, T2] = ['r1', 'r2', 'r3', 'r4', 'r5', 's1', 's2', 't1', 't2'].map(oyuncu);
const [K1, K2, K3, K4, K5, C1, C2] = ['k1', 'k2', 'k3', 'k4', 'k5', 'c1', 'c2'].map(oyuncu);

async function hesapAc(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.slice(0, 20),
      email: null,
      isGuest: true,
      identities: { anonymous: [id] },
      provider: 'anonymous',
      platform: 'IOS',
      isVerified: false,
      status: 'ACTIVE',
      birthDate: new Date('2000-01-01'),
    },
  });
  await createMemoryCore(id);
  await prisma.$transaction((tx) => addUserItemByCode(tx, id, 'GOLD', 10, 0, 'EARNED', 'UNKNOWN'));
  await applyMutation({ userId: id, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: 3_000 * P1X_PER_DOLAR, idempotencyKey: `test:sk-yaris:${process.pid}:${id}`, pool: 'MAIN' });
}

async function p1x(uid: string): Promise<number> {
  const m = await prisma.memoryCore.findUniqueOrThrow({ where: { userId: uid }, select: { p1xBalance: true } });
  return Number(m.p1xBalance);
}

/** Tek seferlik kapı: `vardi` bekleyen tarafın o noktaya geldiğini, `ac` devamı bildirir. */
function kapi() {
  let vardiAc!: () => void;
  let devamAc!: () => void;
  const vardi = new Promise<void>((r) => (vardiAc = r));
  const devam = new Promise<void>((r) => (devamAc = r));
  return { vardi, devam, bekle: async () => { vardiAc(); await devam; }, ac: () => devamAc() };
}

const sabitKaynak = (price: number | null = FIYAT): TerminalFiyatKaynagi => ({
  olc: async (_m, t) => (price == null ? null : { price, at: t }),
  son: async () => (price == null ? null : { price, at: Date.now() }),
});

/** İlk `olc` çağrısında (maç kapısını geçtikten SONRA, transaction'dan ÖNCE) durur. */
function kapiliKaynak(k: ReturnType<typeof kapi>, price = FIYAT): TerminalFiyatKaynagi {
  let ilk = true;
  return {
    olc: async (_m, t) => {
      if (ilk) { ilk = false; await k.bekle(); }
      return { price, at: t };
    },
    son: async () => ({ price, at: Date.now() }),
  };
}

let emirNo = 0;
const govde = (matchId: string, over: Partial<AcilisGovdesi> = {}): AcilisGovdesi =>
  ({ mode: 'fun', marketId: 'BTC', side: 'long', margin: 100, clientKey: `sk-yaris-${process.pid}-${++emirNo}`, matchId, ...over }) as AcilisGovdesi;

/** Maçın defteri doğrudan satırlardan: oyuncu başına nakit ve kapanmış işlem sayısı. */
async function defter(matchId: string, uid: string, bankrolP1x = 100_000) {
  const rows = await prisma.activeMission.findMany({ where: { matchId, userId: uid } });
  const nakit = rows.reduce((n, r) => n - Number(r.baseEnergy) + (r.status === 'CLOSED' ? Number(r.payoutP1x) : 0), bankrolP1x);
  return { rows, nakit, acik: rows.filter((r) => r.status === 'OPEN').length, kapali: rows.filter((r) => r.status === 'CLOSED').length };
}

/** ROYALE SLOTLARI DUVAR SAATİNDEN BAĞIMSIZ (onarım 2026-10-01, S6-c ölçümü).
 *  Eskiden her test slotunu KENDİ anındaki `Date.now() + k·10 dk` ile seçiyordu: dosya
 *  ortasında bir 10 dk sınırı geçilince Y7c'nin (k=5) slotu Y10'unkiyle (k=4) aynı çıktı
 *  → Y10 koltuğu iptal olmuş satıra düştü, 409 ROYALE_STARTED. Şimdi taban `beforeAll`da
 *  BİR KEZ sabitlenir; her royale testinin anı tabandan kendi numarasıyla türer
 *  (numaralar tekil → slotlar tekil). Taban bir slotun lobisinde, başlangıçtan 2 dk önce:
 *  koltukların +i ms'si sınırı aşıp komşu slota düşemez. */
const ROYALE_SLOTU = { Y7a: 0, Y7b: 1, Y8a: 2, Y8b: 3, Y10: 4, Y7c: 5 } as const;
let royaleTabani = 0;
const royaleAni = (slot: keyof typeof ROYALE_SLOTU) => new Date(royaleTabani + ROYALE_SLOTU[slot] * ARENA.royaleEveryMs);

beforeAll(async () => {
  if (new Set(Object.values(ROYALE_SLOTU)).size !== Object.keys(ROYALE_SLOTU).length) throw new Error('ROYALE_SLOTU numaraları tekil değil');
  royaleTabani = Math.ceil(Date.now() / ARENA.royaleEveryMs) * ARENA.royaleEveryMs + ARENA.royaleEveryMs - 2 * 60_000;
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  const game = await prisma.game.create({ data: { name: 'gskyaris', slug: 'gskyaris', description: 'yaris test', status: 'ACTIVE', icon: '', gameCode: 'GSKYARIS' } });
  await prisma.item.create({ data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'yaris test', imageUrl: '', status: 'ACTIVE' } });
  for (const id of [E, F, G, H, A, B, R1, R2, R3, R4, R5, S1, S2, T1, T2, K1, K2, K3, K4, K5, C1, C2]) await hesapAc(id);
}, 60_000);

afterEach(() => jest.restoreAllMocks());

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('Y · LSA odak seansı', () => {
  it('Y1 · emir kapıyı geçti, erken bitiş tamamlandı, emir yazmak istedi → 409 MATCH_OVER; satır yok, para aynı', async () => {
    const s = (await odakBasla(E, { durationS: 300, market: 'BTC' } as never, sabitKaynak())).dto;
    const p0 = await p1x(E);
    const k = kapi();
    const emir = pozisyonAc(E, govde(s.sessionId), kapiliKaynak(k), new Date());
    const emirSonucu = emir.then(() => 'ACILDI', (e) => e);
    await k.vardi; // emir `macBaglami`yı geçti (seans OPEN), transaction'dan önce bekliyor
    const bit = await odakErkenBitir(E, s.sessionId, varsayilanKopru(sabitKaynak()));
    expect(bit.status).toBe('DONE');
    k.ac();
    expect(await emirSonucu).toMatchObject({ statusCode: 409, code: 'MATCH_OVER' });
    expect(await prisma.activeMission.count({ where: { matchId: s.sessionId } })).toBe(0);
    const sat = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: s.sessionId } });
    expect([sat.status, Number(sat.equityEndP1x)]).toEqual(['DONE', 100_000]);
    expect(await p1x(E)).toBe(p0 + 100_000); // bankrol aynen döndü; emir cüzdana ya da nakde dokunmadı
  });

  /** Köprü: açıkları kapatıp defteri okuduktan SONRA (sonuç kilidinden önce) ilk seferde durur. */
  function kapiliKopru(k: ReturnType<typeof kapi>, kaynak = sabitKaynak()): OdakTerminalKoprusu & { kapatma: number } {
    const gercek = varsayilanKopru(kaynak);
    let ilk = true;
    const kopru = {
      ...gercek,
      kapatma: 0,
      async acikKapat(s: Parameters<OdakTerminalKoprusu['acikKapat']>[0], now: Date) {
        kopru.kapatma += 1;
        return gercek.acikKapat(s, now);
      },
      async kapanmislar(id: string) {
        const r = await gercek.kapanmislar(id);
        if (ilk) { ilk = false; await k.bekle(); }
        return r;
      },
    };
    return kopru;
  }

  it('Y2 · erken bitiş açıkları kapattı, emir açıldı, bitiş yazdı → yeni açık da kapanır; AÇIK 0; sonuç ve ödeme defterle birebir', async () => {
    const s = (await odakBasla(F, { durationS: 300, market: 'BTC' } as never, sabitKaynak())).dto;
    const p0 = await p1x(F);
    const ilk = await pozisyonAc(F, govde(s.sessionId, { margin: 200 }), sabitKaynak(), new Date());
    const k = kapi();
    const kopru = kapiliKopru(k);
    const bitis = odakErkenBitir(F, s.sessionId, kopru);
    await k.vardi; // ilk açık kapandı, defter okundu; sonuç henüz yazılmadı
    expect((await prisma.activeMission.findUniqueOrThrow({ where: { id: ilk.dto.id } })).status).toBe('CLOSED');
    const ikinci = await pozisyonAc(F, govde(s.sessionId, { margin: 300 }), sabitKaynak(), new Date());
    expect(ikinci.yeni).toBe(true);
    k.ac();
    const bit = await bitis;
    expect(bit.status).toBe('DONE');
    expect(kopru.kapatma).toBe(2); // bir yeniden deneme
    const d = await defter(s.sessionId, F);
    expect([d.acik, d.kapali]).toEqual([0, 2]);
    const r2 = await prisma.activeMission.findUniqueOrThrow({ where: { id: ikinci.dto.id } });
    expect([r2.status, r2.closeReason]).toEqual(['CLOSED', 'MANUAL']);
    const sat = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: s.sessionId } });
    expect([sat.status, Number(sat.equityEndP1x), (sat.resultJson as { trades: number }).trades]).toEqual(['DONE', d.nakit, 2]);
    const odeme = await prisma.economyMutation.findMany({ where: { idempotencyKey: `sk-focus-payout:${s.sessionId}` } });
    expect(odeme.map((m) => Number(m.deltaP1x))).toEqual([d.nakit]);
    expect(await p1x(F)).toBe(p0 + d.nakit);
    expect(d.nakit).toBeLessThan(100_000); // ücretler gerçek (KARAR 10)
  });

  it('Y3 · bitiş defteri okudu, emir açıldı VE kapandı, bitiş yazdı → işlem sayısı ve nakit defterle birebir', async () => {
    const s = (await odakBasla(G, { durationS: 300, market: 'BTC' } as never, sabitKaynak())).dto;
    const k = kapi();
    const kopru = kapiliKopru(k);
    const bitis = odakErkenBitir(G, s.sessionId, kopru);
    await k.vardi; // açık yok; defter 0 işlem okudu
    const e = await pozisyonAc(G, govde(s.sessionId, { margin: 250 }), sabitKaynak(), new Date());
    expect(await pozisyonuKapat(e.dto.id, 101_000, new Date(), 'manual')).not.toBeNull();
    k.ac();
    expect((await bitis).status).toBe('DONE');
    const d = await defter(s.sessionId, G);
    expect([d.acik, d.kapali]).toEqual([0, 1]);
    const sat = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: s.sessionId } });
    expect([Number(sat.equityEndP1x), (sat.resultJson as { trades: number; wins: number }).trades, (sat.resultJson as { wins: number }).wins]).toEqual([d.nakit, 1, 1]);
  });

  it('Y4 · vade bitişi (worker yolu, `endsAt` sonrası) aynı kapıdan: vadeden önce damgalı emir arada açılır, bitiş onu da kapatır; AÇIK 0', async () => {
    const s = (await odakBasla(H, { durationS: 60, market: 'BTC' } as never, sabitKaynak())).dto;
    await pozisyonAc(H, govde(s.sessionId, { margin: 200 }), sabitKaynak(), new Date());
    const k = kapi();
    const bitis = odakBitir(s.sessionId, kapiliKopru(k), new Date(new Date(s.endsAt).getTime() + 1_000));
    await k.vardi;
    const yeni = await pozisyonAc(H, govde(s.sessionId, { margin: 300 }), sabitKaynak(), new Date()); // istek vadeden önce
    k.ac();
    expect(await bitis).toBe('DONE');
    const d = await defter(s.sessionId, H);
    expect([d.acik, d.kapali]).toEqual([0, 2]);
    expect((await prisma.activeMission.findUniqueOrThrow({ where: { id: yeni.dto.id } })).status).toBe('CLOSED');
    const sat = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: s.sessionId } });
    expect([sat.status, Number(sat.equityEndP1x), sat.endsAt.getTime()]).toEqual(['DONE', d.nakit, new Date(s.endsAt).getTime()]);
  });
});

describe('Y · arena düellosu', () => {
  it('Y5 · emir kapıyı geçti, rakip pes etti, emir yazmak istedi → 409 MATCH_OVER; satır yok', async () => {
    const d = await duelloKur({ userId: A, elo: 1000 }, { userId: B, elo: 1000 }, 300, 'BTC', new Date());
    const k = kapi();
    const emir = pozisyonAc(A, govde(d.id), kapiliKaynak(k), new Date()).then(() => 'ACILDI', (e) => e);
    await k.vardi;
    await pesEt(B, d.id, sabitKaynak(), new Date());
    expect((await prisma.skDuel.findUniqueOrThrow({ where: { id: d.id } })).status).toBe('DONE');
    k.ac();
    expect(await emir).toMatchObject({ statusCode: 409, code: 'MATCH_OVER' });
    expect(await prisma.activeMission.count({ where: { matchId: d.id } })).toBe(0);
  });

  it('Y6 · pes etme açıkları kapattı, rakip emir açtı, sonuç yazıldı → yeni açık kapanır; AÇIK 0; nakit defterle birebir', async () => {
    const d = await duelloKur({ userId: A, elo: 1000 }, { userId: B, elo: 1000 }, 300, 'BTC', new Date());
    await pozisyonAc(A, govde(d.id, { margin: 200 }), sabitKaynak(), new Date());
    const k = kapi();
    const gercek = macService.acikPozisyonlariKapat;
    let ilk = true;
    const spy = jest.spyOn(macService, 'acikPozisyonlariKapat').mockImplementation(async (...args) => {
      const n = await gercek(...args);
      if (ilk) { ilk = false; await k.bekle(); }
      return n;
    });
    const mainB0 = await p1x(B);
    const pes = pesEt(A, d.id, sabitKaynak(), new Date());
    await k.vardi; // A'nın açığı kapandı; sonuç henüz yazılmadı
    const yeni = await pozisyonAc(B, govde(d.id, { margin: 400 }), sabitKaynak(), new Date());
    expect(yeni.yeni).toBe(true);
    k.ac();
    await pes;
    expect(spy).toHaveBeenCalledTimes(2);
    const son = await prisma.skDuel.findUniqueOrThrow({ where: { id: d.id } });
    expect([son.status, son.outcome]).toEqual(['DONE', 'FORFEIT_A']);
    expect(await prisma.activeMission.count({ where: { matchId: d.id, status: 'OPEN' } })).toBe(0);
    const [da, db] = [await defter(d.id, A), await defter(d.id, B)];
    expect([Number(son.aEquityP1x), Number(son.bEquityP1x)]).toEqual([da.nakit, db.nakit]);
    expect(db.kapali).toBe(1);
    expect(await p1x(B)).toBe(mainB0 + db.nakit); // B'nin ödemesi yeni pozisyonun kapanışını sayar
  });
});

describe('Y · royale elenmesi', () => {
  /** Koltuklar sırayla oturur, royale LIVE; elenme anı döner. Eşitlikte en son oturan çıkar. */
  async function canliRoyale(oyuncular: string[], slot: keyof typeof ROYALE_SLOTU): Promise<{ r: SkRoyale; elenme: Date }> {
    const now = royaleAni(slot); // her test kendi slotunda (sabit tabandan)
    const t = royaleTakvimi(now);
    for (const [i, u] of oyuncular.entries()) await koltukAl(u, sabitKaynak(), new Date(now.getTime() + i));
    let r = await prisma.skRoyale.findUniqueOrThrow({ where: { slotAt: t.slotAt } });
    expect(await royaleTik(r, sabitKaynak(), t.slotAt, 0)).toBe('started');
    r = await prisma.skRoyale.findUniqueOrThrow({ where: { id: r.id } });
    return { r, elenme: new Date(t.slotAt.getTime() + ARENA.eliminationMs) };
  }
  const govdeR = (r: SkRoyale, over: Partial<AcilisGovdesi> = {}) => govde(r.id, { marketId: r.market as never, ...over });
  const koltuk = (royaleId: string, userId: string) => prisma.skRoyaleSeat.findUniqueOrThrow({ where: { royaleId_userId: { royaleId, userId } } });

  /** `acikPozisyonlariKapat`, `kimin` açığını kapattığı ilk çağrıdan sonra durur. */
  function kapiliKapanis(k: ReturnType<typeof kapi>, kimin: string) {
    const gercek = macService.acikPozisyonlariKapat;
    let ilk = true;
    return jest.spyOn(macService, 'acikPozisyonlariKapat').mockImplementation(async (...args) => {
      const n = await gercek(...args);
      if (ilk && args[3]?.includes(kimin)) { ilk = false; await k.bekle(); }
      return n;
    });
  }

  it('Y7a · 3 koltuk: emir kapıyı geçti, koltuk elendi (royale SÜRÜYOR), emir yazmak istedi → 409 MATCH_OVER; satır yok', async () => {
    const { r, elenme } = await canliRoyale([R1, R2, R3], 'Y7a');
    const k = kapi();
    const emir = pozisyonAc(R3, govdeR(r), kapiliKaynak(k), elenme).then(() => 'ACILDI', (e) => e);
    await k.vardi;
    expect(await royaleTik(r, sabitKaynak(), elenme, 0)).toBe('out');
    expect((await prisma.skRoyale.findUniqueOrThrow({ where: { id: r.id } })).status).toBe('LIVE');
    const kt = await koltuk(r.id, R3);
    expect([kt.place, kt.outAt?.getTime()]).toEqual([3, elenme.getTime()]);
    k.ac();
    expect(await emir).toMatchObject({ statusCode: 409, code: 'MATCH_OVER' });
    expect(await prisma.activeMission.count({ where: { matchId: r.id } })).toBe(0);
  });

  it('Y7b · 2 koltuk: emir kapıyı geçti, elenme royale\'i bitirdi, emir yazmak istedi → 409 MATCH_OVER; satır yok', async () => {
    const { r, elenme } = await canliRoyale([R4, R5], 'Y7b');
    const k = kapi();
    const emir = pozisyonAc(R4, govdeR(r), kapiliKaynak(k), elenme).then(() => 'ACILDI', (e) => e); // kazanan
    await k.vardi;
    expect(await royaleTik(r, sabitKaynak(), elenme, 0)).toBe('ended');
    expect([(await koltuk(r.id, R4)).place, (await koltuk(r.id, R5)).place]).toEqual([1, 2]);
    k.ac();
    expect(await emir).toMatchObject({ statusCode: 409, code: 'MATCH_OVER' });
    expect(await prisma.activeMission.count({ where: { matchId: r.id } })).toBe(0);
  });

  it('Y7c · emir kapıyı geçti, royale iptal oldu (kopuş → CANCELLED, koltuk elenmedi), emir yazmak istedi → 409 MATCH_OVER; satır yok', async () => {
    const { r, elenme } = await canliRoyale([C1, C2], 'Y7c');
    const k = kapi();
    const emir = pozisyonAc(C1, govdeR(r), kapiliKaynak(k), elenme).then(() => 'ACILDI', (e) => e);
    await k.vardi;
    expect(await royaleIptal(r.id, elenme, 'MARKET_OFFLINE 61s')).toBe(true);
    const kt = await koltuk(r.id, C1);
    expect([kt.outAt, kt.refunded]).toEqual([null, true]);
    k.ac();
    expect(await emir).toMatchObject({ statusCode: 409, code: 'MATCH_OVER' });
    expect(await prisma.activeMission.count({ where: { matchId: r.id } })).toBe(0);
  });

  it('Y8a · elenme açığı kapattı, elenen emir açtı, elenme yazıldı → yeni açık kapanır; koltuk nakdi ve ödeme defterle birebir', async () => {
    const { r, elenme } = await canliRoyale([S1, S2], 'Y8a');
    await pozisyonAc(S2, govdeR(r, { margin: 200 }), sabitKaynak(), elenme); // ücret → en düşük equity
    const k = kapi();
    const spy = kapiliKapanis(k, S2);
    const tik = royaleTik(r, sabitKaynak(), elenme, 0);
    await k.vardi;
    expect((await pozisyonAc(S2, govdeR(r, { margin: 300 }), sabitKaynak(), elenme)).yeni).toBe(true);
    k.ac();
    expect(await tik).toBe('ended');
    expect(spy.mock.calls.filter((c) => c[3]?.includes(S2))).toHaveLength(2); // bir yeniden deneme
    expect(await prisma.activeMission.count({ where: { matchId: r.id, status: 'OPEN' } })).toBe(0);
    const d = await defter(r.id, S2);
    expect(d.kapali).toBe(2);
    const kt = await koltuk(r.id, S2);
    expect([kt.place, Number(kt.equityP1x)]).toEqual([2, d.nakit]);
    const odeme = await prisma.economyMutation.findMany({ where: { idempotencyKey: `sk-arena-payout:${r.id}:${S2}` } });
    expect(odeme.map((m) => Number(m.deltaP1x))).toEqual([d.nakit]);
  });

  it('Y8b · bitiş kazananın açığını kapattı, kazanan emir açtı, sonuç yazıldı → yeni açık kapanır; 1.nin nakdi ve ödemesi birebir', async () => {
    const { r, elenme } = await canliRoyale([T1, T2], 'Y8b');
    const k = kapi();
    kapiliKapanis(k, T1); // T2 (sonra oturan) eşitlikte elenir; T1 kazanır
    const tik = royaleTik(r, sabitKaynak(), elenme, 0);
    await k.vardi;
    expect((await pozisyonAc(T1, govdeR(r, { margin: 300 }), sabitKaynak(), elenme)).yeni).toBe(true);
    k.ac();
    expect(await tik).toBe('ended');
    expect(await prisma.activeMission.count({ where: { matchId: r.id, status: 'OPEN' } })).toBe(0);
    const d = await defter(r.id, T1);
    expect(d.kapali).toBe(1);
    const kt = await koltuk(r.id, T1);
    expect([kt.place, Number(kt.equityP1x)]).toEqual([1, d.nakit]);
    const odeme = await prisma.economyMutation.findMany({ where: { idempotencyKey: `sk-arena-payout:${r.id}:${T1}` } });
    expect(odeme.map((m) => Number(m.deltaP1x))).toEqual([d.nakit]);
    expect((await prisma.skRoyale.findUniqueOrThrow({ where: { id: r.id } })).status).toBe('DONE');
  });
});

describe('Y10 · kilit: sonuç transaction\'ı maç satırını tutarken emir bekler', () => {
  /** Sonuç transaction'ı içinde, kilit alındıktan ve açık denetiminden SONRA ilk seferde durur. */
  function kapiliSonuc(k: ReturnType<typeof kapi>) {
    const gercek = macService.acikKaldiysaDur;
    let ilk = true;
    return jest.spyOn(macService, 'acikKaldiysaDur').mockImplementation(async (...args) => {
      await gercek(...args);
      if (ilk) { ilk = false; await k.bekle(); }
    });
  }
  /** Kilitli satırı bekleyen emir bitemez; kilitsiz yol milisaniyede biter. */
  const bekliyorMu = (p: Promise<unknown>, ms = 400) =>
    Promise.race([p.then(() => 'BITTI'), new Promise((r) => setTimeout(() => r('BEKLIYOR'), ms))]);

  it('odak erken bitişi', async () => {
    const s = (await odakBasla(K1, { durationS: 300, market: 'BTC' } as never, sabitKaynak())).dto;
    const k = kapi();
    kapiliSonuc(k);
    const bitis = odakErkenBitir(K1, s.sessionId, varsayilanKopru(sabitKaynak()));
    await k.vardi;
    const emir = pozisyonAc(K1, govde(s.sessionId), sabitKaynak(), new Date()).then(() => 'ACILDI', (e) => e);
    expect(await bekliyorMu(emir)).toBe('BEKLIYOR');
    k.ac();
    expect((await bitis).status).toBe('DONE');
    expect(await emir).toMatchObject({ statusCode: 409, code: 'MATCH_OVER' });
    expect(await prisma.activeMission.count({ where: { matchId: s.sessionId } })).toBe(0);
  });

  it('düello pes etme', async () => {
    const d = await duelloKur({ userId: K2, elo: 1000 }, { userId: K3, elo: 1000 }, 300, 'BTC', new Date());
    const k = kapi();
    kapiliSonuc(k);
    const pes = pesEt(K2, d.id, sabitKaynak(), new Date());
    await k.vardi;
    const emir = pozisyonAc(K3, govde(d.id), sabitKaynak(), new Date()).then(() => 'ACILDI', (e) => e);
    expect(await bekliyorMu(emir)).toBe('BEKLIYOR');
    k.ac();
    await pes;
    expect((await prisma.skDuel.findUniqueOrThrow({ where: { id: d.id } })).status).toBe('DONE');
    expect(await emir).toMatchObject({ statusCode: 409, code: 'MATCH_OVER' });
    expect(await prisma.activeMission.count({ where: { matchId: d.id } })).toBe(0);
  });

  it('royale elenmesi', async () => {
    const now = royaleAni('Y10');
    const t = royaleTakvimi(now);
    await koltukAl(K4, sabitKaynak(), now);
    await koltukAl(K5, sabitKaynak(), new Date(now.getTime() + 1));
    let r = await prisma.skRoyale.findUniqueOrThrow({ where: { slotAt: t.slotAt } });
    expect(await royaleTik(r, sabitKaynak(), t.slotAt, 0)).toBe('started');
    r = await prisma.skRoyale.findUniqueOrThrow({ where: { id: r.id } });
    const elenme = new Date(t.slotAt.getTime() + ARENA.eliminationMs);
    const k = kapi();
    kapiliSonuc(k); // ilk sonuç transaction'ı: K5'in (sonra oturan) elenmesi
    const tik = royaleTik(r, sabitKaynak(), elenme, 0);
    await k.vardi;
    const emir = pozisyonAc(K5, govde(r.id, { marketId: r.market as never }), sabitKaynak(), elenme).then(() => 'ACILDI', (e) => e);
    expect(await bekliyorMu(emir)).toBe('BEKLIYOR');
    k.ac();
    expect(await tik).toBe('ended');
    expect(await emir).toMatchObject({ statusCode: 409, code: 'MATCH_OVER' });
    expect(await prisma.activeMission.count({ where: { matchId: r.id } })).toBe(0);
  });
});

describe('Y9 · tükenme', () => {
  it('açık her denemede yeniden doğarsa 3 denemeden sonra 409 MATCH_BUSY; yaz başka hatayı aynen fırlatır', async () => {
    let kapat = 0;
    await expect(kapatVeYaz('m1', async () => { kapat += 1; }, async () => { throw new AcikPozisyonKaldi(); })).rejects.toMatchObject({ statusCode: 409, code: 'MATCH_BUSY' });
    expect([kapat, MAC_BITIS_DENEME]).toEqual([3, 3]);
    let n = 0;
    expect(await kapatVeYaz('m2', async () => undefined, async () => { n += 1; if (n < 3) throw new AcikPozisyonKaldi(); return 'ok'; })).toBe('ok');
    await expect(kapatVeYaz('m3', async () => undefined, async () => { throw new Error('baska'); })).rejects.toThrow('baska');
  });
});
