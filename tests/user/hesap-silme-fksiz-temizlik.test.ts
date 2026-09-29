/**
 * K-12 · HESAP SİLİNCE FK'SIZ SATIRLAR DA GİDER (KUŞAK 0.3, 2026-08-29)
 *
 * ═══ KUSURUN ŞEKLİ: KURAL BİR YÜZEYDE ÇİVİLİ, İKİZİNDE HİÇ YOK ══════════
 * `FKLESS_USER_TABLES` 2026-08-09'da yazıldı ve döngüsü YALNIZ
 * `pruneGuestUser`ın içine gömüldü. `deleteUser` — yani GERÇEK bir oyuncunun
 * hesabını silen yol — o listeye HİÇ dokunmuyordu. 22 tablonun satırları
 * (EconomyMutation · AnalyticsEvent · UiErrorLog · UserSegment …) hesap
 * silindikten sonra `userId` ile yaşamaya devam ediyordu.
 *
 * Gizlilik Politikası §5: *"kişisel verileriniz kalıcı olarak silinir."*
 * O cümle bu 22 tablo için KARŞILIKSIZDI ([[feedback_muhur_kapsami_tiptir]]).
 *
 * ═══ VE MEVCUT NÖBET YALANCI YEŞİLDİ ═════════════════════════════════════
 * `fksiz-tablo-kapsami.test.ts` şunu soruyordu: *"tablo LİSTEDE var mı?"*
 * Sorması gereken: *"SİLME YOLU listeyi KULLANIYOR mu?"* Bir listenin var
 * olması, onun işlediği anlamına gelmez ([[feedback_var_olmak_anlamli_degil]]).
 *
 * ⇒ Bu nöbet YAPI değil DAVRANIŞ ölçer: gerçek DB'ye satır yazar, hesabı
 * gerçekten siler, kalıntıyı sayar.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { deleteUser } from '../../src/features/user/user.service';
import { FKLESS_USER_TABLES } from '../../src/features/user/guest-prune.service';
import { setSecureContext } from '../../src/core/config/context';

const EK = `del${Date.now()}`.slice(0, 12);

/** Hesabı sahibi olarak siler — uç bu bağlamla çağrılır (self-delete). */
function kendiHesabiniSil(userId: string): Promise<void> {
  return setSecureContext(
    { userId, roles: ['USER'], permissions: [] },
    () => deleteUser(userId),
  ) as Promise<void>;
}

