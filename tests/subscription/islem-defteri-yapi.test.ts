/**
 * #533 · ABONELİK İŞLEM DEFTERİ — YAPISAL ÇİVİLER (DB'siz)
 *
 * Davranış izole DB'de ölçülür: `islem-tek-paket.test.ts` (sözleşme) ve
 * `islem-defteri.test.ts` (mekanizma). Buradakiler veritabanı İSTEMEZ; kaynak
 * metne bakar ve davranış testinin kanıtlayamadığını çiviler:
 *
 *  1. Defter modeli KİŞİSİZ; işlem başına TEK satır şemada ve göçte kısıt.
 *  2. Göç yalnız ekler, idempotent; `0_baseline` aynası birebir.
 *  3. Mağaza işlemi karşılığı paket veren HER çağrı işlemi geçirir; mağaza
 *     işlemi olmayan iki yol (cron · kurucu hediyesi) geçirmez — sınır yazılı.
 *  4. Kilit sırası: işlem kilidi abonelik satırına dokunulmadan ÖNCE (iki uçta
 *     da) ve `grantTierRewards` içinde sıra kilidinden ÖNCE alınır. Davranış
 *     testi kilidin YERİNİ kanıtlamaz (iki kısa transaction sıraya girip yarış
 *     hiç doğmayabilir; emsal `grant-race.test.ts`).
 */
import fs from 'fs';
import path from 'path';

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

const GOC_YOLU = 'prisma/migrations/20261127130000_subscription_transaction_ledger/migration.sql';
const TABLO = 'SubscriptionTransactionLedger';

