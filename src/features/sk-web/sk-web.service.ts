/**
 * SK-WEB — web ikizinin (`CryptoHighwayApp`) sunucudan servis edilmesi
 * (M6 · S-web-4, 2026-09-28 · WEB-MIMARI-NOTU §4 satır S-web, §8 satır S)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `/fun`, `/ranked` (+ alt yollar) → `index.html` (SPA); `/game/*` → build
 * varlıkları. Mount `authenticator`dan ÖNCE: tarayıcı sayfayı Bearer'sız
 * ister (AASA ve `/site-assets` ile aynı sebep — eşleşmeyen yol 401'e düşer).
 *
 * ═══ ÜÇ HÂL, ÜÇ AYRI ŞEKİL ═══════════════════════════════════════════════
 *   · bayrak kapalı            → **404** (kapalı 2.0 yüzeyi VAR OLMAZ; sk.service)
 *   · bayrak açık, build yok   → **503** (yüzey var, bu makinede dağıtılmamış)
 *   · bayrak açık, build var   → **200**
 * Hiçbiri 401 değildir: "yetkisiz", "yok" ve "dağıtılmamış" aynı şekle
 * sahip olamaz. Deploy kontrolü (`scripts/deploy.sh`) 401'i kırmızı sayar.
 *
 * ═══ BAYRAK ══════════════════════════════════════════════════════════════
 * Şemsiye `SK_BOOTSTRAP_ENABLED` + `SK_WEB_ENABLED`, ikisi de GLOBAL okunur
 * (kimlik öncesi; kullanıcı yok) ve KAPALI DOĞAR. Okunamazsa kapalı.
 * Bir sayfa açılışı onlarca varlık isteği yapar; bayrak her istekte DB'ye
 * inmesin diye süreç içinde kısa süre (5 sn) tutulur.
 *
 * ═══ DİZİN ═══════════════════════════════════════════════════════════════
 * `SK_WEB_DIR` yoksa `<repo>/web/dist` (`__dirname` src/ ya da dist/
 * altında; ikisinden de üç üst = repo kökü). Varlık her istekte diskten
 * sorulur: deploy `web/dist.new` → `mv` takasıyla gelir, yeniden başlatma
 * gerekmez.
 */
import fs from 'fs';
import path from 'path';

import { bayrakAcikMi, SK_KAPI_BAYRAGI } from '../sk/sk.service';

/** Web ikizinin bayrağı — şemsiyenin altında, kapalı doğar. */
export const SK_WEB_BAYRAGI = 'SK_WEB_ENABLED';

/** Oyun sayfasının giriş yolları (iki mod = iki adres, tek build). */
export const OYUN_GIRISLERI = ['/fun', '/ranked'] as const;

/** Build varlıklarının ortak ön eki (web `vite.config.ts` › `base`). */
export const OYUN_VARLIK_ONEKI = '/game';

const BAYRAK_TUTMA_MS = 5_000;
let bayrakTutulan: { acik: boolean; zaman: number } | null = null;

/** Test kancası: bayrak DB'de çevrildiğinde süreç içi tutmayı düşürür. */
export function bayrakTutmasiniSifirla(): void {
  bayrakTutulan = null;
}

/** Web yüzeyi dünya için açık mı (şemsiye VE modül bayrağı). */
export async function webAcikMi(simdi: number = Date.now()): Promise<boolean> {
  if (bayrakTutulan && simdi - bayrakTutulan.zaman < BAYRAK_TUTMA_MS) {
    return bayrakTutulan.acik;
  }
  const acik = (await bayrakAcikMi(SK_KAPI_BAYRAGI)) && (await bayrakAcikMi(SK_WEB_BAYRAGI));
  bayrakTutulan = { acik, zaman: simdi };
  return acik;
}

/** Build dizini. */
export function webDizini(): string {
  const ortam = process.env.SK_WEB_DIR?.trim();
  return ortam ? path.resolve(ortam) : path.resolve(__dirname, '../../../web/dist');
}

/** `index.html` yolu — yoksa `null` (dağıtılmamış). */
export function girisSayfasi(dizin: string = webDizini()): string | null {
  const dosya = path.join(dizin, 'index.html');
  return fs.existsSync(dosya) ? dosya : null;
}

/**
 * Oyun sayfasının CSP'si. Fiyat ve oyun verisi YALNIZ bu sunucudan
 * (doğrudan Binance yok — WEB-MIMARI-NOTU §0 h.31 satırı); kimlik Firebase
 * Web SDK (Google + Apple açılır pencere). Çerçeveye gömülmez.
 */
export const OYUN_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' data: blob:",
  [
    "connect-src 'self'",
    'wss://cryptohighway.app',
    'wss://api.cryptohighway.app',
    'https://api.cryptohighway.app',
    'https://identitytoolkit.googleapis.com',
    'https://securetoken.googleapis.com',
    'https://www.googleapis.com',
  ].join(' '),
  'frame-src https://*.firebaseapp.com https://accounts.google.com https://appleid.apple.com',
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ');

/** Uzun ömürlü olmaması gereken varlıklar: giriş sayfası ve sürüm dosyası. */
export function onbelleksizMi(dosyaYolu: string): boolean {
  const ad = path.basename(dosyaYolu);
  return ad.endsWith('.html') || ad === 'version.json';
}
