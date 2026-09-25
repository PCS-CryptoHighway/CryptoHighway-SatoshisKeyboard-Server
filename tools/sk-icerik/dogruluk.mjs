/**
 * DOĞRULUK DÜZELTMELERİ — 2.0 kodu prototipten ayrıldığı yerde metin koda uyar
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Katalog prototipten ÇIKARILIR (`cikar.mjs`) ve canlı dil süpürmesinden
 * geçer. Süpürme KELİME değiştirir ("simulated" → "in-game"); DAVRANIŞI
 * düzeltemez. Prototip bir modülde oyunun yapmadığı bir şey yapıyorsa
 * (hediye maliyet, Web Worker'da uydurma oyuncu, "bu dakika" penceresi),
 * süpürülmüş metin yine yalan söyler — ve iOS ⓘ ekranı `prototip` alanını
 * "IN THIS GAME" başlığıyla çizer.
 *
 * Bu dosya o sayfaları, MODÜLÜ 2.0'da KURULDUĞU ANDA, kodun kendisine göre
 * düzeltir. Kurulmamış modülün metni burada yazılmaz: doğrulanacak kod yok.
 *
 * ═══ KURAL ═══════════════════════════════════════════════════════════════
 *  · Her düzeltme `once` (süpürme SONRASI beklenen prototip metni) ve
 *    `sonra` taşır. Prototip değişir de `once` tutmazsa düzeltme UYGULANMAZ
 *    ve çıkarıcı bunu "bayat düzeltme" diye sayar (nöbet İ1 kırmızı). Eski
 *    bir düzeltme yeni bir metnin üstüne sessizce yazılamaz.
 *  · `kod` alanı metnin dayandığı kaynağı gösterir; metin uydurulmaz.
 *  · `urun` alanı BURADA DÜZELTİLMEZ (İ3: ürün satırı bir KARARDIR).
 *  · Dizilerin boyu korunur (TR parite P1; eksiltme yasak).
 *  · TR eşi `src/content/sk/info-tr/` altında AYNI anlamla elle yazılır;
 *    `tests/sk/strike-bilgi-dogrulugu.test.ts` sayıları koddan ölçer.
 *
 * Dil dayanağı (KARAR 16): `icerik/ders-kararlari/strategic-marketing.md`
 * §8 S9 (6 "Yalan söylememek" · 2 "Hediye" · 1 "Bitmemiş özellik") ve
 * `icerik/ders-kararlari/ai-automation.md` S9 ("Kurulmamış bir şey kurulmuş
 * gibi gösterilmez" · "Maliyet en başta" · "Kapsam ve sınırlar yazılır").
 */

