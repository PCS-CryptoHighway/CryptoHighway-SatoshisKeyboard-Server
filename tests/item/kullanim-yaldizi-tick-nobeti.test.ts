/**
 * ═══════════════════════════════════════════════════════════════════════════
 * KULLANIM YALDIZI — CANLI KURAL NÖBETİ (DB · 2026-09-11)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Kardeşi `tests/icerik/kullanim-yaldizi-nobet.test.ts` İÇERİĞİ çiviler ve
 * bilerek DB'siz. Bu dosya KURALIN KENDİSİNİ çalıştırır: gerçek Postgres
 * (`.env.test`), gerçek `registerIdentityMasteryTick`, gerçek `updateMany`.
 * 2026-09-10 ölçümü: canlı, bayraksız, 25-eşikli bir hat SIFIR davranış
 * kanıtıyla duruyordu — `tests/` altında `gilded|mastery` yalnız
 * `tme.wiring`de ve orada `jest.mock` ile STUB (yani sınanmıyordu).
 *
 *  YASA-A  EŞİK GERÇEK        eşik-1 tick → gildedAt null; eşikte → yazılır;
 *                             eşik 25 (içerik bildirimi ESIK_METNI.sayi ile aynı pin)
 *  YASA-B  GERİ ALINMAZ       eşik sonrası tick gildedAt'i YENİDEN YAZMAZ
 *                             (idempotent · null guard); çıkarınca da silinmez
 *  YASA-C  TAKILI ŞARTI       sahip olunan ama TAKILI OLMAYAN parça saymaz
 *  YASA-D  YALNIZ KİMLİK      takılı ama kimlik-hattı olmayan parça saymaz
 *  YASA-E  AYNI ANDA          iki takılı kimlik parçası TEK tick'te ikisi de artar
 *  YASA-F  SESSİZ KAYIP YOK   düşen tick reject ETMEZ ama SAYILIR (error + olay
 *                             adı); kurtarılabilirse KUYRUĞA girer ve sonraki
 *                             tick'te YAZILIR; id'siz düşüş `tick_lost` basılır
 *  YASA-G  İSTEMCİYE ULAŞIR   liste ucu masteryCount + gildedAt (ISO) serileştirir
 *
 * ⚠ TRUNCATE YOK: bu süit `resetDatabase()` çağırmaz — kendi satırlarını kendi
 *   kimlikleriyle kurar ve `afterAll`da siler. Sebep `tests/utils/databaseReset.ts`
 *   başlığında ölçülü: paylaşılan `chw-test-tmp` üstünde TRUNCATE 144 tabloda
 *   ACCESS EXCLUSIVE ister; paralel ajanlarda 55P03 yarışı. Kimlik item'ları
 *   GERÇEK kodlarıyla (`BUSHIDO_…`) upsert edilir — servis ön ekle süzer,
 *   uydurma kod filtreyi görmez.
 *
 * ⚠ ZAMAN DAMGASI: YASA-B `gildedAt`i milisaniye eşitliğiyle karşılaştırır ve
 *   iki tick arasına 15 ms koyar. Koymasaydı aynı milisaniyede yeniden yazılan
 *   damga "değişmedi" görünür, null-guard'ı söken mutasyon YEŞİL kalırdı
 *   ([[feedback_mutasyon_yesil_kalirsa]]).
 */

import prisma from '../../src/core/config/db';
import logger from '../../src/core/config/logger';
import {
  BEKLEYEN_TAVAN,
  GILD_THRESHOLD,
  bekleyenTickSayisi,
  bekleyenTickleriSifirla,
  registerIdentityMasteryTick,
} from '../../src/features/user/item/identity-mastery.service';
import { getUserItems } from '../../src/features/user/item/user.item.service';
import type { ListItemRequest } from '../../src/core/types/schema';

const DAMGA = `wy${Date.now().toString(36)}`;
let seq = 0;
const uid = (tag: string): string => {
  seq += 1;
  return `${DAMGA}${String(seq).padStart(2, '0')}${tag}`.slice(0, 40);
};

const kullanicilar: string[] = [];
const kontrolItemlari: string[] = [];

async function kullanici(tag: string): Promise<string> {
  const id = uid(tag);
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
  kullanicilar.push(id);
  return id;
}

