/**
 * WS'de bağlı kullanıcı sorgusu (X165 · KARAR 153 K2, 2026-11-13).
 *
 * SK_1 gözcüsü `equity:update` için kullanıcı başına DB okur; bunu yalnız WS'de
 * bağlı kullanıcı için yapar. Bağlantı defteri `wssOnline`ındır — gözcü o modülü
 * (firebase, ws sunucusu) içe almasın diye sorgu burada bir kanca: `wssOnline`
 * kurulunca kendi `clients` haritasına bakan fonksiyonu yerleştirir. Kurulmamış
 * süreçte (ws sunucusu yok) kimse bağlı değildir.
 */
type BagliMi = (userId: string) => boolean;

let sorgu: BagliMi = () => false;

export function wsBagliSorgusunuKur(f: BagliMi): void {
  sorgu = f;
}

export function wsKullaniciBagliMi(userId: string): boolean {
  return sorgu(userId);
}
