/** Örnek getiri tablosu — belgeye yazılan sayılar BURADAN çıkar, elle değil. */
import { seferGetirisi } from '../../src/features/sefer/sefer.hesap';

const ornekler = [
  { ad: '1. gün · Standard · sırasız · K0 · 4h', g: { saat: 4, itemLevel: 0, siralama: null, seriGun: 1, kalibrasyonBasamagi: 0 } },
  { ad: '7. gün · Paragon · 25. sıra · K0 · 12h', g: { saat: 12, itemLevel: 10, siralama: 25, seriGun: 7, kalibrasyonBasamagi: 0 } },
  { ad: '20. gün · Ancient · 4. sıra · K1 · 12h', g: { saat: 12, itemLevel: 1010, siralama: 4, seriGun: 20, kalibrasyonBasamagi: 1 } },
  { ad: 'TAVAN · Primal · 1. sıra · K3 · 12h', g: { saat: 12, itemLevel: 11010, siralama: 1, seriGun: 20, kalibrasyonBasamagi: 3 } },
];

for (const o of ornekler) {
  const k = seferGetirisi(o.g);
  console.log(
    `${o.ad} | taban ${k.temelSaatlikP1x} | kademe ${k.kademeYuz} seri ${k.seriYuz} sira ${k.siralamaYuz} | TOPLAM ${k.toplamP1x.toLocaleString('tr-TR')}`,
  );
}
console.log('12 saat pasif =', (12 * 1_500_000).toLocaleString('tr-TR'));