describe('YAPISAL — defter modeli, göç, taban aynası', () => {
  const sema = oku('prisma/schema.prisma');
  const goc = oku(GOC_YOLU)
    .split('\n')
    .map(l => l.replace(/--.*$/, ''))
    .join('\n');
  const taban = oku('prisma/migrations/0_baseline/migration.sql');

  const model = sema.match(new RegExp(`model\\s+${TABLO}\\s*\\{([\\s\\S]*?)\\n\\}`));
  const alanlar = (model?.[1] ?? '')
    .split('\n')
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('///') && !l.startsWith('@@'))
    .map(l => l.split(/\s+/)[0]);

  const sutunlar = (sql: string): string[] => {
    const m = sql.match(new RegExp(`CREATE TABLE(?: IF NOT EXISTS)? "${TABLO}" \\(([\\s\\S]*?)\\n\\);`));
    return (m?.[1] ?? '')
      .split('\n')
      .map(l => l.trim().replace(/,$/, ''))
      .filter(l => l.startsWith('"'));
  };

  it('🔴 VAKUM: model, göç ve taban gerçekten okundu', () => {
    expect(model).not.toBeNull();
    expect(alanlar).toEqual([
      'id',
      'platform',
      'transactionId',
      'originalTransactionId',
      'grantReason',
      'grantMonthIndex',
      'grantTierLevel',
      'grantedAt',
      'source',
      'seenAt',
    ]);
    expect(sutunlar(goc).length).toBe(10);
    expect(taban.length).toBeGreaterThan(50_000);
  });

  it('🔴 defter KİŞİSİZ: hesaba işaret edebilecek hiçbir sütun yok, hiçbir tabloya bağ yok', () => {
    // `abonelik-arsivi-kurallar.test.ts` / `fksiz-tablo-kapsami.test.ts` kimlik deseninin aynısı.
    const kimlikGibi = alanlar.filter(a =>
      /^userId$|(?:[Uu]ser|owner|sender|reporter|blocker|blocked|host|player|challenger|opponent|inviter|invitee|winner|recipient)\w*Id$|email|username/i.test(
        a,
      ),
    );
    expect(kimlikGibi).toEqual([]);
    // Satır kimliği taşıyan sütun da yok: hesap silinince işaret edeceği satır da silinir.
    expect(alanlar.filter(a => /subscriptionId/i.test(a))).toEqual([]);
    expect(model![1]).not.toMatch(/@relation/);
  });

  it('🔴 İŞLEM BAŞINA TEK SATIR — kural şemada ve veritabanında kısıttır (kod disiplini değil)', () => {
    expect(model![1]).toMatch(/@@unique\(\[platform, transactionId\]\)/);
    expect(goc).toContain(
      `CREATE UNIQUE INDEX IF NOT EXISTS "${TABLO}_platform_transactionId_key" ON "${TABLO}"("platform", "transactionId")`,
    );
    expect(taban).toContain(
      `CREATE UNIQUE INDEX "${TABLO}_platform_transactionId_key" ON "${TABLO}"("platform", "transactionId")`,
    );
  });

  it('paket alanları boş bırakılabilir: "görüldü, paket bağlanmadı" ayrı bir hâldir', () => {
    const satir = (ad: string) => model![1].split('\n').find(l => l.trim().startsWith(`${ad} `)) ?? '';
    expect(satir('grantReason')).toMatch(/SubscriptionGrantReason\?/);
    expect(satir('grantMonthIndex')).toMatch(/Int\?/);
    expect(satir('grantTierLevel')).toMatch(/Int\?/);
    expect(satir('grantedAt')).toMatch(/DateTime\?/);
    // İlk görülme anı ve yolu ise her satırda vardır.
    expect(satir('seenAt')).toMatch(/DateTime\s+@default\(now\(\)\)/);
    expect(satir('source')).toMatch(/String(?!\?)/);
  });

  it('🔴 göç YALNIZ EKLER ve idempotenttir', () => {
    expect(goc).toMatch(new RegExp(`CREATE TABLE IF NOT EXISTS "${TABLO}"`));
    expect(goc.match(/CREATE TABLE (?!IF NOT EXISTS)/g) ?? []).toEqual([]);
    expect(goc.match(/CREATE (UNIQUE )?INDEX (?!IF NOT EXISTS)/g) ?? []).toEqual([]);
    expect(goc.match(/CREATE (UNIQUE )?INDEX IF NOT EXISTS/g)).toHaveLength(2);
    expect(goc).not.toMatch(
      /\bDROP\b|\bRENAME\b|\bALTER\b|\bTRUNCATE\b|\bDELETE\b|\bUPDATE\b|\bINSERT\b|\bCREATE\s+TYPE\b/i,
    );
  });

  it('🔴 şema ↔ göç ↔ taban aynası: aynı sütunlar, aynı tipler, aynı indeks adları', () => {
    const gocSutun = sutunlar(goc);
    expect(gocSutun.map(s => s.match(/^"(\w+)"/)![1]).sort()).toEqual([...alanlar].sort());
    expect(sutunlar(taban)).toEqual(gocSutun);
    // Prisma ikincil indeks adını 63 bayta kırpar; ad şemadan türeyenle aynı olmalı.
    const indeks = `"${TABLO}_platform_originalTransactionI_idx" ON "${TABLO}"("platform", "originalTransactionId")`;
    expect(indeks.match(/^"([^"]+)"/)![1]).toHaveLength(63);
    expect(goc).toContain(`CREATE INDEX IF NOT EXISTS ${indeks}`);
    expect(taban).toContain(`CREATE INDEX ${indeks}`);
    expect(model![1]).toMatch(/@@index\(\[platform, originalTransactionId\]\)/);
  });
});

