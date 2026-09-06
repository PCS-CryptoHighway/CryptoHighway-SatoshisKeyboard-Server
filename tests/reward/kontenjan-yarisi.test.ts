/**
 * "İLK 10.000" KONTENJANI KİLİTSİZ SAYILIYORDU (2026-08-22)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * `tryGrantEarlyUserReward` slot uygunluğunu şöyle karar veriyordu:
 *     tx.earlyUserReward.count({ where: { segment } })  → if (count < slots)
 *
 * Sayım transaction İÇİNDE ama **kilit almaz**. PostgreSQL varsayılan
 * izolasyonu READ COMMITTED'da bir transaction, diğerinin henüz commit
 * etmemiş satırını GÖRMEZ: iki eşzamanlı istek 9.999'u birlikte okur, ikisi
 * de "slot var" der, ikisi de yazar ⇒ **10.001**.
 *
 * `EarlyUserReward.userId @unique` AYNI kişinin iki kez almasını engeller —
 * ama korunması gereken şey satır değil **SAYI**dır. Unique kısıt farklı iki
 * kullanıcı arasındaki yarışa kör.
 *
 * ⚠ AĞIRLIK: ödül `3.000 Gold + 3 master + ÖMÜR BOYU Basic abonelik`. Her
 * fazladan slot KALICI bir gelir kaybıdır. Ve aşım tam kontenjanın dolduğu
 * anda olur — yani launch'ta, eşzamanlılığın en yüksek olduğu dakikada.
 * *"İlk kohort BİR KEZ gelir."*
 *
 * ═══ NEDEN GLOBAL KİLİT ══════════════════════════════════════════════════
 * Deponun diğer beş advisory kilidi `hashtext(userId)` kullanıyor, çünkü
 * oralarda yarış AYNI kullanıcının iki isteği arasında. Burada yarış İKİ
 * FARKLI kullanıcı arasında — per-user anahtar hiçbir şey korumazdı.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Tek slot kalmışken iki eşzamanlı istek YALNIZ BİRİNE verir.
 * 2. 🔴 Kaybeden istek hata almaz — ödülsüz döner (çıkmaz yok).
 * 3. 🔴 Kilit `count()` çağrılarından ÖNCE alınır (sonra alınması kusuru
 *    kapatmaz — sayım zaten okunmuş olurdu).
 * 4. Kilit GLOBAL bir anahtar taşır, `userId` DEĞİL.
 */
jest.mock('bullmq', () => ({
  Queue: class {
    add = jest.fn().mockResolvedValue(undefined);
    addBulk = jest.fn().mockResolvedValue(undefined);
    close = jest.fn().mockResolvedValue(undefined);
  },
  Worker: class {
    on() {
      return this;
    }
    close = jest.fn().mockResolvedValue(undefined);
  },
}));

jest.mock('../../src/core/config/redis', () => ({
  __esModule: true,
  default: { get: jest.fn(), set: jest.fn(), del: jest.fn(), isOpen: false },
  redisOptions: { url: 'redis://localhost:6379' },
  publisher: { publish: jest.fn().mockResolvedValue(1), setEx: jest.fn().mockResolvedValue('OK') },
  subscriber: { subscribe: jest.fn(), unsubscribe: jest.fn(), isOpen: false },
}));

jest.mock('../../src/features/notification/notification.queue', () => ({
  NOTIFICATION_QUEUE_NAME: 'notification-event-queue',
  notificationQueue: { add: jest.fn().mockResolvedValue(undefined) },
  sendNotificationEvent: jest.fn().mockResolvedValue(undefined),
  sendNotificationEventBulk: jest.fn().mockResolvedValue(undefined),
}));

