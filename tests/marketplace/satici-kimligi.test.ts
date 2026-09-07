/**
 * SATICI KİMLİĞİ — EV Mİ, OYUNCU MU? (PK-ekonomi-11)
 *
 * ═══ KAPATILAN KUSUR ═══════════════════════════════════════════════════════
 * Kervan yüzeyi sistem tüccarının ilanını oyuncu ilanından AYIRMIYORDU: DTO
 * yalnız `userId` taşıyordu ve istemci onun `system_caravan_trader` olduğunu
 * bilemezdi. Oyuncu karşısında bir insan olduğunu sanarak pazarlık ediyordu.
 *
 * Yalan söylenmiyordu — ama gerçek de söylenmiyordu. "Sahte kıtlık yok" ve
 * "authenticity" yasalarının aynı ailesinden bir SESSİZ YANILSAMA.
 *
 * ⚠ TEK KAYNAK: `sellerKind` `VENDOR_ID` sabitinden TÜRETİLİR. İkinci bir
 * kimlik listesi yazılmaz — kural iki yerde dururken biri sessizce ayrışır
 * ([[feedback_mutasyon_yesil_kalirsa]]). Bu test o türetmeyi çiviler.
 */
import { VENDOR_ID } from '../../src/features/marketplace/vendor/vendor-liquidity.config';
import type { MarketOrderView } from '../../src/features/marketplace/deployment/market.deployment.types';

/**
 * Servisin KENDİ eşleyicisi — kopyası DEĞİL.
 * ⚠ Testin kuralı yeniden kurması, bugün başka bir nöbette tam olarak
 * mutasyonun kaçmasına yol açtı; kural TEK YERDE kalmalı ve test onu
 * ÇAĞIRMALIDIR ([[feedback_nobet_sadakati]]).
 */
// eslint-disable-next-line @typescript-eslint/no-var-requires
const svc = require('../../src/features/marketplace/deployment/market.deployment.service');

/** `mapOrderToView` dosya-yereldir; davranışı DIŞA AÇIK yoldan sınanır. */
function gorunum(userId: string): MarketOrderView {
  // Eşleyicinin ihtiyaç duyduğu asgari alanlar (Prisma satırı taklidi).
  const satir = {
    id: 'dep-1',
    userId,
    techNetworkId: 'tn-1',
    side: 'SELL',
    type: 'LIMIT',
    status: 'OPEN',
    price: null,
    quantity: 1,
    filledQuantity: 0,
    remainingQty: 1,
    expiresAt: null,
    createdAt: new Date(0),
    filledAt: null,
    cancelledAt: null,
  };
  return svc.__test_mapOrderToView(satir);
}

describe('satıcı kimliği — ev ile oyuncu ayrışır', () => {
  it('🔴 VAKUM: sabit gerçekten okundu (boş dize değil)', () => {
    expect(typeof VENDOR_ID).toBe('string');
    expect(VENDOR_ID.length).toBeGreaterThan(3);
    // Eşleyici dışa açık mı — değilse test hiçbir şey ölçmez.
    expect(typeof svc.__test_mapOrderToView).toBe('function');
  });

  it('🔴 SİSTEM TÜCCARI → VENDOR', () => {
    expect(gorunum(VENDOR_ID).sellerKind).toBe('VENDOR');
  });

  it('🔴 OYUNCU → PLAYER', () => {
    expect(gorunum('user-abc-123').sellerKind).toBe('PLAYER');
  });

  it('🔴 AYRIŞIYOR — iki hâl AYNI değere düşmüyor', () => {
    // Tek değerli bir dağılım hiçbir şey kanıtlamaz: eşleyici sabit
    // 'PLAYER' dönse de üstteki iki testin biri geçerdi
    // ([[feedback_vakum_basari]]).
    expect(gorunum(VENDOR_ID).sellerKind).not.toBe(gorunum('user-abc-123').sellerKind);
  });

  it('🔴 BENZER AMA FARKLI KİMLİK ev SAYILMAZ (tam eşleşme)', () => {
    // `startsWith` ya da `includes` ile yazılmış bir kural, oyuncunun
    // kendine `system_caravan_trader_2` adını vermesiyle EVİN rozetini
    // çalmasına izin verirdi.
    expect(gorunum(VENDOR_ID + '_2').sellerKind).toBe('PLAYER');
    expect(gorunum('x' + VENDOR_ID).sellerKind).toBe('PLAYER');
  });

  it('🔴 KAYNAK ÇİVİSİ — kural TEK sabitten türer, ikinci liste YOK', () => {
    const govde = require('fs').readFileSync(
      require('path').join(
        __dirname,
        '../../src/features/marketplace/deployment/market.deployment.service.ts',
      ),
      'utf8',
    ) as string;
    expect(govde).toContain("order.userId === VENDOR_ID ? 'VENDOR' : 'PLAYER'");
    // Kimlik dizesi eşleyicide ELLE yazılmamalı — ikinci kaynak doğmasın.
    expect(govde).not.toContain("'system_caravan_trader'");
  });
});
