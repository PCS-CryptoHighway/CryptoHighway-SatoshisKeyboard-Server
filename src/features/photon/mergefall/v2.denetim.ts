/**
 * BTC Fall v2 — olay defterinin TUTARLILIK DENETİMİ (M4 · S5-d, 2026-09-29).
 *
 * Kaynak: `M4-MIMARI-NOTU.md` §4.4 (denetim tablosu) · §4.5 (çevrimdışı
 * bitiş) · §9 D2 (skoru istemci vermez; bağımsız sayıcı). Kural tablosu tek
 * yerde: `sk-arena/btc-fall.rules.ts` (S5-0) — bu dosya sayı YAZMAZ, oradan okur.
 *
 * Fizik belirlenimci değil (SpriteKit / Unity 2D) → sunucu tahtayı yeniden
 * OYNAMAZ. Bunun yerine her olayda tahtadaki top SAYISINI kademe kademe tutar
 * ve defterin fiziksel olarak mümkün olup olmadığını sınar:
 *
 *   sayı[k] = açılış[k] + düşen[k] + birleşmeyleDoğan[k] − 2·birleşen[k]
 *             − güçleSilinen[k] + pump[k]  ≥ 0   (her olaydan SONRA)
 *
 * Tahtadaki KONUM doğrulanmaz (fizik); bu sınır oyuncuya ⓘ `btcfall.score`
 * sayfasında yazılıdır.
 *
 * ═══ DEFTER BİÇİMİ (istemci ↔ sunucu sözleşmesi) ═══════════════════════════
 * `t` = oyun başlangıcından geçen ms, AŞAĞI yuvarlanmış tamsayı (floor). Floor
 * iki ucun farkını küçültmez: b − a ≥ 5000 ⇒ ⌊b⌋ − ⌊a⌋ ≥ 5000; yani bekleme
 * ve aralık kuralları toleranssız karşılaştırılabilir.
 *   ['d', i, tier, x, t]   düşürme: i = kaçıncı düşürme (0, 1, 2…), tier =
 *                          istemcinin tohumdan hesapladığı kademe (1…3), x =
 *                          kutu genişliğinde konum 0…1 (kaydedilir, denetlenmez)
 *   ['m', tier, t]         birleşme: iki `tier` topu → bir `tier + 1` topu
 *   ['p', güç, t]          P2P_SWAP (iki topun yeri değişir; sayı değişmez)
 *   ['p', güç, t, tier]    TOKEN_BURN (topu siler) · PUMP_IT (bir kademe yükseltir)
 *   ['p', güç, t, tier, n] DUST_SWEEP: en düşük kademedeki n topun hepsi silinir
 * Neden dizi, nesne değil: gövde global `express.json()` sınırında (100 KB);
 * dizi biçimi olay başına ≈ 20 bayt → ≈ 5.000 olay ≈ en hızlı tempoda 40 dk oyun.
 *
 * ⚠ SAF: `prisma`/`express` ithal etmez; vektörler (`tests/sk/vektorler/
 *   btc-fall.json`) bu fonksiyonu doğrudan koşar.
 */
import {
  BTC_FALL,
  BTC_FALL_DENETIM,
  BTC_FALL_POWERS,
  dropTier,
  mergePoints,
  openingTier,
  powerPoints,
  type BtcFallPower,
} from '../../sk-arena/btc-fall.rules';

export type BtcFallDrop = ['d', number, number, number, number];
export type BtcFallMerge = ['m', number, number];
export type BtcFallPowerEvent =
  | ['p', BtcFallPower, number]
  | ['p', BtcFallPower, number, number]
  | ['p', BtcFallPower, number, number, number];
export type BtcFallEvent = BtcFallDrop | BtcFallMerge | BtcFallPowerEvent;

/**
 * Çevrimdışı bitişin payı (SZK0XHNC; §4.5: "koşu 10 dk içinde bitmezse VOID"). Oyunun
 * SÜRESİNİ sınırlamaz — Unity'de süre sınırı yok ve kural aynen kalır (§9 D8);
 * son olaydan sonra `finish`in sunucuya varması için tanınan süredir.
 */
export const BTC_FALL_GEC_BITIS_MS = 10 * 60_000;