// 🔴 KONTENJANI TEST EDİLEBİLİR KILAN TEK ŞEY: ön kayıt sayısı mock'lanır.
// `reservedPreRegSlots = min(preRegTotal, 10_000)` ve
// `generalSlots = 10_000 − reservedPreRegSlots`. 9.999 ön kayıt ⇒ GENERAL
// kontenjanı **1**. Böylece 10.000 satır yaratmadan gerçek yarış kurulur.
jest.mock('../../src/features/pre-registration/pre-registration.service', () => ({
  getPreRegistrationCount: jest.fn().mockResolvedValue(9_999),
  isPreRegisteredEmail: jest.fn().mockResolvedValue(false),
}));

import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { tryGrantEarlyUserReward } from '../../src/features/reward/early-user-reward.service';

const KAYNAK = path.join(process.cwd(), 'src/features/reward/early-user-reward.service.ts');

let seq = 0;
const uid = () => `eur${String(++seq).padStart(3, '0')}${Date.now() % 100000}`.slice(0, 30);

async function mkUser(): Promise<string> {
  const id = uid();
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
  return id;
}

/** GENERAL kontenjanını N'e indirmek için var olan slotları doldurur. */
async function generalSlotlariDoldur(adet: number) {
  for (let i = 0; i < adet; i++) {
    const u = await mkUser();
    await prisma.earlyUserReward.create({ data: { userId: u, segment: 'GENERAL' } });
  }
}

/**
 * Ödül yolu gerçek item kayıtlarına dokunur (`addUserItemByCode`). Yoksa
 * `HttpError: Item GOLD not found` ile düşer ve test kendi zemininden
 * patlar — kusur sanılırdı. Mock'lamak yerine SEED ediliyor: ölçülen şey
 * kontenjan yarışı, ama grant yolunun GERÇEKTEN koşması gerekiyor.
 */
beforeAll(async () => {
  for (const kod of ['GOLD', 'FIRE_MASTER', 'KEYBOARD', 'REFINE_MASTER']) {
    const varMi = await prisma.item.findFirst({ where: { itemCode: kod } });
    if (varMi) continue;
    await prisma.item.create({
      data: {
        name: kod,
        imageUrl: 'https://example.com/i.png',
        itemCode: kod,
        consumable: kod === 'GOLD',
        description: `kontenjan fixture ${kod}`,
        status: 'ACTIVE',
      },
    });
  }
}, 60000);

/**
 * Her test KENDİ ZEMİNİNİ kurar. İlk hâlde kurmuyordu ve mutasyon turlarından
 * kalan satırlar bir sonraki koşuda vakum kontrolünü düşürdü — yani suite
 * "kirlendiğinde" kırmızı veriyordu, kod bozulduğunda değil. Bırakılan
 * kalıntı, testin ölçtüğü şeyi sessizce değiştirir.
 */
