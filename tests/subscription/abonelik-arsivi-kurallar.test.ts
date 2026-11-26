/**
 * #382 · KARAR 183 — ABONELİK ARŞİVİNİN SAF KURALLARI ve YAPISAL ÇİVİLERİ (DB'siz)
 *
 * Davranış izole DB'de ölçülür: `silinen-hesap-abonelik-arsivi.test.ts`.
 * Buradakiler veritabanı İSTEMEZ:
 *  1. `tasinanCapa` — geri kurulan satırın sayaç çapası (teslim edilmiş ayın
 *     paketi yenilenmez, bir sonraki ödemenin paketi kaybolmaz).
 *  2. `diriltmeHali` — geri kurulan satır canlı çıkacak mı (rol kararı).
 *  3. `abonelikAktifMi` ↔ `aktifAbonelikWhere` aynı iki şart.
 *  4. Yapısal: arşiv modeli KİŞİSİZ · göç yalnız ekler ve taban aynası birebir ·
 *     silme arşivi `user.delete`ten ÖNCE yazar · doğrulama yolları arşive "yeni
 *     abonelik" dalından ÖNCE bakar · geri yüklemenin ilk paket çağrısı arşiv
 *     kapısının ARKASINDA · bildirim şablonu EN + TR, sayısız.
 */
import fs from 'fs';
import path from 'path';
import { SubscriptionStatus } from '@prisma/client';
import { diriltmeHali, tasinanCapa } from '../../src/features/subscription/abonelik-arsivi';
import {
  abonelikAktifMi,
  aktifAbonelikWhere,
} from '../../src/features/subscription/subscription.predicate';
import { addMonthsUTC, computeMonthIndex } from '../../src/features/subscription/grant/month-index';
import { NOTIFICATION_TEMPLATES } from '../../src/seed/notification-templates.data';

const KOK = path.join(__dirname, '../..');
const oku = (rel: string) => fs.readFileSync(path.join(KOK, rel), 'utf-8');

/** Yorumlar sökülür: kural KODDA aranır, anlatımda değil. */
const kodu = (rel: string) =>
  oku(rel)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      return i < 0 ? l : l.slice(0, i);
    })
    .join('\n');

const utc = (iso: string) => new Date(`${iso}T10:00:00.000Z`);

describe('tasinanCapa — geri kurulan satırın sayaç çapası', () => {
  it('aylık paket hiç verilmediyse çapa AYNEN taşınır (boş çapa boş kalır)', () => {
    const baslangic = utc('2026-03-10');
    expect(tasinanCapa({ startsAt: baslangic, grantAnchorAt: null, lastMonthlyIndex: null })).toBeNull();
    const capa = utc('2026-04-02');
    expect(tasinanCapa({ startsAt: baslangic, grantAnchorAt: capa, lastMonthlyIndex: null })).toEqual(capa);
    expect(tasinanCapa({ startsAt: baslangic, grantAnchorAt: capa, lastMonthlyIndex: 0 })).toEqual(capa);
  });

  it('🔴 verilmiş son ay SIRA 0 olur, bir sonraki faturalama günü SIRA 1', () => {
    const baslangic = utc('2026-03-10');
    // Silinen hesap 3. ayın paketini almıştı (10 Haziran).
    const capa = tasinanCapa({ startsAt: baslangic, grantAnchorAt: null, lastMonthlyIndex: 3 })!;

    expect(capa).toEqual(utc('2026-06-10'));
    // Teslim edilmiş ayın içinde: cron da bildirim yolu da paket vermez.
    expect(computeMonthIndex(capa, utc('2026-06-10'))).toBe(0);
    expect(computeMonthIndex(capa, utc('2026-07-09'))).toBe(0);
    // Sonraki faturalama günü: yeni ödemenin paketi.
    expect(computeMonthIndex(capa, utc('2026-07-10'))).toBe(1);
    // Çapa taşınmasaydı bugünkü sıra defterde karşılığı olmayan 3 olurdu.
    expect(computeMonthIndex(baslangic, utc('2026-06-20'))).toBe(3);
  });

  it('kaydırılmış çapa (süresi geçmiş dönüş) varsa hesap ONDAN yürür, `startsAt`ten değil', () => {
    const capa = utc('2026-05-20');
    expect(
      tasinanCapa({ startsAt: utc('2026-01-01'), grantAnchorAt: capa, lastMonthlyIndex: 2 }),
    ).toEqual(addMonthsUTC(capa, 2));
  });

  it('ay sonu kırpması tek yerden (`addMonthsUTC`): 31 Ocak + 1 ay = 28 Şubat', () => {
    expect(
      tasinanCapa({ startsAt: utc('2026-01-31'), grantAnchorAt: null, lastMonthlyIndex: 1 }),
    ).toEqual(utc('2026-02-28'));
  });
});