describe('YAPISAL — paket veren çağrılar işlemi geçirir', () => {
  /** `grantTierRewards(` çağrılarının gövdeleri (kapanış `tx,\n … );`ye kadar). */
  const cagrilar = (s: string): string[] => {
    const cikti: string[] = [];
    let i = s.indexOf('grantTierRewards(');
    while (i >= 0) {
      cikti.push(s.slice(i, s.indexOf(');', i)));
      i = s.indexOf('grantTierRewards(', i + 1);
    }
    return cikti;
  };

  it('🔴 satın alma ucu: üç paket çağrısı da (ilk paket · yükseltme · süresi geçmiş dönüş) işlemi geçirir', () => {
    const s = kodu('src/features/subscription/subscription-purchase.service.ts');
    const c = cagrilar(s);
    expect(c).toHaveLength(3); // vakum: üç çağrı gerçekten bulundu
    for (const govde of c) expect(govde).toMatch(/\n\s+islem,\n/);
    expect(c.map(g => g.match(/reason: SubscriptionGrantReason\.(\w+)/)![1]).sort()).toEqual([
      'FIRST_PURCHASE',
      'MONTHLY_RENEWAL',
      'UPGRADE',
    ]);
    // İşlem, doğrulamanın döndürdüğü kimliktir — istek gövdesinden gelen bir değer değil.
    expect(s).toMatch(
      /const islem: MagazaIslemi = \{\s*platform: provider,\s*transactionId: validationResult\.transactionId,\s*originalTransactionId,\s*kaynak: 'purchase',\s*\};/,
    );
  });

  it('🔴 geri yükleme ucu: ilk paket çağrısı geri yüklenen işlemi geçirir', () => {
    const s = kodu('src/features/subscription/subscription-restore.service.ts');
    const c = cagrilar(s);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatch(/\n\s+islem,\n/);
    expect(s).toMatch(
      /const islem: MagazaIslemi = \{\s*platform: PaymentProvider\.GOOGLE,\s*transactionId: islemKimligi,\s*originalTransactionId,\s*kaynak: 'restore',\s*\};/,
    );
    // İki çağıran da doğrulanmış işlem kimliğini verir.
    expect(s.match(/originalTransactionId,\s*validationResult\.transactionId,\s*tx,\s*\);/g)).toHaveLength(2);
  });

  it('🔴 Apple yenileme bildirimi: aylık paket yenilemenin KENDİ işlemine bağlanır', () => {
    const s = kodu('src/features/subscription/subscription.service.ts');
    const c = cagrilar(s);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatch(/\n\s+islem,\n/);
    expect(s).toMatch(/transactionId: islemKimligi,\s*originalTransactionId,\s*kaynak: 'webhook',/);
    // Çağrı yeri imzalı yükteki işlem kimliğini geçirir.
    const bas = s.indexOf('await applyMonthlyGrantForOriginalTx(');
    expect(bas).toBeGreaterThan(-1);
    expect(s.slice(bas, s.indexOf(');', bas))).toMatch(/transactionInfo\.transactionId,\s*$/);
  });

  it('SINIR (yazılı): cron ve kurucu hediyesi mağaza işlemi geçirmez — paketleri bir ödemeye bağlı değildir', () => {
    for (const rel of [
      'src/jobs/subscription-monthly-grant.job.ts',
      'src/features/reward/early-user-reward.service.ts',
    ]) {
      const s = kodu(rel);
      expect(cagrilar(s).length).toBeGreaterThan(0); // vakum
      expect(s).not.toMatch(/\bislem\b|islem-defteri/);
    }
    // Paket veren başka dosya yok: yeni bir çağıran doğarsa bu liste onu yakalar.
    const tumu: string[] = [];
    const gez = (d: string) => {
      for (const ad of fs.readdirSync(path.join(KOK, d))) {
        const rel = `${d}/${ad}`;
        if (fs.statSync(path.join(KOK, rel)).isDirectory()) gez(rel);
        else if (ad.endsWith('.ts') && /grantTierRewards\(/.test(kodu(rel))) tumu.push(rel);
      }
    };
    gez('src');
    expect(tumu.sort()).toEqual([
      'src/features/reward/early-user-reward.service.ts',
      'src/features/subscription/grant/subscription-grant.service.ts',
      'src/features/subscription/subscription-purchase.service.ts',
      'src/features/subscription/subscription-restore.service.ts',
      'src/features/subscription/subscription.service.ts',
      'src/jobs/subscription-monthly-grant.job.ts',
    ]);
  });
});

