/**
 * ONEGETSU ÜCRETİ COMMIT EDİLİP TUŞ İŞLENMEZSE İADE YOKTU (2026-08-22)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * `LFAService.handleAction` Onegetsu'nun 1.000.000 P1X ücretini KENDİ
 * `$transaction`'ında düşüp COMMIT ediyor. Tuşun kendisi (Redis combo
 * yazımı) ondan SONRA işleniyor ve arada iki dış bağımlılık var:
 * `getLFAState` (Redis) ve `getEquippedItemEffects` (DB).
 *
 * Redis kesintisi, DB hatası ya da **deploy anındaki yeniden başlatma** tam
 * o aralığa denk gelirse: oyuncu 1M P1X öder, hiçbir şey almaz, ve hiçbir
 * telafi yolu yoktur. Kayıp sessizdi — ne log, ne iade, ne alarm.
 *
 * ⚠ LFA MEKANİĞİNE SIFIR TEMAS: combo/drop/tier/quantum/pasif değerlerinin
 * hiçbiri değişmedi. Değişen tek şey ÜCRET MUHASEBESİ — `lfa.socket.ts`
 * drop teslimat düzeltmesiyle aynı sınıf.
 *
 * ═══ NEDEN "ÖNCE İŞLE, SONRA DÜŞ" DEĞİL ══════════════════════════════════
 * O sıra bir yarış açardı: iki eşzamanlı Onegetsu ikisi de yeterli bakiye
 * görür, ikisi de işlenir, ikinci düşüş reddedilince biri BEDAVA olurdu.
 * Doğru çözüm sırayı değiştirmek değil, başarısızlıkta TELAFİ etmek.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Ücret düşülüp akış patlarsa 1M P1X İADE EDİLİR.
 * 2. 🔴 Ücret HİÇ düşülmediyse (ör. yetersiz bakiye) iade YAPILMAZ —
 *    aksi hâlde yoktan para basılırdı.
 * 3. 🔴 İade de düşerse kayıp SESSİZ DEĞİL (`refund_failed`), sayılabilir.
 * 4. Onegetsu DIŞINDAKİ aksiyonlar bu yoldan hiç geçmez.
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

// LFA'nın Redis katmanı — bu suitin konusu Redis DEĞİL, ücret muhasebesi.
// `getLFAState`i patlatabilmek testin TEK kaldıracı: kusur tam o aralıkta.
jest.mock('../../src/features/lfa/lfa.redis', () => ({
  getLFAState: jest.fn(),
  processBiologicalInput: jest.fn(),
}));

jest.mock('../../src/features/lfa/lfa.leaderboard', () => ({
  LFALeaderboardService: { updateScore: jest.fn().mockResolvedValue(undefined) },
}));

import fs from 'fs';
import path from 'path';
import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../../src/core/config/db';
import logger from '../../src/core/config/logger';
import { LFAService } from '../../src/features/lfa/lfa.service';
import { getLFAState, processBiologicalInput } from '../../src/features/lfa/lfa.redis';

const mockedState = getLFAState as jest.Mock;
const mockedInput = processBiologicalInput as jest.Mock;
const KAYNAK = path.join(process.cwd(), 'src/features/lfa/lfa.service.ts');
const UCRET = 1_000_000;

let seq = 0;
const uid = () => `ong${String(++seq).padStart(3, '0')}${Date.now() % 100000}`.slice(0, 30);

async function kur(activityBakiye: number) {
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
  const core = await prisma.memoryCore.create({
    data: { userId: id, p1xBalance: activityBakiye },
  });
  // ⚠ `pool: 'ACTIVITY'` argümanı CROSS modda (varsayılan) MAIN'e yönlenir:
  // `getOperationalPool` → `mode === CROSS ? 'MAIN' : pool`. İlk kurulumum
  // yalnız ACTIVITY havuzu yaratmıştı ve withdraw "insufficient P1X" dedi —
  // kusur sanılırdı, oysa TESTİN kendi zemini eksikti.
  await prisma.memoryCorePoolBalance.create({
    data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: activityBakiye, p1xReserved: 0 },
  });
  return id;
}

/** Kullanıcıya bir master item'ı LFA slotunda kuşandırır. */
async function itemKus(userId: string, itemCode: string, level: number) {
  let item = await prisma.item.findFirst({ where: { itemCode } });
  if (!item) {
    item = await prisma.item.create({
      data: {
        name: itemCode,
        imageUrl: 'https://example.com/i.png',
        itemCode,
        consumable: false,
        description: `lfa fixture ${itemCode}`,
        status: 'ACTIVE',
      },
    });
  }
  const ui = await prisma.userItem.create({ data: { userId, itemId: item.id, level, quantity: 1 } });
  await prisma.userItemEquipment.create({
    data: { userId, userItemId: ui.id, gameSlug: 'lfa', slot: 0 },
  });
  // Efekt önbelleği 30 sn TTL taşıyor — testte taze okuma şart.
  const { invalidateEquippedEffectsCache } = await import('../../src/features/lfa/lfa.service');
  invalidateEquippedEffectsCache(userId);
}

