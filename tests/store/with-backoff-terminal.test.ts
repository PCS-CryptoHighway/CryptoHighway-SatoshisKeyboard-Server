/**
 * withBackoff — TERMİNAL hata tek denemede bırakılır (2026-09-05, 20.22)
 *
 * P2003 (FK yok) yeniden denenmez: 2·4·8·16·32·64 s boyunca aynı hatayı almak
 * yerine ilk denemede bırakılır ve `*.terminal` uyarısı düşer. P2002 (unique)
 * eskisi gibi idempotent başarıdır; diğer hatalar eskisi gibi denenir.
 *
 * Mutasyon reçetesi: `isTerminalErr` → `return false` ⇒ T1/T2 kırmızı (7 deneme,
 * uyuma) · terminal dalı silinir ⇒ aynı.
 */
import { withBackoff as saleBackoff } from '../../src/features/store/sale/store.sale.consumer';
import { withBackoff as bidBackoff } from '../../src/features/store/item/store.item.consumer';

const P2003 = Object.assign(new Error('Foreign key constraint failed'), { code: 'P2003' });
const P2002 = Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });

describe('withBackoff — terminal hata (P2003) tek denemede bırakılır', () => {
  it('🔴 T1 sale: P2003 → 1 deneme, uyku yok', async () => {
    let n = 0;
    const t0 = Date.now();
    await saleBackoff(async () => {
      n += 1;
      throw P2003;
    }, 7, 2000);
    expect(n).toBe(1);
    expect(Date.now() - t0).toBeLessThan(500);
  });

  it('🔴 T2 bid: P2003 → 1 deneme, uyku yok', async () => {
    let n = 0;
    const t0 = Date.now();
    await bidBackoff(async () => {
      n += 1;
      throw P2003;
    }, 7, 2000);
    expect(n).toBe(1);
    expect(Date.now() - t0).toBeLessThan(500);
  });

  it('P2002 eskisi gibi idempotent başarı (1 deneme)', async () => {
    let n = 0;
    await saleBackoff(async () => {
      n += 1;
      throw P2002;
    }, 7, 2000);
    expect(n).toBe(1);
  });

  it('diğer hata eskisi gibi denenir (attempts=2, base=1 → 2 deneme)', async () => {
    let n = 0;
    await bidBackoff(async () => {
      n += 1;
      throw new Error('geçici');
    }, 2, 1);
    expect(n).toBe(2);
  });
});