describe('diriltmeHali — geri kurulan satır canlı çıkacak mı', () => {
  const simdi = utc('2026-11-27');
  const ileri = utc('2026-12-20');
  const gecmis = utc('2026-11-01');
  const A = SubscriptionStatus.ACTIVE;
  const E = SubscriptionStatus.EXPIRED;

  // [arşivdeki son işlem, durum, bitiş, sunulan işlem] → [tekrar, arşiv canlı, canlı olacak]
  type Satir = [string | null, SubscriptionStatus, Date | null, string, boolean, boolean, boolean];
  const TABLO: Satir[] = [
    ['T1', A, ileri, 'T1', true, true, true],
    ['T1', A, null, 'T1', true, true, true],
    ['T1', A, gecmis, 'T1', true, false, false],
    ['T1', E, ileri, 'T1', true, false, false],
    ['T1', E, gecmis, 'T2', false, false, true],
    ['T1', A, ileri, 'T2', false, true, true],
    // Son işlemi bilinmeyen arşiv satırı hiçbir işlemin "tekrarı" sayılmaz.
    [null, E, gecmis, 'T1', false, false, true],
  ];

  it.each(TABLO)(
    'son=%s durum=%s bitiş=%s sunulan=%s → tekrar=%s arşivCanlı=%s canlıOlacak=%s',
    (son, durum, bitis, sunulan, tekrar, arsivCanli, canliOlacak) => {
      expect(
        diriltmeHali({ latestTransactionId: son, status: durum, expiresAt: bitis }, sunulan, simdi),
      ).toEqual({ tekrar, arsivCanli, canliOlacak });
    },
  );
});

describe('abonelikAktifMi ↔ aktifAbonelikWhere — aynı iki şart', () => {
  const simdi = utc('2026-11-27');

  it('🔴 sorgu yüklemi iki şartı taşır: ACTIVE ve (bitiş yok ya da bitiş > şimdi)', () => {
    expect(aktifAbonelikWhere(simdi)).toEqual({
      status: SubscriptionStatus.ACTIVE,
      OR: [{ expiresAt: null }, { expiresAt: { gt: simdi } }],
    });
  });

  it('🔴 bellek içi yüklem aynı satırlara aynı cevabı verir', () => {
    const cevap = (status: SubscriptionStatus, expiresAt: Date | null) =>
      abonelikAktifMi({ status, expiresAt }, simdi);
    expect(cevap(SubscriptionStatus.ACTIVE, null)).toBe(true);
    expect(cevap(SubscriptionStatus.ACTIVE, new Date(simdi.getTime() + 1))).toBe(true);
    // `gt`: tam şu an biten abonelik canlı DEĞİLDİR.
    expect(cevap(SubscriptionStatus.ACTIVE, simdi)).toBe(false);
    expect(cevap(SubscriptionStatus.ACTIVE, new Date(simdi.getTime() - 1))).toBe(false);
    for (const durum of Object.values(SubscriptionStatus)) {
      if (durum === SubscriptionStatus.ACTIVE) continue;
      expect(`${durum}:${cevap(durum, null)}`).toBe(`${durum}:false`);
    }
  });
});

