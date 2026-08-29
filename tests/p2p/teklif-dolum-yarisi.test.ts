/**
 * §9a-2 · TEKLİF DOLUMU — GUARD İLE YAZIM AYNI CÜMLEDE OLMALI
 *
 * ═══ KUSUR ══════════════════════════════════════════════════════════════
 * `fillP2POffer` **oku-sonra-yaz**dı: `findUnique` → `if (remaining < qty)`
 * → `update({ remainingQty })`. READ COMMITTED'da iki eşzamanlı dolum aynı
 * `remainingQty`yi okur ve ikisi de aynı yeni değeri yazar ⇒ **bir dolum
 * KAYBOLUR**, teklif taahhüt ettiğinden fazla teslim eder.
 *
 * ═══ NEDEN "BUGÜN CANLI DEĞİL" YETMEZ ═══════════════════════════════════
 * Tek çağıran ticaret transaction'ı ve o, satıcının `MemoryCore` satırını
 * `FOR UPDATE` ile kilitliyor ⇒ yarış fiilen serileşiyor. Ama o kilit
 * **başka bir sebeple** orada (para transferi). Koruma bu fonksiyonun
 * yapısında değil, **komşusunun yan etkisinde** — kilidi taşıyan bir
 * düzenleme yarışı sessizce geri açar ve hiçbir test kırılmazdı.
 * ⇒ Bu nöbet, korumayı fonksiyonun KENDİ yapısına çiviler.
 *
 * ⚠ Ve nöbet zamanlamaya değil **SONUCA** kurulu: iddia "iki çağrı sıralandı"
 * değil, **"toplam düşen miktar başlangıçtan fazla olamaz"**
 * ([[feedback_koruma_zamanlamaya_birakilmaz]]).
 */
import fs from 'fs';
import path from 'path';
import { Prisma } from '@prisma/client';
import prisma from '../../src/core/config/db';
import { fillP2POffer } from '../../src/features/p2p/offer/offer.service';

const EK = Date.now().toString().slice(-8);
const SAHIP = `dolsah${EK}`;