/** Kimlik item'ı GERÇEK koduyla — vardıysa dokunulmaz (paylaşılan DB). */
async function kimlikItemi(itemCode: string): Promise<string> {
  const item = await prisma.item.upsert({
    where: { itemCode },
    update: {},
    create: {
      name: itemCode,
      imageUrl: '',
      itemCode,
      consumable: false,
      description: 'kullanım yaldızı nöbeti — kimlik parçası',
      status: 'ACTIVE',
    },
    select: { id: true },
  });
  return item.id;
}

/** Kimlik-hattı OLMAYAN kontrol item'ı — tekil kod, sonda silinir. */
async function kontrolItemi(): Promise<string> {
  const item = await prisma.item.create({
    data: {
      name: 'worn control',
      imageUrl: '',
      itemCode: uid('CTRL').toUpperCase(),
      consumable: false,
      description: 'kullanım yaldızı nöbeti — kimlik dışı kontrol',
      status: 'ACTIVE',
    },
    select: { id: true },
  });
  kontrolItemlari.push(item.id);
  return item.id;
}

async function sahip(userId: string, itemId: string): Promise<string> {
  const ui = await prisma.userItem.create({
    data: { userId, itemId, quantity: 1, level: 0 },
    select: { id: true },
  });
  return ui.id;
}

async function tak(userId: string, userItemId: string, slot: number): Promise<void> {
  await prisma.userItemEquipment.create({
    data: { userId, userItemId, gameSlug: 'lfa', slot },
  });
}

async function cikar(userItemId: string): Promise<void> {
  await prisma.userItemEquipment.deleteMany({ where: { userItemId } });
}

async function oku(userItemId: string): Promise<{ masteryCount: number; gildedAt: Date | null }> {
  return prisma.userItem.findUniqueOrThrow({
    where: { id: userItemId },
    select: { masteryCount: true, gildedAt: true },
  });
}

async function tick(userId: string, adet: number): Promise<void> {
  for (let i = 0; i < adet; i += 1) {
    await registerIdentityMasteryTick(userId);
  }
}

const bekle = (ms: number) => new Promise(r => setTimeout(r, ms));

/** winston'ın tipli imzası spy çağrılarını `[object]` sanır — olay adı + meta olarak okunur. */
type LogCagrisi = [string, Record<string, unknown>];
const cagrilar = (spy: jest.SpyInstance): LogCagrisi[] => spy.mock.calls as unknown as LogCagrisi[];

beforeEach(() => {
  bekleyenTickleriSifirla();
});

afterAll(async () => {
  // Kullanıcı silinince userItem + userItemEquipment CASCADE ile gider.
  await prisma.user.deleteMany({ where: { id: { in: kullanicilar } } });
  await prisma.item.deleteMany({ where: { id: { in: kontrolItemlari } } });
});