/** VOID nedenleri — `Mergefall.voidReason` = `<KOD>#<olay sırası>` (defter dışı: `#-`). */
export type BtcFallVoidKodu =
  | 'SPAWN' // düşen topun kademesi tohumla / 1…3 aralığıyla tutmuyor
  | 'DROP_INDEX' // düşürme sırası atlandı ya da tekrarlandı
  | 'CONSERVATION' // tahtada o kademeden yeterli top yok
  | 'TOP_TIER' // tepe kademe birleşmez
  | 'TIME_ORDER' // t geri gitti
  | 'DROP_INTERVAL' // iki düşürme 650 ms × 0,9'dan yakın
  | 'DURATION' // defter sunucu saatinden uzun (+2 s)
  | 'EVENT_RATE' // sunucu saatine göre 580 ms'de birden sık düşürme
  | 'LATE_FINISH' // son olaydan 10 dk sonra geldi
  | 'POWER_STOCK' // stoktan fazla güç
  | 'POWER_COOLDOWN' // aynı güç 5 s dolmadan
  | 'POWER_TARGET'; // güç hedefi Unity'nin seçemeyeceği bir top

export type BtcFallDenetimGirdisi = {
  seed: string;
  events: BtcFallEvent[];
  /** Sunucu saatiyle `finish` − `start` (ms). */
  serverDurationMs: number;
  /** Oyuncunun güç stoğu (sunucu `UserItem`, rezervler düşülmüş); eksik = 0. */
  stock: Partial<Record<BtcFallPower, number>>;
};

export type BtcFallDenetimSonucu =
  | {
      gecerli: true;
      serverScore: number;
      voidReason: null;
      gucKullanimi: Record<BtcFallPower, number>;
      ozet: { drops: number; merges: number; powers: number; tierMax: number };
    }
  | {
      gecerli: false;
      serverScore: null;
      voidReason: string;
      gucKullanimi: Record<BtcFallPower, number>;
      ozet: { drops: number; merges: number; powers: number; tierMax: number };
    };

const bosGuc = (): Record<BtcFallPower, number> =>
  Object.fromEntries(BTC_FALL_POWERS.map(p => [p, 0])) as Record<BtcFallPower, number>;

const kademeMi = (k: unknown, en = 1, ust: number = BTC_FALL.maxTier): k is number =>
  Number.isInteger(k) && (k as number) >= en && (k as number) <= ust;

/**
 * Defteri baştan sona bir kez gezer; ilk tutarsızlıkta durur. Skor YALNIZ
 * buradan doğar: Σ birleşme puanı (`mergePoints`) + Σ güç puanı (`powerPoints`).
 * İstemcinin gönderdiği bir skor alanı okunmaz (§4.4 "Skor").
 */