describe('YAPISAL — arşiv modeli, göç, taban aynası', () => {
  const sema = oku('prisma/schema.prisma');
  const goc = oku('prisma/migrations/20261127120000_subscription_archive/migration.sql')
    .split('\n')
    .map(l => l.replace(/--.*$/, ''))
    .join('\n');
  const taban = oku('prisma/migrations/0_baseline/migration.sql');

  const model = sema.match(/model\s+SubscriptionArchive\s*\{([\s\S]*?)\n\}/);
  const alanlar = (model?.[1] ?? '')
    .split('\n')
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('///') && !l.startsWith('@@'))
    .map(l => l.split(/\s+/)[0]);

  /** `CREATE TABLE … "SubscriptionArchive" ( … );` gövdesindeki sütun satırları. */
  const sutunlar = (sql: string): string[] => {
    const m = sql.match(/CREATE TABLE(?: IF NOT EXISTS)? "SubscriptionArchive" \(([\s\S]*?)\n\);/);
    return (m?.[1] ?? '')
      .split('\n')
      .map(l => l.trim().replace(/,$/, ''))
      .filter(l => l.startsWith('"'));
  };

  it('🔴 VAKUM: model, göç ve taban gerçekten okundu', () => {
    expect(model).not.toBeNull();
    expect(alanlar.length).toBeGreaterThanOrEqual(15);
    expect(sutunlar(goc).length).toBe(alanlar.length);
    expect(taban.length).toBeGreaterThan(50_000);
  });

  it('🔴 arşiv KİŞİSİZ: hesaba işaret edebilecek hiçbir sütun yok', () => {
    // `tests/user/fksiz-tablo-kapsami.test.ts` kimlik deseninin aynısı + `userId`.
    const kimlikGibi = alanlar.filter(a =>
      /^userId$|(?:[Uu]ser|owner|sender|reporter|blocker|blocked|host|player|challenger|opponent|inviter|invitee|winner|recipient)\w*Id$|email|username/i.test(
        a,
      ),
    );
    expect(kimlikGibi).toEqual([]);
    expect(model![1]).not.toMatch(/@relation/); // hiçbir tabloya bağ da yok
  });

  it('arşiv, doğrulama yolunun okuduğu alanları taşır', () => {
    expect(alanlar).toEqual(
      expect.arrayContaining([
        'originalTransactionId',
        'latestTransactionId',
        'platform',
        'subscriptionPlanId',
        'status',
        'startsAt',
        'expiresAt',
        'grantAnchorAt',
        'firstPurchaseGrantedAt',
        'lastMonthlyIndex',
        'archivedAt',
        'reason',
        'reboundAt',
      ]),
    );
    expect(model![1]).toMatch(/@@index\(\[platform, originalTransactionId\]\)/);
  });

  it('🔴 göç YALNIZ EKLER ve idempotenttir', () => {
    expect(goc).toMatch(/CREATE TABLE IF NOT EXISTS "SubscriptionArchive"/);
    expect(goc.match(/CREATE TABLE (?!IF NOT EXISTS)/g) ?? []).toEqual([]);
    expect(goc.match(/CREATE (UNIQUE )?INDEX (?!IF NOT EXISTS)/g) ?? []).toEqual([]);
    expect(goc.match(/CREATE INDEX IF NOT EXISTS/g)).toHaveLength(2);
    expect(goc).not.toMatch(
      /\bDROP\b|\bRENAME\b|\bALTER\b|\bTRUNCATE\b|\bDELETE\b|\bUPDATE\b|\bINSERT\b|\bCREATE\s+TYPE\b/i,
    );
  });

  it('🔴 şema ↔ göç ↔ taban aynası: aynı sütunlar, aynı tipler', () => {
    const gocSutun = sutunlar(goc);
    expect(gocSutun.map(s => s.match(/^"(\w+)"/)![1]).sort()).toEqual([...alanlar].sort());
    expect(sutunlar(taban)).toEqual(gocSutun);
    for (const indeks of [
      '"SubscriptionArchive_platform_originalTransactionId_idx" ON "SubscriptionArchive"("platform", "originalTransactionId")',
      '"SubscriptionArchive_archivedAt_idx" ON "SubscriptionArchive"("archivedAt")',
    ]) {
      expect(goc).toContain(`CREATE INDEX IF NOT EXISTS ${indeks}`);
      expect(taban).toContain(`CREATE INDEX ${indeks}`);
    }
  });
});

