/**
 * HTTP PORTU — `PORT` ortam değişkeninden, varsayılan 3000 (2026-09-28).
 *
 * ÖLÇÜLEN (DENETIM-M1D-E2E-2026-09-28 §B2): `server.ts` `const PORT = 3000`
 * taşıyordu; ikinci sunucu (worktree, 3001) `EADDRINUSE` ile düştü ve ancak
 * `NODE_OPTIONS=--require` şimiyle kalktı. `.env.example` `PORT=3000` yazdığı
 * hâlde değer hiç okunmuyordu.
 *
 * Geçersiz değer (boş, sayı değil, 1–65535 dışı) SESSİZCE başka porta
 * düşmez: varsayılana döner ve çağıran bunu loglar — üretimde yanlış yazılmış
 * bir `PORT` yüzünden nginx'in beklediği 3000'den kopmak istemeyiz.
 */
export const VARSAYILAN_PORT = 3000;

export function portOku(ham: string | undefined): { port: number; gecersiz: boolean } {
  if (ham === undefined || ham.trim() === '') return { port: VARSAYILAN_PORT, gecersiz: false };
  const sayi = Number(ham.trim());
  if (!Number.isInteger(sayi) || sayi < 1 || sayi > 65535) {
    return { port: VARSAYILAN_PORT, gecersiz: true };
  }
  return { port: sayi, gecersiz: false };
}