export const DUZELTMELER = {
  'strike.offer': {
    kod: 'strike.fiyat.ts (Binance tik, TAZE_MS, PRICE_OFFLINE) · strike.rules.ts (strikeAlani: yalnız gerçek hesaplar)',
    alanlar: {
      prototip: {
        once: 'Bitcoin price from Binance. The other players are in-game bots. Gold amounts are in-game values.',
        sonra:
          'Bitcoin price from Binance’s live trade stream; with no fresh price the keys wait. ' +
          'Everyone on the board is a real player; none are invented. Gold amounts are in-game values.',
      },
    },
  },

  'strike.trial': {
    kod: 'strike.rules.ts (STRIKE_KALDIRAC = leverageOf(paragon, 30)) · sk-ilerleme/trial.rules.ts hiçbir uca bağlı değil',
    alanlar: {
      prototip: {
        once: 'Timer runs on the game clock in this browser.',
        sonra:
          'The game server opens First Strike at Paragon +30’s fixed 5.0x. ' +
          'The 30-minute trial clock and the Ancient and Legendary trials aren’t built yet.',
      },
    },
  },

  'strike.pnl': {
    kod: 'strike.rules.ts (strikeIsaretle → markPosition: net, maliyet düşülmüş) · binance.service.ts (500 ms flush) · strike.service.ts (live:false ⇒ null)',
    alanlar: {
      nedir: {
        once: 'Your profit or loss, recalculated on every Bitcoin trade.',
        sonra: 'Your profit or loss after costs, recalculated by the game server from the live Bitcoin price.',
      },
      nasil: {
        once: [
          'PnL = position size × percent price change since entry; a SHORT gains when the price falls. The percent shown is PnL ÷ your $1,000 margin.',
          'Size here = $1,000 margin × 5.0x = $5,000, so a 0.1% move is $5.',
          'The keyboard warms amber in profit and vents steam in loss.',
          'Price ticks in your favor in a row build a combo, shown from ×3. Effects never change the rules.',
        ],
        sonra: [
          'PnL = position size × percent price change since entry, minus costs; a SHORT gains when the price falls. The percent shown is PnL ÷ your $1,000 margin.',
          'Size here = $1,000 margin × 5.0x = $5,000, so a 0.1% move is $5.',
          'The keyboard warms amber in profit and vents steam in loss.',
          'Price ticks in your favor in a row build a combo, shown from ×3. Effects never change the rules.',
        ],
      },
      prototip: {
        once: 'Binance btcusdt@aggTrade stream, updated every frame.',
        sonra:
          'Binance BTC trade stream, sampled every 500 ms by the game server, which computes your PnL. ' +
          'With no fresh price the card shows OFFLINE, not a number.',
      },
    },
  },

  'strike.costs': {
    kod: 'strike.rules.ts (SK_UCRET_BPS = 10, STRIKE_PAZARI, waived: false, sonucDokumu) · perps.rules.ts (quote/closePosition)',
    alanlar: {
      baslik: { once: 'Costs on us', sonra: 'Real costs' },
      nedir: {
        once: 'First Strike costs are gifted, so the first 15 seconds are about the market.',
        sonra: 'First Strike pays real costs, like every position: 0.1% of each fill, plus price impact, slippage and borrow.',
      },
      nasil: {
        once: [
          'A normal position pays an open fee, a price impact fee, slippage, an hourly borrow fee and a close fee.',
          'The card shows what this strike would have cost.',
          'Every later position pays its costs, shown before it opens.',
        ],
        sonra: [
          'Every position, this one included, pays an open fee, a price impact fee, slippage, an hourly borrow fee and a close fee.',
          'The open fee is 0.1% of the $5,000 fill, $5; the close fee is 0.1% again. The live card shows what you paid to open.',
          'The result card breaks it down: what the market gave, the costs, the net, and the move BTC needed to break even.',
        ],
      },
      prototip: {
        once: 'In-game cost parameters shaped like Jupiter Perps. Gifting First Strike costs is a prototype choice.',
        sonra: 'First Strike’s fee is 0.1% per fill. Price impact, slippage and borrow use in-game parameters shaped like Jupiter Perps.',
      },
      dengeler: {
        once: ['A gifted strike looks slightly better than a real position would.'],
        sonra: ['With real costs, a small move in your favor can still end as a loss: BTC has to pass the break-even move first.'],
      },
    },
  },

  'strike.result': {
    kod: 'strike.rules.ts (strikeAlani, ALAN_PENCERE_MS = 24 sa) · strike.service.ts (alanOlc: SETTLED, userId ≠ sen, closedAt penceresi; canliOyuncuSayisi)',
    alanlar: {
      nasil: {
        once: [
          'Percentile: the share of players who struck this minute and did worse than you.',
          'Everyone ranked here struck this minute with the same trial Paragon +30, and their costs were gifted too.',
          'Rank moves from where 0% PnL sits to where your result sits.',
        ],
        sonra: [
          'Percentile: the share of other players who struck in the last 24 hours and did worse than you, each counted by their best strike.',
          'Everyone ranked here struck with the same trial Paragon +30 and $1,000, and paid costs by the same rule.',
          'Rank moves from where 0% PnL sits to where your result sits.',
        ],
      },
      prototip: {
        once: '1,800 in-game strikers (60% of the 3,000 players live): the same Bitcoin move over a random slice of the minute plus noise, computed in a Web Worker.',
        sonra:
          'Computed on the game server from other real players’ settled strikes in the last 24 hours. ' +
          'If nobody else struck, it says so; no players are invented.',
      },
    },
  },

  'strike.leaderboard': {
    kod: 'strike.rules.ts (strikeAlani: oyuncu başına en iyi, pnlPct net) · strike.service.ts (alanOlc: kapanış anına kadar; canliOyuncuSayisi null ⇒ satır yok)',
    alanlar: {
      nedir: {
        once: 'Everyone who struck this minute, ranked by percent PnL.',
        sonra: 'Players who struck in the last 24 hours, ranked by net percent PnL.',
      },
      nasil: {
        once: [
          'Every leaderboard is live: who is where and what PnL they made, as it happens.',
          'This First Strike board pays nothing. Daily boards pay by rank at the 00:00 UTC cutoff, landing in the winner’s wallet within seconds.',
          'Fun leaderboards pay H2O, gold and cosmetic and prestige NFTs. KEYS come only from Ranked’s cryptomarket.',
        ],
        sonra: [
          'Only real players, each by their best strike, measured up to the moment your strike closed. If no one else struck, the board says so.',
          'This First Strike board pays nothing. Daily boards pay by rank at the 00:00 UTC cutoff, landing in the winner’s wallet within seconds.',
          'Fun leaderboards pay H2O, gold and cosmetic and prestige NFTs. KEYS come only from Ranked’s cryptomarket.',
        ],
      },
      prototip: {
        once: 'Computed in a Web Worker from the in-game field.',
        sonra:
          'Computed on the game server from real players’ settled strikes. ' +
          'The players-live count is players connected right now; it is hidden when it can’t be read.',
      },
    },
  },
};

const ayni = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Kataloğa düzeltmeleri uygular. Dönen `bayat` listesi: `once`ı tutmayan ya
 * da sayfası olmayan düzeltmeler — UYGULANMADILAR.
 */
export function duzeltmeleriUygula(katalog) {
  const bayat = [];
  let uygulanan = 0;
  const sayfalar = {};
  for (const grup of Object.values(katalog)) Object.assign(sayfalar, grup);

  for (const [k, d] of Object.entries(DUZELTMELER)) {
    const kayit = sayfalar[k];
    if (!kayit) {
      bayat.push(`${k} (sayfa yok)`);
      continue;
    }
    for (const [alan, { once, sonra }] of Object.entries(d.alanlar)) {
      if (alan === 'urun' || alan === 'urunKarari') {
        bayat.push(`${k}.${alan} (ürün satırı düzeltilmez)`);
        continue;
      }
      if (!ayni(kayit[alan], once)) {
        bayat.push(`${k}.${alan}`);
        continue;
      }
      if (Array.isArray(once) && (!Array.isArray(sonra) || sonra.length !== once.length)) {
        bayat.push(`${k}.${alan} (dizi boyu değişemez)`);
        continue;
      }
      kayit[alan] = sonra;
      uygulanan++;
    }
  }
  return { uygulanan, bayat };
}