beforeEach(async () => {
  await prisma.earlyUserReward.deleteMany({});
  await prisma.earlyUserGrantAnchor.deleteMany({});
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Early user kontenjanı — son slot iki kişiye verilmez', () => {
  it('🔴 VAKUM KORUMASI: kontenjan gerçekten 1\'e inmiş ve ödül verilebiliyor', async () => {
    const baslangic = await prisma.earlyUserReward.count({ where: { segment: 'GENERAL' } });
    expect(baslangic).toBe(0); // temiz zemin — kalıntı varsa test yalan söyler

    const u = await mkUser();
    await tryGrantEarlyUserReward(u);
    const satir = await prisma.earlyUserReward.findUnique({ where: { userId: u } });
    expect(satir).not.toBeNull();
    expect(satir!.segment).toBe('GENERAL');
  }, 60000);

  it('🔴 SON SLOT: iki eşzamanlı istek YALNIZ BİRİNE verir', async () => {
    // Zemin `beforeEach`te temizlendi ⇒ GENERAL kontenjanı tam 1 boş slot.
    const kalan = await prisma.earlyUserReward.count({ where: { segment: 'GENERAL' } });
    expect(kalan).toBe(0); // 🔴 VAKUM: kontenjan gerçekten 1 boş slot taşıyor

    const a = await mkUser();
    const b = await mkUser();

    // Kusurlu (kilitsiz) hâlde: ikisi de count=0 okur, ikisi de 0 < 1 der,
    // ikisi de yazar ⇒ 2 satır, yani 10.001'inci kullanıcıya da ömür boyu
    // Basic abonelik.
    await Promise.all([tryGrantEarlyUserReward(a), tryGrantEarlyUserReward(b)]);

    const verilen = await prisma.earlyUserReward.count({ where: { segment: 'GENERAL' } });
    expect(verilen).toBe(1);

    // Ve kaybeden HATA ALMAZ — yukarıdaki `Promise.all` zaten reject etmedi.
    // Yalnız biri satır taşır.
    const satirlar = await prisma.earlyUserReward.findMany({
      where: { userId: { in: [a, b] } },
    });
    expect(satirlar).toHaveLength(1);
  }, 60000);

  it('🔴 KİLİT `count()` ÇAĞRILARINDAN ÖNCE ALINIYOR — sonra almak kusuru kapatmaz', () => {
    const kod = fs
      .readFileSync(KAYNAK, 'utf-8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map(l => {
        const i = l.indexOf('//');
        if (i < 0) return l;
        const once = l.slice(0, i);
        return (once.match(/"/g)?.length ?? 0) % 2 === 1 ? l : once;
      })
      .join('\n');

    // 🔴 VAKUM: yorum sökücü çalıştı mı — bu dosya kuralı YORUMDA da yazıyor.
    expect(kod).not.toContain('KONTENJAN KİLİTSİZ SAYILIYORDU');
    expect(kod.length).toBeGreaterThan(3000);

    // 🔴 KAPSAM DÜZELTMESİ (2026-09-06, 18.14): kural DOSYA GENELİNDE
    // aranıyordu ve bu YANLIŞ bir ölçüydü. Aynı dosyaya kilit GEREKTİRMEYEN
    // salt-okur bir sayaç (`getEarlyUserSlotsUsed`) eklendiğinde ilk
    // `earlyUserReward.count(` kilitten ÖNCE geçti ve nöbet OLMAYAN bir
    // ihlal bildirdi. Kuralın söylediği şey "dosyada sıra" değil,
    // **grant yolunun İÇİNDE sıra**. Ölçü artık o gövdeyle sınırlı
    // (süslü parantez dengeli), yani kapsam metinsel yakınlıkla değil
    // YAPIYLA belirleniyor.
    const govdeBas = kod.indexOf('tryGrantEarlyUserReward');
    expect(govdeBas).toBeGreaterThan(-1);
    const acilis = kod.indexOf('{', govdeBas);
    let derinlik = 0;
    let kapanis = -1;
    for (let i = acilis; i < kod.length; i += 1) {
      if (kod[i] === '{') derinlik += 1;
      else if (kod[i] === '}') {
        derinlik -= 1;
        if (derinlik === 0) {
          kapanis = i;
          break;
        }
      }
    }
    expect(kapanis).toBeGreaterThan(acilis);
    const govde = kod.slice(acilis, kapanis);
    // VAKUM: gövde gerçekten grant yolu mu — boş/yanlış dilim yakalanır.
    expect(govde.length).toBeGreaterThan(1500);

    const kilitG = govde.indexOf('pg_advisory_xact_lock');
    const sayimG = govde.indexOf('earlyUserReward.count(');
    expect(kilitG).toBeGreaterThan(-1);
    expect(sayimG).toBeGreaterThan(-1);
    expect(kilitG).toBeLessThan(sayimG);

    // Dosya genelinde de kilit VAR OLMALI (bu iddia korunuyor).
    const kilit = kod.indexOf('pg_advisory_xact_lock');
    expect(kilit).toBeGreaterThan(-1);

    // Kilit GLOBAL anahtar taşır — `userId` DEĞİL. Per-user anahtar iki
    // FARKLI kullanıcı arasındaki yarışa kördür.
    const satir = kod.slice(kilit - 120, kilit + 120);
    expect(satir).toMatch(/EARLY_USER_SLOT_LOCK/);
    expect(satir).not.toMatch(/hashtext\(\$\{userId\}\)/);
  });
});