async function teklifYarat(toplam: number) {
  return prisma.p2POffer.create({
    data: {
      ownerId: SAHIP,
      baseAsset: 'PCS',
      quoteAsset: 'USD',
      flow: 'OFFCHAIN',
      unitPrice: new Prisma.Decimal(10),
      totalQty: new Prisma.Decimal(toplam),
      remainingQty: new Prisma.Decimal(toplam),
      status: 'OPEN',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
}

/** `fillP2POffer` bir `tx` bekliyor — her çağrı KENDİ transaction'ında koşar. */
function ayriIslemdeDoldur(id: string, qty: string) {
  return prisma.$transaction(tx => fillP2POffer(tx, id, qty));
}

beforeAll(async () => {
  await prisma.user.create({
    data: {
      id: SAHIP,
      username: SAHIP.toLowerCase(),
      email: `${SAHIP.toLowerCase()}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
}, 60000);

afterAll(async () => {
  await prisma.p2POffer.deleteMany({ where: { ownerId: SAHIP } });
  await prisma.user.deleteMany({ where: { id: SAHIP } });
  await prisma.$disconnect();
});

describe('§9a-2 · teklif dolumu atomik', () => {
  it('🔴 VAKUM KORUMASI: tek dolum GERÇEKTEN düşüyor', async () => {
    // Bu olmadan "fazla düşmedi" iddiası boşluğa bakar: hiç düşmese de geçerdi.
    const t = await teklifYarat(10);
    await ayriIslemdeDoldur(t.id, '3');
    const g = await prisma.p2POffer.findUniqueOrThrow({ where: { id: t.id } });
    expect(g.remainingQty.toNumber()).toBe(7);
    expect(g.status).toBe('OPEN');
  }, 60000);

  it('🔴 ASIL İDDİA: EŞZAMANLI DOLUMLARIN TOPLAMI KALANI AŞAMAZ', async () => {
    // Eski oku-sonra-yaz'da ikisi de 10 okur, ikisi de 4 yazardı ⇒ toplam
    // 6 düşmüş sayılır ama defter 4 gösterirdi: bir dolum KAYBOLURDU.
    const t = await teklifYarat(10);
    const sonuclar = await Promise.allSettled([
      ayriIslemdeDoldur(t.id, '6'),
      ayriIslemdeDoldur(t.id, '6'),
    ]);

    const basarili = sonuclar.filter(r => r.status === 'fulfilled').length;
    const g = await prisma.p2POffer.findUniqueOrThrow({ where: { id: t.id } });

    // 6 + 6 = 12 > 10 ⇒ İKİSİ BİRDEN geçemez.
    expect(basarili).toBe(1);
    expect(g.remainingQty.toNumber()).toBe(4);
    // ⚠ Asıl değişmez: kalan HİÇBİR ZAMAN negatife düşmez.
    expect(g.remainingQty.toNumber()).toBeGreaterThanOrEqual(0);
  }, 60000);

  it('🔴 YAPISAL: guard WHERE\'İN İÇİNDE — davranış testi bunu GÖREMEDİ', () => {
    /**
     * ⚠ BU İDDİA BİR MUTASYON KAÇIRDIĞI İÇİN VAR (2026-08-29).
     * İlk yazımda yarış yalnız `Promise.allSettled` ile kurulmuştu ve eski
     * **oku-sonra-yaz** hâli geri konduğunda test **YEŞİL KALDI**: iki ayrı
     * `$transaction` pratikte serileşiyor, yani davranış testi kayıp-güncelleme
     * penceresine hiç ULAŞMIYOR ([[feedback_mutasyon_yesil_kalirsa]] — 3. sebep).
     *
     * Nöbet gevşetilmedi; iddia **zamanlamadan YAPIYA** taşındı: guard,
     * koruduğu yazımla aynı SQL cümlesinde olmak ZORUNDA. Bu, oku-sonra-yaz
     * geri konduğu anda kırılır — ki mutasyonun ölçmesi gereken tam olarak odur.
     *
     * ⚠ Satır numarasına değil SEMBOLE çapalı ([[feedback_satir_referansi_curur]]).
     */
    const kaynak = fs.readFileSync(
      path.join(__dirname, '../../src/features/p2p/offer/offer.service.ts'),
      'utf-8',
    );
    const bas = kaynak.indexOf('export const fillP2POffer');
    expect(bas).toBeGreaterThan(-1);
    const son = kaynak.indexOf('export const cancelP2POffer', bas);
    expect(son).toBeGreaterThan(bas);
    // Yorum satırları iddiayı taklit etmesin: gövdeden çıkarılır
    // ([[feedback_yokluk_iddiasi]] — "yorumun kodu taklidi").
    const govde = kaynak
      .slice(bas, son)
      .split('\n')
      .filter(l => !l.trim().startsWith('*') && !l.trim().startsWith('//'))
      .join('\n');

    // ① Guard WHERE'de: kalan miktar koşulu koşullu yazımın parçası.
    expect(govde).toMatch(/updateMany\(\{[\s\S]*?remainingQty:\s*\{\s*gte:/);
    // ② Ve hesaplanmış kalan DIŞARIDA yazılmıyor (oku-sonra-yaz imzası).
    expect(govde).not.toMatch(/\.sub\(qty\)/);
    expect(govde).not.toMatch(/remainingQty:\s*kalan/);
  });

  it('🔴 TÜKENİNCE FILLED — ve bu geçiş de koşullu', async () => {
    const t = await teklifYarat(5);
    await ayriIslemdeDoldur(t.id, '5');
    const g = await prisma.p2POffer.findUniqueOrThrow({ where: { id: t.id } });
    expect(g.remainingQty.toNumber()).toBe(0);
    expect(g.status).toBe('FILLED');
  }, 60000);

  it('🔴 KAPANMIŞ TEKLİFE DOLUM 404 — hata sözleşmesi korundu', async () => {
    const t = await teklifYarat(5);
    await prisma.p2POffer.update({ where: { id: t.id }, data: { status: 'CANCELLED' } });
    await expect(ayriIslemdeDoldur(t.id, '1')).rejects.toThrow(/OFFER_NOT_FOUND/);
  }, 60000);

  it('🔴 YETERSİZ MİKTAR 400 — ve satır DEĞİŞMEDEN kalır', async () => {
    const t = await teklifYarat(2);
    await expect(ayriIslemdeDoldur(t.id, '3')).rejects.toThrow(/INSUFFICIENT_REMAINING_QTY/);
    const g = await prisma.p2POffer.findUniqueOrThrow({ where: { id: t.id } });
    expect(g.remainingQty.toNumber()).toBe(2); // kısmi düşüm YOK
    expect(g.status).toBe('OPEN');
  }, 60000);
});