export function btcFallDenetle(g: BtcFallDenetimGirdisi): BtcFallDenetimSonucu {
  const sayi = new Array<number>(BTC_FALL.maxTier + 1).fill(0);
  for (let i = 0; i < BTC_FALL.opening.count; i++) sayi[openingTier(g.seed, i)]!++;

  const gucKullanimi = bosGuc();
  const sonGuc: Partial<Record<BtcFallPower, number>> = {};
  const ozet = { drops: 0, merges: 0, powers: 0, tierMax: Math.max(...sayi.map((n, k) => (n > 0 ? k : 0))) };
  let skor = 0;
  let sonT = 0;
  let sonDusus: number | null = null;
  const enKisaAralik = BTC_FALL.dropIntervalMs * BTC_FALL_DENETIM.dropIntervalTolerance;

  const dus = (kod: BtcFallVoidKodu, sira: number | '-'): BtcFallDenetimSonucu => ({
    gecerli: false,
    serverScore: null,
    voidReason: `${kod}#${sira}`,
    gucKullanimi,
    ozet,
  });

  for (let s = 0; s < g.events.length; s++) {
    const e = g.events[s]!;
    const t = e[0] === 'd' ? e[4] : e[2];
    if (t < sonT) return dus('TIME_ORDER', s);
    sonT = t;

    if (e[0] === 'd') {
      const [, i, tier] = e;
      if (i !== ozet.drops) return dus('DROP_INDEX', s);
      if (!kademeMi(tier, 1, BTC_FALL.dropWeights.length) || tier !== dropTier(g.seed, i)) return dus('SPAWN', s);
      if (sonDusus !== null && t - sonDusus < enKisaAralik) return dus('DROP_INTERVAL', s);
      sonDusus = t;
      sayi[tier]!++;
      ozet.drops++;
    } else if (e[0] === 'm') {
      const tier = e[1];
      if (!kademeMi(tier)) return dus('CONSERVATION', s);
      if (tier >= BTC_FALL.maxTier) return dus('TOP_TIER', s);
      if (sayi[tier]! < 2) return dus('CONSERVATION', s);
      sayi[tier]! -= 2;
      sayi[tier + 1]!++;
      skor += mergePoints(tier);
      ozet.merges++;
      ozet.tierMax = Math.max(ozet.tierMax, tier + 1);
    } else {
      const guc = e[1];
      const son = sonGuc[guc];
      if (son !== undefined && t - son < BTC_FALL.powerCooldownMs) return dus('POWER_COOLDOWN', s);
      if (gucKullanimi[guc] + 1 > (g.stock[guc] ?? 0)) return dus('POWER_STOCK', s);

      if (guc === 'TOKEN_BURN' || guc === 'PUMP_IT') {
        // Unity seçimi tepe kademeyi dışlar (`PowerUpManager.cs` HandleInput: `!IsMaxTier`).
        const tier = e[3];
        if (!kademeMi(tier, 1, BTC_FALL.maxTier - 1)) return dus('POWER_TARGET', s);
        if (sayi[tier]! < 1) return dus('CONSERVATION', s);
        sayi[tier]!--;
        if (guc === 'PUMP_IT') {
          sayi[tier + 1]!++;
          ozet.tierMax = Math.max(ozet.tierMax, tier + 1);
        }
        skor += powerPoints(guc, tier);
      } else if (guc === 'P2P_SWAP') {
        // İki tepe-dışı top seçilir (`SwapPowerUpSO.RequiredSelectionCount = 2`).
        let secilebilir = 0;
        for (let k = 1; k < BTC_FALL.maxTier; k++) secilebilir += sayi[k]!;
        if (secilebilir < 2) return dus('POWER_TARGET', s);
      } else {
        // DUST_SWEEP: tahtadaki en düşük kademenin HEPSİ (`DustSweepPowerUpSO.cs`);
        // tepe kademe en düşükse hiçbir şey silinmez. Hedefsiz = kutu boştu.
        const tier = e[3];
        const n = e[4] ?? 0;
        if (tier === undefined) {
          if (n !== 0 || sayi.some(x => x > 0)) return dus('POWER_TARGET', s);
        } else {
          if (!kademeMi(tier)) return dus('POWER_TARGET', s);
          for (let k = 1; k < tier; k++) if (sayi[k]! > 0) return dus('POWER_TARGET', s);
          const beklenen = tier >= BTC_FALL.maxTier ? 0 : sayi[tier]!;
          if (n !== beklenen) return dus('CONSERVATION', s);
          sayi[tier]! -= n;
          skor += powerPoints(guc, tier, n);
        }
      }
      sonGuc[guc] = t;
      gucKullanimi[guc]++;
      ozet.powers++;
    }
  }

  if (sonT > g.serverDurationMs + BTC_FALL_DENETIM.finishSlackMs) return dus('DURATION', '-');
  // "Olay sayısı ≤ süre / 580 ms" (§4.4) SUNUCU saatine karşı ve yalnız
  // DÜŞÜRMELERİ sayar: istemci saati hızlandırılıp aralık kuralı atlatılırsa
  // burada yakalanır. Birleşme sayılmaz (korunumla sınırlı: ≤ düşen + 11);
  // güç sayılmaz (bekleme + stokla sınırlı). İkisini saymak dürüst hızlı
  // oyunu düşürürdü: 650 ms'de 20 düşürme + 5 güç ≈ 12,4 s'de 25 × 580 ms =
  // 14,5 s > 12,4 + 2 s (ölçüm: DURUM S5-d).
  if (ozet.drops * BTC_FALL_DENETIM.minMsPerEvent > g.serverDurationMs + BTC_FALL_DENETIM.finishSlackMs) {
    return dus('EVENT_RATE', '-');
  }
  if (g.serverDurationMs - sonT > BTC_FALL_GEC_BITIS_MS) return dus('LATE_FINISH', '-');

  return { gecerli: true, serverScore: skor, voidReason: null, gucKullanimi, ozet };
}
