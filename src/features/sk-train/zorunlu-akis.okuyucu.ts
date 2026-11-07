/**
 * TRAIN · ZORUNLU AKIŞ OKUYUCUSU (Blok 517 A2, 2026-10-27) — KARAR-NOTU-517 §1.5.
 *
 * Pilot `flowOf` eşleniği: bir pencerede sıkışan ve karşı tarafın tasfiye
 * toplamı + kapsam (kısmi mi). Puanlama Train'de kalır; P15 kalıbı geldiğinde
 * bunu çağırır. İşçiyle ayrı süreç ⇒ açık aralığın bitişi sınanır
 * (`kapsamHesapla`). Toplam her zaman ALT SINIR (`altSinir: true`).
 *
 * Redis istemcisi ve önek PARAMETRE: testler canlı `sk:liq` anahtarına dokunmaz.
 */
import redisClient from '../../core/config/redis';
import {
  LIQ_KEEP_MS,
  LIQ_ONEK,
  MIKRO,
  dkKovalari,
  hamUyeCoz,
  kapsamHesapla,
  kapsamUyeCoz,
  kaynakSec,
  liqAnahtar,
  type KapsamAraligi,
  type LiqSym,
} from './zorunlu-akis.kayit';

export interface AkisOkumasi {
  sikisan$: number;
  karsi$: number;
  nSikisan: number;
  nKarsi: number;
  kismi: boolean;
  kapsamBas: number | null;
  altSinir: true;
}

type OkuyucuRedis = Pick<typeof redisClient, 'zRange' | 'hGetAll'>;

/**
 * `yon` +1 → sıkışan BUY, −1 → SELL (pilot P15:479–481). `to > simdi` → RangeError.
 * Eski ve hizasız pencere → null («ölçülemedi»).
 */
export async function akisOku(
  sym: LiqSym,
  yon: 1 | -1,
  from: number,
  to: number,
  simdi: number,
  r: OkuyucuRedis = redisClient,
  onek: string = LIQ_ONEK,
): Promise<AkisOkumasi | null> {
  if (to > simdi) throw new RangeError(`to (${to}) > simdi (${simdi}): gelecek ölçülmez`);
  const kaynak = kaynakSec(from, to, simdi);
  if (!kaynak) return null;
  const k = liqAnahtar(onek);
  const sikisanYon = yon === 1 ? 'BUY' : 'SELL';

  let bm = 0;
  let sm = 0;
  let nb = 0;
  let ns = 0;
  if (kaynak === 'ham') {
    for (const u of await r.zRange(k.ham(sym), from, to, { BY: 'SCORE' })) {
      const o = hamUyeCoz(u);
      if (!o) continue;
      if (o.S === 'BUY') {
        bm += o.usdMikro;
        nb += 1;
      } else {
        sm += o.usdMikro;
        ns += 1;
      }
    }
  } else {
    const kovalar = await Promise.all(dkKovalari(from, to).map((m) => r.hGetAll(k.dk(sym, m))));
    for (const h of kovalar) {
      bm += Number(h.bm ?? 0);
      sm += Number(h.sm ?? 0);
      nb += Number(h.nb ?? 0);
      ns += Number(h.ns ?? 0);
    }
  }

  const { kismi, kapsamBas } = await kapsamOku(from, to, simdi, r, onek);

  const buy = { usd: bm / MIKRO, n: nb };
  const sell = { usd: sm / MIKRO, n: ns };
  const [s, c] = sikisanYon === 'BUY' ? [buy, sell] : [sell, buy];
  return { sikisan$: s.usd, karsi$: c.usd, nSikisan: s.n, nKarsi: c.n, kismi, kapsamBas, altSinir: true };
}


/**
 * X20 · S-P15-K (P15-PLAN §2 kare 1): yalnız KAPSAM — `[from, to]` dinleme tek aralıkla örtülüyor mu. Kapsam sembolden
 * bağımsızdır (tek WS bağlantısı üç sembolü birlikte dinler; `sk:liq:kapsam` sembolsüz) → ham olaylar OKUNMAZ.
 * Redis maliyeti sabit: **2 okuma** (`zRange` kapanmış aralıklar + `hGetAll` açık aralık). `akisOku` aynı kuralı buradan alır.
 */
export async function kapsamOku(
  from: number,
  to: number,
  simdi: number,
  r: OkuyucuRedis = redisClient,
  onek: string = LIQ_ONEK,
): Promise<{ kismi: boolean; kapsamBas: number | null }> {
  if (to > simdi) throw new RangeError(`to (${to}) > simdi (${simdi}): gelecek ölçülmez`);
  const k = liqAnahtar(onek);
  // Kapsam: `to`dan önce başlayan kapanmış aralıklar (skor = from) + açık aralık.
  const kapali = (await r.zRange(k.kapsam, '-inf', to, { BY: 'SCORE' }))
    .map(kapsamUyeCoz)
    .filter((a): a is KapsamAraligi => !!a);
  const ah = await r.hGetAll(k.kapsamAcik);
  const acikFrom = Number(ah.from);
  const acikSon = Number(ah.son);
  const acik = Number.isFinite(acikFrom) && Number.isFinite(acikSon) && ah.from !== undefined ? { from: acikFrom, son: acikSon } : null;
  return kapsamHesapla(kapali, acik, from, to, simdi);
}

/** S-P15-2 · son zorunlu emir (pilot P15:767-768): zorla kapanan TARAF (BUY = short çıktı, SELL = long çıktı). */
export interface SonZorunluEmir {
  sembol: LiqSym;
  taraf: 'short' | 'long';
  usd: number;
  zamanMs: number;
}

/**
 * S-P15-2 · nöbetin «son zorunlu emirler» satırları: semboller arası en yeni `n` ham olay (`[simdi − 3 sa, simdi]`,
 * ham saklama). Okunamayan üye atlanır; sıra zamanı azalan. Toplam değil, tek emir büyüklüğü (alt sınır sözü yok).
 */
export async function sonZorunluEmirler(
  semboller: readonly LiqSym[],
  n: number,
  simdi: number,
  r: Pick<typeof redisClient, 'zRange'> = redisClient,
  onek: string = LIQ_ONEK,
): Promise<SonZorunluEmir[]> {
  const k = liqAnahtar(onek);
  const hepsi: SonZorunluEmir[] = [];
  for (const sym of semboller) {
    const uyeler = await r.zRange(k.ham(sym), simdi, simdi - LIQ_KEEP_MS, { BY: 'SCORE', REV: true, LIMIT: { offset: 0, count: n } });
    for (const u of uyeler) {
      const o = hamUyeCoz(u);
      if (o) hepsi.push({ sembol: sym, taraf: o.S === 'BUY' ? 'short' : 'long', usd: o.usdMikro / MIKRO, zamanMs: o.T });
    }
  }
  return hepsi.sort((a, b) => b.zamanMs - a.zamanMs || a.sembol.localeCompare(b.sembol)).slice(0, n);
}