describe('YAPISAL — kilit sırası ve kapının yeri', () => {
  it('🔴 `grantTierRewards`: işlem kilidi → bağlı mı → deftere gir → sıra kilidi → paket → bağla', () => {
    const s = kodu('src/features/subscription/grant/subscription-grant.service.ts');
    const fn = s.slice(s.indexOf('export async function grantTierRewards('), s.indexOf('async function applyGrantContent('));
    const sira = [
      'await islemKilidi(tx, ctx.islem.platform, ctx.islem.transactionId)',
      'if (paketiBagli(kayit))',
      'await islemiGorulduYaz(tx, ctx.islem)',
      'pg_advisory_xact_lock',
      'tx.subscriptionGrantLog.findUnique(',
      'await applyGrantContent(userId, content, tx)',
      'await tx.subscriptionGrantLog.create(',
      'await islemePaketBagla(tx, ctx.islem,',
    ].map(parca => fn.indexOf(parca));
    expect(sira.every(i => i > -1)).toBe(true); // vakum: sekiz parça da bulundu
    expect([...sira].sort((a, b) => a - b)).toEqual(sira);
    // Kapı yalnız işlem verildiğinde koşar; verilmeyen çağrı eskisi gibi akar.
    expect(fn).toMatch(/if \(ctx\.islem\) \{\s*await islemKilidi\(/);
    // Paketi bağlı işlem içerik uygulanmadan ÖNCE döner.
    const kapi = fn.slice(fn.indexOf('if (paketiBagli(kayit))'), fn.indexOf('await islemiGorulduYaz(tx, ctx.islem)'));
    expect(kapi).toMatch(/return null;/);
  });

  it('🔴 satın alma ucu: işlem kilidi transaction\'ın İLK işidir (satır okunmadan önce)', () => {
    const s = kodu('src/features/subscription/subscription-purchase.service.ts');
    const tx = s.slice(s.indexOf('await prisma.$transaction(async tx => {'));
    expect(tx).toMatch(
      /^await prisma\.\$transaction\(async tx => \{\s*await islemKilidi\(tx, islem\.platform, islem\.transactionId\);/,
    );
    expect(tx.indexOf('await islemKilidi(')).toBeLessThan(tx.indexOf('tx.userSubscription.findUnique('));
  });

  it('🔴 satın alma ucu: görülmüş işlem iki paket dalına da giremez; kayıt tekrar kapısından SONRA okunur', () => {
    const s = kodu('src/features/subscription/subscription-purchase.service.ts');
    const tekrar = s.indexOf('if (existing.latestTransactionId === validationResult.transactionId)');
    const oku = s.indexOf('const oncekiKayit = await islemKaydi(tx, islem.platform, islem.transactionId)');
    expect(tekrar).toBeGreaterThan(-1);
    expect(oku).toBeGreaterThan(tekrar);
    expect(s).toMatch(/const islemGorulmus = oncekiKayit !== null;/);
    expect(s).toMatch(/gercekYukseltme && islemGorulmus\) \{\s*paketsizGecis\('UPGRADE'\);/);
    expect(s).toMatch(/tierLevel <= 4 && islemGorulmus\) \{\s*paketsizGecis\('MONTHLY_RENEWAL'\);/);
    // Süresi geçmiş dönüşte çapa yalnız paketin verildiği dalda kayar.
    const donus = s.slice(s.indexOf("paketsizGecis('MONTHLY_RENEWAL');"));
    expect(donus.indexOf('grantAnchorAt: anchorForIndex(')).toBeGreaterThan(donus.indexOf('} else if (tierLevel >= 1 && tierLevel <= 4) {'));
    expect(s.split('grantAnchorAt: anchorForIndex(').length - 1).toBe(1);
  });

  it('🔴 geri yükleme ucu: iki transaction da işlem kilidini satıra dokunmadan ÖNCE alır', () => {
    const s = kodu('src/features/subscription/subscription-restore.service.ts');
    const kilit = 'await islemKilidi(tx, PaymentProvider.GOOGLE, validationResult.transactionId);';
    expect(s.split(kilit).length - 1).toBe(2);
    const guncelleme = s.slice(s.indexOf('const updatedSubscription = await prisma.$transaction(async tx => {'));
    expect(guncelleme.indexOf(kilit)).toBeLessThan(guncelleme.indexOf('tx.userSubscription.update('));
    const yaratma = s.slice(s.indexOf('const subscription = await prisma.$transaction(async tx => {'));
    expect(yaratma.indexOf(kilit)).toBeGreaterThan(-1);
    expect(yaratma.indexOf(kilit)).toBeLessThan(yaratma.indexOf('tx.userSubscription.create('));
  });

  it('defter modülü paket VERMEZ ve hesap kimliği yazmaz', () => {
    const s = kodu('src/features/subscription/grant/islem-defteri.ts');
    expect(s).not.toMatch(/grantTierRewards|subscription-grant\.service|addUserItemByCode/);
    expect(s).not.toMatch(/userId/);
    // "Görüldü" yazımı var olan satıra dokunmaz; bağlama yalnız paketi boş satırı günceller.
    expect(s).toMatch(/skipDuplicates: true/);
    expect(s).toMatch(/where: \{ platform: islem\.platform, transactionId: islem\.transactionId, grantReason: null \}/);
  });
});
