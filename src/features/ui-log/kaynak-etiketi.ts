/**
 * KAYNAK ETİKETİ — huni satırının KİMDEN geldiği (2026-09-05, HAT ⑮ · K1'')
 *
 * Ölçüldü (pm2 istek logu + RIPE): son 30 günün "81 dış kurulumu"nun 77'si
 * Apple Inc.'in kendi makineleriydi (`POST /users/guest` ip: 139.178.128.0/17).
 * Her yeni TestFlight build'inin beta incelemesi otomatik bir oturum açıyor:
 * onboarding → giriş tuşları (iCloud'suz cihazda anında düşer) → misafir →
 * 2–4 dk gezinti → bir daha gelmez. Huni ve çöküş karnesi bunu "gerçek oyuncu"
 * sayıyordu; aktivasyon paydasının ~%59'u buydu.
 *
 * İstek IP'si UiErrorLog'a YAZILMAZ (gizlilik: kimlik yok). Yalnız KAYNAK
 * SINIFI yazılır: `meta.src = 'apple'` — Apple'ın bilinen bloklarından gelen
 * huni satırı. Sonradan ayıklanamaz (IP saklanmadığı için) → etiket ingest'te.
 *
 * Bloklar (RIPE/ARIN, 2026-09-05): 17.0.0.0/8 (Apple ana) · 139.178.128.0/17
 * (Apple Inc., ORG-AI216-RIPE — ölçülen blok). Liste kapalı; genişletme ölçüm ister.
 */
const APPLE_BLOKLARI: ReadonlyArray<readonly [number, number]> = [
  cidr('17.0.0.0/8'),
  cidr('139.178.128.0/17'),
];

function ipv4Sayi(ip: string): number | null {
  const m = ip.match(/^(?:::ffff:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const p = m.slice(1, 5).map(Number);
  if (p.some((x) => x > 255)) return null;
  return ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3];
}

function cidr(s: string): readonly [number, number] {
  const [ip, bitsStr] = s.split('/');
  const bits = Number(bitsStr);
  const taban = ipv4Sayi(ip) ?? 0;
  const maske = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return [(taban & maske) >>> 0, maske];
}

/** 'apple' — Apple'ın bilinen bloklarından; aksi hâlde undefined (etiket yazılmaz). */
export function kaynakEtiketi(ip: string | undefined | null): 'apple' | undefined {
  if (!ip) return undefined;
  const n = ipv4Sayi(ip.trim());
  if (n == null) return undefined;
  for (const [taban, maske] of APPLE_BLOKLARI) {
    if (((n & maske) >>> 0) === taban) return 'apple';
  }
  return undefined;
}