describe('KULLANIM YALDIZI — canlı kural nöbeti', () => {
  // ═══════════════════════════════════════════════════════════════════════
  describe('YASA-A · eşik gerçek', () => {
    it('eşik 25 — içerik bildirimindeki sözcükle aynı pin (bilinçle değişir)', () => {
      expect(GILD_THRESHOLD).toBe(25);
    });

    it('eşik-1 tick → yaldız YOK; eşikte → gildedAt yazılır', async () => {
      const u = await kullanici('a');
      const ui = await sahip(u, await kimlikItemi('BUSHIDO_ENSO_BRUSH'));
      await tak(u, ui, 0);

      await tick(u, GILD_THRESHOLD - 1);
      const once = await oku(ui);
      expect(once.masteryCount).toBe(GILD_THRESHOLD - 1);
      expect(once.gildedAt).toBeNull();

      await tick(u, 1);
      const sonra = await oku(ui);
      expect(sonra.masteryCount).toBe(GILD_THRESHOLD);
      expect(sonra.gildedAt).not.toBeNull();
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  describe('YASA-B · geri alınmaz', () => {
    it('eşik sonrası tick sayacı artırır, damgayı YENİDEN YAZMAZ; çıkarınca silinmez', async () => {
      const u = await kullanici('b');
      const ui = await sahip(u, await kimlikItemi('TEMPEST_RAIKO_FANG'));
      await tak(u, ui, 0);

      await tick(u, GILD_THRESHOLD);
      const ilk = await oku(ui);
      expect(ilk.gildedAt).not.toBeNull();

      await bekle(15); // aynı milisaniyede yeniden yazım görünmez olurdu
      await tick(u, 1);
      const ikinci = await oku(ui);
      expect(ikinci.masteryCount).toBe(GILD_THRESHOLD + 1);
      expect(ikinci.gildedAt!.getTime()).toBe(ilk.gildedAt!.getTime());

      await cikar(ui);
      await tick(u, 1);
      const cikarilmis = await oku(ui);
      expect(cikarilmis.masteryCount).toBe(GILD_THRESHOLD + 1); // çıkarınca saymaz
      expect(cikarilmis.gildedAt!.getTime()).toBe(ilk.gildedAt!.getTime()); // ama silinmez
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  describe('YASA-C · takılı şartı', () => {
    it('sahip olunan ama takılı olmayan kimlik parçası SAYMAZ', async () => {
      const u = await kullanici('c');
      const takili = await sahip(u, await kimlikItemi('TETSU_ANVIL'));
      const rafta = await sahip(u, await kimlikItemi('TETSU_HAMMER'));
      await tak(u, takili, 0);

      await tick(u, 3);
      expect((await oku(takili)).masteryCount).toBe(3);
      expect((await oku(rafta)).masteryCount).toBe(0);
    });

    it('hiç kimlik parçası takılı değilse tick hiçbir satıra dokunmaz', async () => {
      const u = await kullanici('c2');
      const rafta = await sahip(u, await kimlikItemi('TETSU_CHAIN'));
      await tick(u, 2);
      expect((await oku(rafta)).masteryCount).toBe(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  describe('YASA-D · yalnız kimlik hattı', () => {
    it('takılı ama kimlik-hattı olmayan parça SAYMAZ', async () => {
      const u = await kullanici('d');
      const kimlik = await sahip(u, await kimlikItemi('BUSHIDO_FUDO_EMBER'));
      const kontrol = await sahip(u, await kontrolItemi());
      await tak(u, kimlik, 0);
      await tak(u, kontrol, 1);

      await tick(u, 2);
      expect((await oku(kimlik)).masteryCount).toBe(2);
      expect((await oku(kontrol)).masteryCount).toBe(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  describe('YASA-E · aynı anda', () => {
    it('iki takılı kimlik parçası TEK tick\'te ikisi de +1', async () => {
      const u = await kullanici('e');
      const a = await sahip(u, await kimlikItemi('TEMPEST_ARASHI_KEYS'));
      const b = await sahip(u, await kimlikItemi('TEMPEST_DENKO_COIL'));
      await tak(u, a, 0);
      await tak(u, b, 1);

      await tick(u, 1);
      expect((await oku(a)).masteryCount).toBe(1);
      expect((await oku(b)).masteryCount).toBe(1);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  describe('YASA-F · sessiz kayıp yok', () => {
    it('artırma düşerse: reject YOK · ERROR olayı VAR · kuyruğa girer · sonraki tick yazar', async () => {
      const u = await kullanici('f');
      const ui = await sahip(u, await kimlikItemi('TETSU_BRAND'));
      await tak(u, ui, 0);

      const hata = jest.spyOn(logger, 'error').mockImplementation(() => logger);
      const bilgi = jest.spyOn(logger, 'info').mockImplementation(() => logger);
      const dusur = jest
        .spyOn(prisma.userItem, 'updateMany')
        .mockRejectedValueOnce(new Error('P2024 simülasyon — havuz zaman aşımı'));
      try {
        await expect(registerIdentityMasteryTick(u)).resolves.toBeUndefined();

        expect((await oku(ui)).masteryCount).toBe(0);
        expect(bekleyenTickSayisi(u)).toBe(1);
        const olaylar = cagrilar(hata).map(c => c[0]);
        expect(olaylar).toContain('identity.mastery.tick_deferred');
        const meta = cagrilar(hata).find(c => c[0] === 'identity.mastery.tick_deferred')![1];
        expect(meta.asama).toBe('increment');
        expect(meta.ids).toEqual([ui]);

        // Sonraki tick: önce mutabakat (+1), sonra kendi tick'i (+1).
        dusur.mockRestore();
        await registerIdentityMasteryTick(u);
        expect((await oku(ui)).masteryCount).toBe(2);
        expect(bekleyenTickSayisi(u)).toBe(0);
        expect(cagrilar(bilgi).map(c => c[0])).toContain('identity.mastery.tick_recovered');
      } finally {
        dusur.mockRestore();
        hata.mockRestore();
        bilgi.mockRestore();
      }
    });

    it('takılı parçalar okunamazsa: reject YOK · `tick_lost` (asama equipped) · kuyruk BOŞ', async () => {
      const u = await kullanici('f2');
      const ui = await sahip(u, await kimlikItemi('TETSU_CORE'));
      await tak(u, ui, 0);

      const hata = jest.spyOn(logger, 'error').mockImplementation(() => logger);
      const dusur = jest
        .spyOn(prisma.userItemEquipment, 'findMany')
        .mockRejectedValueOnce(new Error('bağlantı koptu simülasyonu'));
      try {
        await expect(registerIdentityMasteryTick(u)).resolves.toBeUndefined();
        const kayip = cagrilar(hata).find(c => c[0] === 'identity.mastery.tick_lost');
        expect(kayip).toBeDefined();
        expect(kayip![1].asama).toBe('equipped');
        expect(bekleyenTickSayisi(u)).toBe(0);
        expect((await oku(ui)).masteryCount).toBe(0);
      } finally {
        dusur.mockRestore();
        hata.mockRestore();
      }
    });

    it('eşikte düşen artırma mutabakatla yazılınca YALDIZ da gelir (kapı kurtarılanı görür)', async () => {
      const u = await kullanici('f3');
      const ui = await sahip(u, await kimlikItemi('BUSHIDO_IKKEN_TAIKO'));
      await tak(u, ui, 0);
      await tick(u, GILD_THRESHOLD - 2);

      const hata = jest.spyOn(logger, 'error').mockImplementation(() => logger);
      const dusur = jest
        .spyOn(prisma.userItem, 'updateMany')
        .mockRejectedValueOnce(new Error('simülasyon'));
      try {
        await registerIdentityMasteryTick(u); // düştü → kuyruk
        dusur.mockRestore();
        await cikar(ui); // oyuncu parçayı çıkardı — kazanım yine ONA yazılır
        await registerIdentityMasteryTick(u); // mutabakat: +1 → eşik-1 ... henüz değil
        expect((await oku(ui)).masteryCount).toBe(GILD_THRESHOLD - 1);
        expect((await oku(ui)).gildedAt).toBeNull();
      } finally {
        dusur.mockRestore();
        hata.mockRestore();
      }
    });

    it('tavan: BEKLEYEN_TAVAN dolunca taşan tick `tick_lost` olarak SÖYLENİR, sessizce düşmez', async () => {
      const u = await kullanici('f4');
      const ui = await sahip(u, await kimlikItemi('TEMPEST_KAMINARI_DRUM'));
      await tak(u, ui, 0);

      const hata = jest.spyOn(logger, 'error').mockImplementation(() => logger);
      const dusur = jest.spyOn(prisma.userItem, 'updateMany').mockRejectedValue(new Error('sim'));
      try {
        for (let i = 0; i < BEKLEYEN_TAVAN + 1; i += 1) {
          await registerIdentityMasteryTick(u);
        }
        expect(bekleyenTickSayisi(u)).toBe(BEKLEYEN_TAVAN);
        const kayip = cagrilar(hata).filter(c => c[0] === 'identity.mastery.tick_lost');
        expect(kayip.length).toBeGreaterThanOrEqual(1);
        expect(String(kayip[0][1].sebep)).toContain('tavan');
      } finally {
        dusur.mockRestore();
        hata.mockRestore();
        bekleyenTickleriSifirla();
      }
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  describe('YASA-G · istemciye ulaşır', () => {
    it('liste ucu masteryCount ve gildedAt (ISO) serileştirir', async () => {
      const u = await kullanici('g');
      const ui = await sahip(u, await kimlikItemi('TEMPEST_SUSANOO_BANNER'));
      await tak(u, ui, 0);
      await tick(u, GILD_THRESHOLD);

      const req = { query: { limit: 20 } } as unknown as ListItemRequest;
      const sayfa = await getUserItems(req, u);
      const satir = sayfa.data.find(r => r.id === ui);
      expect(satir).toBeDefined();
      expect(satir!.masteryCount).toBe(GILD_THRESHOLD);
      expect(typeof satir!.gildedAt).toBe('string');
      expect(() => new Date(satir!.gildedAt as string).toISOString()).not.toThrow();
    });
  });
});