describe('YAPISAL — yazıcı ve okuyucuların yeri', () => {
  it('🔴 silme: abonelik arşivi `user.delete`ten ÖNCE ve aynı transaction içinde yazılır', () => {
    const silme = kodu('src/features/user/user.service.ts');
    const islemBasi = silme.indexOf('await prisma.$transaction(async tx => {', silme.indexOf('export async function deleteUser'));
    const arsiv = silme.indexOf('await abonelikleriArsivle(tx, id)');
    const sil = silme.indexOf('await tx.user.delete({ where: { id } })');
    expect(islemBasi).toBeGreaterThan(-1);
    expect(arsiv).toBeGreaterThan(islemBasi);
    expect(sil).toBeGreaterThan(arsiv);
  });

  it('🔴 satın alma: arşive, canlı satır aramasından SONRA ve "yeni abonelik" dalından ÖNCE bakılır', () => {
    const s = kodu('src/features/subscription/subscription-purchase.service.ts');
    const canliArama = s.indexOf('tx.userSubscription.findUnique');
    const arsiv = s.indexOf('await arsivdenDirilt(tx,');
    const mevcutDal = s.indexOf('if (existing) {');
    const yeniAbonelik = s.indexOf('tx.userSubscription.create(');
    expect(canliArama).toBeGreaterThan(-1);
    expect(arsiv).toBeGreaterThan(canliArama);
    expect(mevcutDal).toBeGreaterThan(arsiv);
    expect(yeniAbonelik).toBeGreaterThan(mevcutDal);
    // Dosyada ilk paketi veren TEK çağrı "yeni abonelik" dalındadır.
    expect(s.split('reason: SubscriptionGrantReason.FIRST_PURCHASE').length - 1).toBe(1);
    expect(s.indexOf('reason: SubscriptionGrantReason.FIRST_PURCHASE')).toBeGreaterThan(yeniAbonelik);
  });

  it('🔴 geri yükleme: ilk paket çağrısı arşiv kapısının ARKASINDA; arşive "yeni abonelik"ten ÖNCE bakılır', () => {
    const s = kodu('src/features/subscription/subscription-restore.service.ts');
    const fn = s.slice(s.indexOf('const geriYuklemedePaketiVer'), s.indexOf('export const restoreSubscription'));
    const kapi = fn.indexOf('await ilkPaketArsivdeVerilmis(tx, PaymentProvider.GOOGLE, originalTransactionId)');
    const paket = fn.indexOf('await grantTierRewards(');
    expect(kapi).toBeGreaterThan(-1);
    expect(paket).toBeGreaterThan(kapi);
    // İlk paketi veren başka çağrı yok: her yol bu fonksiyondan geçer.
    expect(s.split('grantTierRewards(').length - 1).toBe(1);

    const arsiv = s.indexOf('arsivdenDirilt(tx,');
    const yeniAbonelik = s.indexOf('tx.userSubscription.create(');
    expect(arsiv).toBeGreaterThan(-1);
    expect(yeniAbonelik).toBeGreaterThan(arsiv);
  });

  it('🔴 geri kurma paket VERMEZ: arşiv modülü grant servisini çağırmaz', () => {
    const s = kodu('src/features/subscription/abonelik-arsivi.ts');
    expect(s).not.toMatch(/grantTierRewards|subscription-grant\.service/);
    // Arşive hesap kimliği yazan bir satır da yok.
    const arsivYazimi = s.slice(s.indexOf('tx.subscriptionArchive.createMany'));
    expect(s.indexOf('tx.subscriptionArchive.createMany')).toBeGreaterThan(-1);
    expect(s.slice(s.indexOf('const satirlar ='), s.indexOf('tx.subscriptionArchive.createMany'))).not.toMatch(
      /userId/,
    );
    expect(arsivYazimi.slice(0, 80)).toMatch(/data: satirlar/);
    expect(s).toMatch(/subscriptionArchive\.update\(\{\s*where: \{ id: arsiv\.id \},\s*data: \{ reboundAt: simdi \},?\s*\}\)/);
  });
});

describe('bildirim şablonu — `subscription_rebound`', () => {
  const sablon = NOTIFICATION_TEMPLATES.find(t => t.key === 'subscription_rebound');

  it('🔴 seed listesinde, EN + TR, varışı var', () => {
    expect(sablon).toBeDefined();
    expect(sablon!.variants.map(v => v.locale).sort()).toEqual(['en-US', 'tr-TR']);
    expect(sablon!.deepLink).toBe('/store');
    // Koddaki gönderim bu anahtarı kullanır (sözleşme nöbeti de tarar).
    expect(kodu('src/features/subscription/abonelik-arsivi.ts')).toMatch(
      /templateKey: 'subscription_rebound'/,
    );
  });

  it('cümle yalnız olanı söyler: sayı yok, yer tutucu yok, iki dilde de dolu', () => {
    for (const v of sablon!.variants) {
      const metin = `${v.title} ${v.body}`;
      expect(v.title.trim().length).toBeGreaterThan(5);
      expect(v.body.trim().length).toBeGreaterThan(20);
      expect(metin).not.toMatch(/\d/);
      expect(metin).not.toMatch(/\{\{/);
    }
  });
});