async function hesapKur(id: string): Promise<void> {
  await prisma.user.create({
    data: {
      id,
      username: id,
      email: `${id}@t.local`,
      identities: {},
      provider: 'password',
      platform: 'IOS',
      status: 'ACTIVE',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
}

/**
 * FK'sız tablolara GERÇEK satır yazar.
 *
 * ⚠ Beşi de listenin farklı köşelerinden seçildi (Kasa defteri · ekonomi defteri ·
 * telemetri · hata günlüğü · segment) — hepsi aynı feature'dan seçilseydi
 * tek bir `deleteMany` çalışıp gerisi ölçülmeden kalırdı.
 */
async function fksizSatirlariYaz(userId: string): Promise<void> {
  await prisma.economyMutation.create({
    data: {
      userId,
      kind: 'GENERIC_REWARD',
      source: 'SYSTEM',
      deltaP1x: 0,
      deltaGold: 0,
      idempotencyKey: `k12:${userId}`,
    },
  });
  await prisma.analyticsEvent.create({
    data: { userId, name: 'k12_test_event', platform: 'ios' },
  });
  await prisma.uiErrorLog.create({
    data: { userId, message: 'k12 test' },
  });
  await prisma.userSegment.create({
    data: { userId, lifetimeSpendUsd: 0 },
  });
  // Donmuş defter (KARAR 27a Kasa): silme yalnız hesap silme transaction'ının dar
  // istisnasıyla geçer — göç 20261008120000. Satır GERÇEK kısıtlarla yazılır.
  await prisma.coinKasaIslemi.create({
    data: {
      userId, coinSymbol: 'SOL', side: 'BUY', quantityE8: 1n, priceP1x: 1, tickAt: new Date(),
      exactP1x: 1, grossP1x: 1n, feeP1x: 0n, netP1x: 1n, clientKey: `k12:${userId}`,
    },
  });
}

beforeAll(async () => {
  await resetDatabase();
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('K-12 · hesap silme, FK\'sız kalıntı bırakmaz', () => {
  it('🔴 VAKUM KORUMASI: satırlar GERÇEKTEN yazıldı (yoksa "0 kaldı" hüküm vermez)', async () => {
    const UID = `${EK}vak`;
    await hesapKur(UID);
    await fksizSatirlariYaz(UID);

    const dolu = [];
    for (const t of FKLESS_USER_TABLES) {
      if ((await t.count(UID)) > 0) dolu.push(t.name);
    }
    // Beş tablo dolu olmalı — sıfırsa fikstür yazmamıştır ve aşağıdaki
    // "hepsi 0" iddiası bedavaya yeşil kalırdı ([[feedback_vakum_basari]]).
    expect(dolu.sort()).toEqual([
      'AnalyticsEvent',
      'CoinKasaIslemi',
      'EconomyMutation',
      'UiErrorLog',
      'UserSegment',
    ]);
  }, 60000);

  it('🔴 BRIEF KRİTERİ: hesap silinince 22 tablonun HİÇBİRİNDE kalıntı kalmaz', async () => {
    const UID = `${EK}sil`;
    await hesapKur(UID);
    await fksizSatirlariYaz(UID);

    await kendiHesabiniSil(UID);

    expect(await prisma.user.findUnique({ where: { id: UID } })).toBeNull();

    const kalinti: Array<{ tablo: string; satir: number }> = [];
    for (const t of FKLESS_USER_TABLES) {
      const n = await t.count(UID);
      if (n > 0) kalinti.push({ tablo: t.name, satir: n });
    }
    expect({
      kalinti,
      neden:
        'Gizlilik Politikası §5 "kişisel verileriniz kalıcı olarak silinir" ' +
        'diyor; FK\'sız bir tabloda kalan userId o cümleyi çürütür.',
    }).toMatchObject({ kalinti: [] });
  }, 60000);

  it('BAŞKA HESABIN SATIRINA DOKUNMAZ — süpürme kullanıcıya kapılı', async () => {
    const SILINEN = `${EK}s2`;
    const KALAN = `${EK}k2`;
    await hesapKur(SILINEN);
    await hesapKur(KALAN);
    await fksizSatirlariYaz(SILINEN);
    await fksizSatirlariYaz(KALAN);

    await kendiHesabiniSil(SILINEN);

    // Komşu hesabın beşi de yerinde: `deleteMany` `where: { userId }`
    // taşımasaydı bu test kırılırdı — kapsamı ölçen tek iddia budur.
    const kalan: string[] = [];
    for (const t of FKLESS_USER_TABLES) {
      if ((await t.count(KALAN)) > 0) kalan.push(t.name);
    }
    expect(kalan.sort()).toEqual([
      'AnalyticsEvent',
      'CoinKasaIslemi',
      'EconomyMutation',
      'UiErrorLog',
      'UserSegment',
    ]);
  }, 60000);

  it('MALİ ARŞİV KORUNUR — silme, iade eşleştirmesini bozmaz', async () => {
    // `deleteUser`ın 2026-08-21 kararı: satın alma özeti KİMLİKSİZ arşive
    // taşınır. FK'sız süpürme o kararın ÜSTÜNE eklendi; ezmediği ölçülür
    // (iki koruma aynı transaction'da, biri diğerini yutmamalı).
    const UID = `${EK}ars`;
    await hesapKur(UID);
    const TX = `k12-tx-${UID}`;
    await prisma.purchase.create({
      data: {
        userId: UID,
        transactionId: TX,
        provider: 'APPLE',
        type: 'TOPUP',
        status: 'COMPLETED',
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any,
    });

    await kendiHesabiniSil(UID);

    const arsiv = await prisma.purchaseArchive.findFirst({
      where: { transactionId: TX },
      select: { transactionId: true, reason: true },
    });
    expect(arsiv).toMatchObject({ transactionId: TX, reason: 'account_deleted' });
  }, 60000);
});

describe('K-12 · kural TEK GEÇİŞTE — döngü ikinci kez yazılamaz', () => {
  it('her iki silme yolu da `purgeFklessUserRows` çağırır', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const fs = require('fs');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const path = require('path');
    const oku = (r: string) =>
      fs
        .readFileSync(path.join(process.cwd(), r), 'utf-8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .split('\n')
        .map((l: string) => (l.trimStart().startsWith('//') ? '' : l))
        .join('\n');

    const silme = oku('src/features/user/user.service.ts');
    const budama = oku('src/features/user/guest-prune.service.ts');

    expect({
      hesapSilmeCagiriyor: /purgeFklessUserRows\s*\(/.test(silme),
      misafirBudamaCagiriyor: /purgeFklessUserRows\s*\(/.test(budama),
      // Ve döngü İKİNCİ kez yazılmamış: `FKLESS_USER_TABLES` üzerinde
      // `for` yalnız ortak fonksiyonun içinde kalmalı.
      ikinciDongu: (budama.match(/for\s*\(const\s+\w+\s+of\s+FKLESS_USER_TABLES/g) ?? []).length,
      neden:
        'İki kopya bir gün ayrışır ve biri sessizce açık kalır — bu kusur ' +
        'tam olarak öyle doğdu (misafir yolu temizliyordu, hesap silme değil).',
    }).toMatchObject({
      hesapSilmeCagiriyor: true,
      misafirBudamaCagiriyor: true,
      ikinciDongu: 1,
    });
  });
});