async function bakiye(userId: string) {
  const core = await prisma.memoryCore.findUniqueOrThrow({
    where: { userId },
    include: { poolBalances: true },
  });
  return Number(core.poolBalances.find(p => p.pool === 'MAIN')!.p1xBalance);
}

const saglikliDurum = {
  combo: '10',
  score: '10',
  fire_stacks: '0',
  omegatsu_end_ts: '0',
};

beforeAll(async () => {
  // KARAR 66: Ultimate ödemesi P1X + Gold'u TEK transaction'da yazar; Gold
  // `Item{GOLD}` satırı ister (üretimde tohumdan gelir). Zemin onu taşımalı,
  // yoksa "Item GOLD not found" ödemenin tamamını düşürür — bu da sözleşmenin
  // kendisidir (yarım ödeme yok), test kusuru değil.
  const gold = await prisma.item.findFirst({ where: { itemCode: 'GOLD' } });
  if (!gold) {
    await prisma.item.create({
      data: {
        name: 'Gold',
        imageUrl: 'https://example.com/gold.png',
        itemCode: 'GOLD',
        consumable: false,
        description: 'fixture GOLD',
        status: 'ACTIVE',
      },
    });
  }
});

beforeEach(() => {
  jest.clearAllMocks();
  mockedState.mockResolvedValue(saglikliDurum);
  mockedInput.mockResolvedValue({ ...saglikliDurum, combo: '20', score: '20' });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Onegetsu ücreti — tuş işlenmezse iade edilir', () => {
  it('🔴 VAKUM KORUMASI: sağlıklı akışta ücret GERÇEKTEN düşülüyor', async () => {
    const u = await kur(3_000_000);
    await LFAService.handleAction(u, { action: 'Onegetsu' } as never);
    // Düşüş olmasaydı aşağıdaki telafi testi hiçbir şey kanıtlamazdı.
    expect(await bakiye(u)).toBe(3_000_000 - UCRET);
  }, 30000);

  it('🔴 TUŞ İŞLENEMEZSE 1M P1X İADE EDİLİR', async () => {
    const u = await kur(3_000_000);
    // Ücret commit edildikten SONRA gelen adım patlar (Redis kesintisi /
    // deploy anındaki yeniden başlatma bu şekle sahiptir).
    mockedState.mockRejectedValue(new Error('redis down'));

    await expect(LFAService.handleAction(u, { action: 'Onegetsu' } as never)).rejects.toThrow();

    // Kusurlu hâlde 2.000.000 kalırdı — oyuncu ödedi, hiçbir şey almadı.
    expect(await bakiye(u)).toBe(3_000_000);
  }, 30000);

  it('🔴 ÜCRET HİÇ DÜŞÜLMEDİYSE İADE DE YAPILMAZ — yoktan para basılmaz', async () => {
    // Bakiye yetersiz ⇒ withdraw reddedilir, akış `actionRejected` ile döner.
    const u = await kur(10);
    const sonuc = await LFAService.handleAction(u, { action: 'Onegetsu' } as never);
    expect(sonuc).toMatchObject({ actionRejected: true });
    expect(await bakiye(u)).toBe(10);

    // Ve şimdi akışı patlatalım — yine düşüş olmadığı için iade OLMAMALI.
    const v = await kur(10);
    mockedState.mockRejectedValue(new Error('redis down'));
    await LFAService.handleAction(v, { action: 'Onegetsu' } as never).catch(() => undefined);
    expect(await bakiye(v)).toBe(10); // 1.000.010 olsaydı yoktan para
  }, 30000);

  it('ONEGETSU DIŞINDAKİ AKSİYON bu yoldan geçmez — patlasa da bakiye sabit', async () => {
    const u = await kur(3_000_000);
    mockedState.mockRejectedValue(new Error('redis down'));
    await LFAService.handleAction(u, { action: 'Normal' } as never).catch(() => undefined);
    expect(await bakiye(u)).toBe(3_000_000);
  }, 30000);

  // ── ULTIMATE — AYNI KUSURUN TERS YÖNÜ ────────────────────────────────
  //
  // Onegetsu'da PARA gidiyor mal gelmiyordu. Ultimate'ta MAL (combo) gidiyor
  // para gelmiyor: `processBiologicalInput` combo'yu Redis'te ZATEN tüketiyor,
  // ödeme ondan sonra yapılıyor ve tek `catch` hatayı YUTUYORDU — `p1xEarned`
  // "0" kalıyor, oyuncu combo'sunu kaybettiğini ama karşılığını almadığını
  // öğrenemiyordu. İkiz kuralı: biri kapanınca diğeri aranır.
  describe('Ultimate ödemesi — combo yandıysa sessizce 0 ödenmez', () => {
    it('🔴 VAKUM: sağlıklı akışta Ultimate ödemesi GERÇEKTEN yatıyor', async () => {
      const u = await kur(1_000);
      mockedInput.mockResolvedValue({ ...saglikliDurum, consumed_combo: '500' });
      const r = await LFAService.handleAction(u, { action: 'Ultimate' } as never);
      expect(r?.p1xEarned).toBe('500');
      expect(await bakiye(u)).toBe(1_500);
    }, 30000);

    it('🔴 ULTIMATE_MASTER BONUSU ÖDEMEYE GİRİYOR — yüzde olarak, GOLD cinsinden (KARAR 66)', async () => {
      // Reader kararı (2026-08-22): stat İŞLENSİN. Ölçek YÜZDE — düz çarpan
      // okuması level 0'da bile 20× verirdi ve bir çarpanın tabanı 1 olmalıdır.
      // KARAR 66 (2026-10-07): yüzde sanal $'ı değil GOLD'u öder; sanal $ HAM.
      // Tam nöbet: `tests/lfa/ultimate-gold-bonusu.test.ts`.
      const u = await kur(1_000);
      // level 10 (Ultimate abonelik grant'ı) ⇒ usdMultiplier = 20 + 10×5 = 70
      // ⇒ P1X 1000 (ham) + Gold floor(1000 × 70 / 100) = 700
      await itemKus(u, 'ULTIMATE_MASTER', 10);
      mockedInput.mockResolvedValue({ ...saglikliDurum, consumed_combo: '1000' });

      const r = await LFAService.handleAction(u, { action: 'Ultimate' } as never);
      expect(r?.p1xEarned).toBe('1000');
      expect(r?.goldEarned).toBe('700');
      expect(await bakiye(u)).toBe(1_000 + 1_000);
    }, 30000);

    it('🔴 BONUS AŞAĞI YUVARLANIR — yukarı yuvarlama yoktan para basardı', async () => {
      const u = await kur(1_000);
      await itemKus(u, 'ULTIMATE_MASTER', 0); // usdMultiplier = 20 ⇒ +%20 Gold
      // KARAR 66: 1 combo → 1 P1X (ham); Gold floor(1 × 20 / 100) = 0,2 ⇒ 0.
      // Yukarı yuvarlansaydı her ödemede 1 Gold yoktan basılırdı.
      mockedInput.mockResolvedValue({ ...saglikliDurum, consumed_combo: '1' });
      const r = await LFAService.handleAction(u, { action: 'Ultimate' } as never);
      expect(r?.p1xEarned).toBe('1');
      expect(r?.goldEarned).toBe('0');
      expect(await bakiye(u)).toBe(1_001);
    }, 30000);

    it('ITEM YOKSA BONUS DA YOK — taban davranış bozulmadı', async () => {
      const u = await kur(1_000);
      mockedInput.mockResolvedValue({ ...saglikliDurum, consumed_combo: '1000' });
      const r = await LFAService.handleAction(u, { action: 'Ultimate' } as never);
      expect(r?.p1xEarned).toBe('1000');
    }, 30000);

    it('🔴 ÖDEME BİR KEZ DÜŞERSE YENİDEN DENENİR — combo boşa yanmaz', async () => {
      const u = await kur(1_000);
      mockedInput.mockResolvedValue({ ...saglikliDurum, consumed_combo: '500' });

      // İlk `$transaction` çağrısı düşer, ikincisi geçer.
      const gercek = prisma.$transaction.bind(prisma);
      let cagri = 0;
      const casus = jest
        .spyOn(prisma, '$transaction')
        .mockImplementation(((fn: never) => {
          cagri += 1;
          if (cagri === 1) return Promise.reject(new Error('gecici db hatasi'));
          return gercek(fn as never);
        }) as never);

      const r = await LFAService.handleAction(u, { action: 'Ultimate' } as never);
      casus.mockRestore();

      // Kusurlu hâlde p1xEarned "0" kalır ve bakiye 1.000'de donardı.
      expect(cagri).toBeGreaterThanOrEqual(2); // 🔴 VAKUM: retry GERÇEKTEN koştu
      expect(r?.p1xEarned).toBe('500');
      expect(await bakiye(u)).toBe(1_500);
    }, 30000);

    it('🔴 İKİ DENEME DE DÜŞERSE KAYIP SESSİZ DEĞİL — elle telafi kaydı', async () => {
      const u = await kur(1_000);
      mockedInput.mockResolvedValue({ ...saglikliDurum, consumed_combo: '500' });

      const casus = jest
        .spyOn(prisma, '$transaction')
        .mockRejectedValue(new Error('db down') as never);
      const logCasusu = jest.spyOn(logger, 'error').mockImplementation((() => undefined) as never);

      const r = await LFAService.handleAction(u, { action: 'Ultimate' } as never);
      casus.mockRestore();

      // Ödeme yapılmadı — ama akış ÇÖKMEDİ (combo zaten yandı, oyuncuyu
      // hata ekranına düşürmek bir şey kurtarmaz).
      expect(r?.p1xEarned).toBe('0');
      expect(await bakiye(u)).toBe(1_000);

      // 🔴 Ve kayıp ADIYLA loglandı: elle telafi için gereken alanlarla.
      const cagrilar = logCasusu.mock.calls.map(c => JSON.stringify(c));
      logCasusu.mockRestore();
      expect(cagrilar.some(c => c.includes('lfa.ultimate.deposit.failed'))).toBe(true);
      expect(cagrilar.some(c => c.includes('ELLE TELAFİ'))).toBe(true);
    }, 30000);
  });

  it('🔴 TELAFİ DALI KAYNAKTA DURUYOR — ve iade başarısızlığı SESSİZ değil', () => {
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

    // 🔴 VAKUM: yorum sökücü çalıştı mı (bu dosya kuralı yorumda da yazıyor).
    expect(kod).not.toContain('ARADA İADE YOKTU');
    expect(kod.length).toBeGreaterThan(3000);

    // Bayrak yalnız withdraw BAŞARILI olunca yanar.
    expect(kod).toMatch(/ucret\.dusuldu\s*=\s*true/);
    // Telafi bayrağa KOŞULLU — koşulsuz iade yoktan para basardı.
    expect(kod).toMatch(/if \(ucret\.dusuldu\)/);

    // 🔴 VE TELAFİ EN DIŞTA OLMALI — ilk düzeltmem onu dosyadaki mevcut dış
    // `catch`e bağlamıştı, ama o `try` çok GEÇ başlıyordu:
    // `Promise.all([getLFAState, ...])` kapsamın DIŞINDA kalıyordu, yani
    // kusurun tam gerçekleştiği aralık korunmuyordu. Bir catch'in VAR OLMASI,
    // doğru aralığı sardığı anlamına gelmez.
    const sarmalayici = kod.indexOf('handleActionInner(userId, payload, ucret)');
    const icFonksiyon = kod.indexOf('private static async handleActionInner');
    expect(sarmalayici).toBeGreaterThan(-1);
    expect(icFonksiyon).toBeGreaterThan(sarmalayici); // çağrı, tanımdan ÖNCE
    // İade dalı SARMALAYICIDA, iç fonksiyonda değil.
    expect(kod.indexOf('LFA_ONEGETSU_REFUND')).toBeLessThan(icFonksiyon);
    expect(kod).toMatch(/LFA_ONEGETSU_REFUND/);
    // İade başarısızlığı sayılabilir.
    expect(kod).toMatch(/lfa\.onegetsu\.refund_failed/);
  });

  it('LFA MEKANİĞİNE DOKUNULMADI — ücret sabiti ve config değişmedi', () => {
    const kod = fs.readFileSync(KAYNAK, 'utf-8');
    expect(kod).toMatch(/const ONEGETSU_P1X_COST = 1_000_000;/);
    const cfg = fs.readFileSync(path.join(process.cwd(), 'src/features/lfa/lfa.config.ts'), 'utf-8');
    expect(cfg).toMatch(/BASE_DROP_RATES/);
    expect(cfg).not.toMatch(/REFUND|onegetsuUcretiDusuldu/);
  });
});
