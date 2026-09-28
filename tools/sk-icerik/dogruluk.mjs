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
  // ── ULAŞILAN SAYFALAR (plan §0.6 ⏸ M1-B4 · 1, 2026-09-28) ───────────────────────
  // sk-arcade birleşince (arcade uçları + h.34 paketi) bazı 09-26 cümleleri bayatladı —
  // o girdiler aşağıda yerinde güncellendi. Burada: bugün kurulu olan başlangıç paketi
  // ve KAYNAK İZİ balonuyla açılan, modülü kurulmamış sayfalar (AI Automation S9 L084 ·
  // L244: kurulmamış şey kurulmuş gibi gösterilmez, "henüz oyunda değil" diye yazılır).
  // Test: tests/sk/erisilen-bilgi-dogrulugu.test.ts.

  'wallet.starter': {
    kod: 'cuzdan.service.ts paketVer (h.34: BASLANGIC_PAKETI_DOLAR 10.000 $ = 1.000.000 P1X, applyMutation ekler, anahtar sk-starter-pack:<uid> ömür boyu bir kez; gold · H2O · klavye · Master VERİLMEZ)',
    alanlar: {
      nedir: {
        once: 'A one-time pack when you connect, so every mode is open on day one.',
        sonra: 'A one-time pack when you connect your account with Apple or Google.',
      },
      nasil: {
        once: [
          'Virtual dollars to trade with and gold for batteries.',
          'Some H2O too, so a new player can try a few Ranked positions on the first day.',
          'Once per account. The design makes it generous early on and shrinks it gradually over time.',
        ],
        sonra: [
          'Virtual dollars to trade with: $10,000, added once.',
          'Design, not in the game yet: gold for batteries and some H2O, so a new player can try a few Ranked positions on the first day.',
          'Once per account; Not now and guest play get none. Design, not in the game yet: generous early on, shrinking gradually over time.',
        ],
      },
      prototip: {
        once: '$10,000, 300 gold and 40 H2O (in-game values; the design leaves the amounts open). Connecting sets your virtual dollars to $10,000 and adds your own Satoshi’s Keyboard Standard +0 and a Quantum Reforge Master Standard +0.',
        sonra: '$10,000 in virtual dollars on the game server, added to your balance, not replacing it. No gold, no H2O and no keyboards come with it.',
      },
    },
  },

  'craft.mode': {
    kod: 'SKDunya.pil (.terminal → FUN | RANKED, rayı değiştirir) · pil gold/H2O ücreti YOK (activeMission fee GOLD: 0) · KEYS ödülü ucu YOK',
    alanlar: {
      nasil: {
        once: [
          'Fun: 1 gold per 1x of leverage. Rewards are H2O, gold and cosmetic NFTs, never KEYS. Open, social, fun.',
          'Ranked: 1 gold + 1 H2O per 1x. The reward is KEYS, and Ranked’s cryptomarket is the only place KEYS come from.',
          'Moving into Ranked darkens the screen, simplifies the interface and cuts the social noise.',
        ],
        sonra: [
          'Design, not in the game yet: Fun costs 1 gold per 1x of leverage; rewards are H2O, gold and cosmetic NFTs, never KEYS. Open, social, fun.',
          'Design, not in the game yet: Ranked costs 1 gold + 1 H2O per 1x; the reward is KEYS, and Ranked’s cryptomarket is the only place KEYS come from.',
          'Design, not in the game yet: moving into Ranked darkens the screen, simplifies the interface and cuts the social noise.',
        ],
      },
      prototip: {
        once: 'In-game balances; the virtual $ balance is shared by both modes.',
        sonra: 'Today the FUN | RANKED pill switches the rail; batteries, rewards and Ranked’s quieter screen aren’t in the game yet. The virtual $ balance is shared by both.',
      },
    },
  },

  'agent.reading': {
    kod: 'SK·AI modeli ve piyasa okuması YOK (landing.ai: yazılı satırlar)',
    alanlar: {
      nedir: {
        once: 'What the last hour of a market looks like, in a few lines.',
        sonra: 'Design, not in the game yet: what the last hour of a market looks like, in a few lines.',
      },
      prototip: {
        once: 'Binance one-minute klines from data-api.binance.vision; if Binance doesn’t answer, the chart shows OFFLINE; nothing is invented.',
        sonra: 'The SK·AI market reading isn’t in the game yet; this page describes the design.',
      },
    },
  },

  'agent.realtx': {
    kod: 'SK·AI / Jupiter swap ucu YOK',
    alanlar: {
      nedir: {
        once: 'A swap with real tokens from your own wallet, prepared by the AI and signed only by you.',
        sonra: 'Design, not in the game yet: a swap with real tokens from your own wallet, prepared by the AI and signed only by you.',
      },
      prototip: {
        once: 'No chain and no real tokens. KEYS and H2O prices are in-game (IN-GAME), SOL and JUP are live, and nothing is sent after the in-game signature.',
        sonra: 'Real transactions aren’t in the game yet: nothing is prepared, signed or sent. This page describes the design.',
      },
    },
  },

  'agent.watch': {
    kod: 'SK·AI izleme ucu YOK',
    alanlar: {
      nedir: {
        once: 'Markets the AI keeps an eye on while you do something else.',
        sonra: 'Design, not in the game yet: markets the AI keeps an eye on while you do something else.',
      },
      prototip: {
        once: 'Live Binance prices, checked every second.',
        sonra: 'Watched markets aren’t in the game yet; this page describes the design.',
      },
    },
  },

  'arcade.page': {
    kod: 'yalnız uyanış turu (BTC 1 dk) kurulu; 22 havuz · Arcade tablosu · ödül YOK',
    alanlar: {
      nedir: {
        once: 'Up or down rounds on live prices, a Fun module in Jupiter Prediction Arcade format.',
        sonra: 'Design, not in the game yet: up or down rounds on live prices, a Fun module in Jupiter Prediction Arcade format.',
      },
      prototip: {
        once: 'In-game crowd stakes and an in-game leaderboard (400 H2O and 250 gold a day, no NFTs); live Binance prices for seven markets, labeled in-game prices for SpaceX, KEYS and H2O.',
        sonra: 'Today only the one-minute BTC round is in the game; the 22 pools, the Arcade leaderboard and its rewards aren’t in the game yet.',
      },
    },
  },

  'arcade.stocks': {
    kod: 'us-market.rules.ts saf kural; hisse turu ucu YOK',
    alanlar: {
      nedir: {
        once: 'Apple, NVIDIA and SpaceX rounds run only while the US exchange is open.',
        sonra: 'Design, not in the game yet: Apple, NVIDIA and SpaceX rounds run only while the US exchange is open.',
      },
      prototip: {
        once: 'New York time from the time zone database; exchange holidays aren’t modeled; the presenter can open the exchange.',
        sonra: 'Stock rounds aren’t in the game yet; this page describes the design.',
      },
    },
  },

  'arena.duel': {
    kod: 'arena.rules.ts saf kural; düello/eşleştirme ucu YOK',
    alanlar: {
      nedir: {
        once: 'One on one for 1, 3 or 5 minutes.',
        sonra: 'Design, not in the game yet: one on one for 1, 3 or 5 minutes.',
      },
      prototip: {
        once: 'A bot opponent near your rating; its PnL follows the live market, its skill and its leverage. The presenter can settle a duel early on the current PnL.',
        sonra: 'Duels aren’t in the game yet: no opponent is matched. This page describes the design.',
      },
    },
  },

  'events.contract': {
    kod: 'events.rules.ts saf kural; olay sözleşmesi ucu YOK',
    alanlar: {
      nedir: {
        once: 'A share that pays $1 if its side is right, and nothing if not.',
        sonra: 'Design, not in the game yet: a share that pays $1 if its side is right, and nothing if not.',
      },
      prototip: {
        once: 'Fills at the price on screen, shares rounded down to 0.01. Crypto lines price the chance from the live Binance price and the time left; in-game events drift toward a result drawn when they were listed.',
        sonra: 'Event contracts aren’t in the game yet; this page describes the design.',
      },
    },
  },

  'lfa.focus': {
    kod: 'sk-arena/lfa.rules.ts saf kural; SK odak seansı ucu YOK (CH LFA ayrı oyun: lfa.config.ts)',
    alanlar: {
      nedir: {
        once: 'A timed session locked onto one coin.',
        sonra: 'Design, not in the game yet: a timed session locked onto one coin.',
      },
      prototip: {
        once: 'Binance prices where the stream answers. Focus trades don’t count on the cryptomarket board.',
        sonra: 'Satoshi’s Keyboard focus sessions aren’t in the game yet; this page describes the design.',
      },
    },
  },

  'token.card': {
    kod: 'token karnesi ucu YOK (M1-D kapsamı)',
    alanlar: {
      nedir: {
        once: 'Facts about the token behind the market, next to every market.',
        sonra: 'Design, not in the game yet: facts about the token behind the market, next to every market.',
      },
      prototip: {
        once: 'In-game values for the selected terminal market, colored by in-game thresholds (top 10 holders under 30%, organic score 70 or more). The Arcade doesn’t show the card yet.',
        sonra: 'The token report card isn’t in the game yet; this page describes the design.',
      },
    },
  },

  'wallet.session': {
    kod: 'seans anahtarı YOK',
    alanlar: {
      nedir: {
        once: 'One signature at the start of a session.',
        sonra: 'Design, not in the game yet: one signature at the start of a session.',
      },
      nasil: {
        once: [
          'Narrow scope and a time limit: trading only, 24 hours in this in-game.',
          'No pop-ups while you play.',
          'It signs every trade with its price and timestamp, so anyone can recompute the record.',
        ],
        sonra: [
          'Narrow scope and a time limit: trading only, 24 hours (in-game value).',
          'No pop-ups while you play.',
          'It signs every trade with its price and timestamp, so anyone can recompute the record.',
        ],
      },
      prototip: {
        once: 'An HMAC-SHA256 with an in-game secret stands in for the signature. The 24-hour limit is shown but not enforced.',
        sonra: 'Session keys aren’t in the game yet: nothing is signed with one. This page describes the design.',
      },
    },
  },

  'strike.offer': {
    kod: 'strike.fiyat.ts (Binance tik, TAZE_MS, PRICE_OFFLINE) · strike.rules.ts (strikeAlani: yalnız gerçek hesaplar) · cuzdan.service.ts (Apple/Google bağlama; paket YOK)',
    alanlar: {
      nasil: {
        once: [
          'Pick LONG (price goes up) or SHORT (price goes down).',
          'A trial Paragon +30 opens it at 5.0x with $1,000 of virtual money, so the position size is $5,000.',
          'It closes after 15 seconds, or earlier if you close it.',
          'Your first strike pays +50 gold for a win and +25 gold otherwise, flat included; later strikes pay none. Nothing burns and no real money moves.',
          'Connect a wallet to keep the gold and the trial keyboard.',
        ],
        sonra: [
          'Pick LONG (price goes up) or SHORT (price goes down).',
          'A trial Paragon +30 opens it at 5.0x with $1,000 of virtual money, so the position size is $5,000.',
          'It closes after 15 seconds, or earlier if you close it.',
          'Your first strike pays +50 gold for a win and +25 gold otherwise, flat included; later strikes pay none. Nothing burns and no real money moves.',
          'Connect your account with Apple or Google to keep the gold on every device.',
        ],
      },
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
      nedir: {
        once: 'A Paragon keyboard you borrow for your first 30 minutes.',
        sonra: 'A Paragon keyboard on loan for your First Strike.',
      },
      nasil: {
        once: [
          'Paragon: metal edge and a faint amber leak between the keys.',
          'Paragon +30 fixes leverage at 5.0x. Leverage comes from the keyboard, not a slider.',
          'Valid only in Fun modules. Not an NFT; it can’t be traded or forged.',
          'An Ancient trial follows at minute 10 and a Legendary trial at minute 20.',
        ],
        sonra: [
          'Paragon: metal edge and a faint amber leak between the keys.',
          'Paragon +30 fixes leverage at 5.0x. Leverage comes from the keyboard, not a slider.',
          'On loan for this strike only: not yours to keep, trade or forge.',
          'Design, not in the game yet: a 30-minute trial with Ancient at minute 10 and Legendary at minute 20.',
        ],
      },
      dengeler: {
        once: [
          'A new player still enters Ranked with a Standard keyboard, at most 2x.',
        ],
        sonra: [
          'Design, not in the game yet: a new player still enters Ranked with a Standard keyboard, at most 2x.',
        ],
      },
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
          'This First Strike board pays nothing. Design, not in the game yet: daily boards paying by rank at the 00:00 UTC cutoff.',
          'Design, not in the game yet: Fun leaderboards paying H2O, gold and cosmetic and prestige NFTs; KEYS only from Ranked’s cryptomarket.',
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

  // ── UYANIŞA BAĞLI SAYFALAR (orkestra denetimi 2 · 4, 2026-09-26) ─────────────
  // Kural (AI Automation S9 L238 · L244): oyuncuya yalnız BUGÜN gerçek olan yazılır;
  // kurulmamış tasarım cümlesi 'Design, not in the game yet:' ile işaretlenir, silinmez
  // (dizi boyu korunur). Verilmeyen başlangıç paketi, tarayıcı, kripto cüzdan markası,
  // passkey ve 30 dk deneme iddiaları düştü.

  'landing.prototype': {
    kod: 'SKUyanisSeridi (SKUyanisRoot.swift: LIVE/OFFLINE/CONNECTING üçlüsü, SKBeslemeTazeligi 15 s) · binance.service.ts (WS market:price_update) · strike.fiyat.ts (TAZE_MS)',
    alanlar: {
      baslik: {
        once: 'Prototype',
        sonra: 'Live data · Virtual $',
      },
      nedir: {
        once: 'A clickable presentation prototype of Satoshi\'s Keyboard.',
        sonra: 'Real market data, virtual money: what the strip at the top means.',
      },
      nasil: {
        once: [
          'No blockchain and no real money in this prototype.',
          'Prices come from Binance\'s free public stream. Everything else is realistic in-game data.',
          'Your progress is stored only in this browser. Reset clears it.',
        ],
        sonra: [
          'No real money moves in this game. Balances, gold and positions are virtual.',
          'The Bitcoin price is real: the game server reads Binance’s live trade stream and pushes it to your screen.',
          'Your progress lives on your account on the game server, not on this device.',
        ],
      },
      prototip: {
        once: 'Nothing leaves your browser except public price requests to Binance.',
        sonra: 'When the feed has no fresh price, the strip says OFFLINE and the keys wait; nothing is invented.',
      },
      dengeler: {
        once: [
          'Where the design leaves a number open, the prototype uses an in-game value and says so.',
        ],
        sonra: [
          'Where the design leaves a number open, the game uses an in-game value and says so.',
        ],
      },
    },
  },

  'landing.keyboard': {
    kod: 'strike.rules.ts (STRIKE_KALDIRAC = leverageOf(paragon, 30)); klavye envanteri/forge ucu YOK (SKUyanisKimlikSahnesi sabit "Standard +0")',
    alanlar: {
      nasil: {
        once: [
          'Legend: Satoshi wrote Bitcoin on this keyboard. It went dark and lost its power.',
          'The forge restores that power across 7 tiers: Standard, Paragon, Ancient, Legendary, Ancient Legendary, Primal, Primal Ancient Legendary.',
          'Leverage is equipment, not a slider: Standard 1x–2x up to Primal Ancient Legendary 250x.',
          'Every + level adds 0.1x. There are 2,490 levels from 1x to 250x.',
        ],
        sonra: [
          'Legend: Satoshi wrote Bitcoin on this keyboard. It went dark and lost its power.',
          'Design, not in the game yet: the forge restores that power across 7 tiers: Standard, Paragon, Ancient, Legendary, Ancient Legendary, Primal, Primal Ancient Legendary.',
          'Leverage is equipment, not a slider. Today: Standard 1x, and the trial Paragon +30 at 5.0x for your First Strike.',
          'Design, not in the game yet: every + level adds 0.1x, 2,490 levels from 1x to 250x.',
        ],
      },
      prototip: {
        once: 'Keyboards are in-game items stored in your browser.',
        sonra: 'Your keyboard is shown as Standard +0; keyboard items, levels, tiers and the forge aren’t on the game server yet.',
      },
    },
  },

  'landing.price': {
    kod: 'binance.service.ts (aggTrade, 500 ms flush, WS market:price_update) · SKBeslemeTazeligi.bayatlikMs = 15 s · strike.fiyat.ts (TAZE_MS: taze fiyat yoksa tuşlar bekler)',
    alanlar: {
      nasil: {
        once: [
          'Source: Binance aggregated trade stream btcusdt@aggTrade.',
          'In this prototype: stream.binance.com, then data-stream.binance.vision; quiet markets are topped up every 5 s from data-api.binance.vision.',
          'No price within 8 s, or no stream or REST price for 15 s, switches to OFFLINE (nothing is invented). Once both streams fail, live data is retried every 10 s.',
        ],
        sonra: [
          'Source: Binance aggregated trade stream btcusdt@aggTrade.',
          'The game server holds the Binance connection and sends every fresh price to the app over its own websocket; no API key, nothing on your device talks to Binance.',
          'No BTC price for 15 s, or a dropped connection, switches the screen to OFFLINE; nothing is invented. The First Strike keys wait until a fresh price is back.',
        ],
      },
      prototip: {
        once: 'Your browser connects directly to Binance\'s public stream. No API key.',
        sonra: 'Binance aggregated trades, read by the game server and sampled every 500 ms for your strike’s PnL.',
      },
    },
  },

  'landing.ai': {
    kod: 'SKUyanis.strings (uyanis.ai · uyanis.ai.cevrimdisi · uyanis.ai.baglaniyor · uyanis.kimlik.ai — yazılı satırlar; model ucu YOK)',
    alanlar: {
      nedir: {
        once: 'An AI that lives inside the keyboard.',
        sonra: 'The voice inside the keyboard. Today it speaks written lines; the model isn’t in the game yet.',
      },
      nasil: {
        once: [
          'It turns commands into orders, answers questions and handles game chores: gold, modes and quests.',
          'It reads markets: a short take on the last hour, never a promise.',
          'Real swaps, such as buying H2O on Jupiter, are prepared unsigned through Jupiter’s hosted Trading MCP on a separate red screen and signed only in your wallet.',
          'It never opens, closes or signs anything on its own. You always pull the trigger.',
          'Its scope grows with the keyboard’s tier. Its quality stays the same for everyone.',
        ],
        sonra: [
          'Today: every SK·AI line you see is written, not generated, and says only what is really happening (live or offline).',
          'Design, not in the game yet: it reads markets, a short take on the last hour, never a promise.',
          'Design, not in the game yet: real swaps prepared unsigned on a separate red screen and signed only in your wallet.',
          'It never opens, closes or signs anything on its own. You always pull the trigger.',
          'Design, not in the game yet: its scope grows with the keyboard’s tier; its quality stays the same for everyone.',
        ],
      },
      prototip: {
        once: 'A scripted command parser stands in for the model. Nothing is downloaded and nothing is sent.',
        sonra: 'No model runs and nothing is sent anywhere: the lines are part of the game’s text.',
      },
      dengeler: {
        once: [
          'On a browser without WebGPU, or on a weak device, the in-browser AI does not run.',
          'A small model can be weak at market analysis; readings describe, they don’t promise.',
        ],
        sonra: [
          'Design, not in the game yet: on a weak device an on-device model may not run.',
          'A small model can be weak at market analysis; readings describe, they don’t promise.',
        ],
      },
    },
  },

  'bar.usd': {
    kod: 'wallet (p1xBalance, oyun sunucusu) · cuzdan.service.ts paketVer (h.34: bağlanınca bir kez BASLANGIC_PAKETI_DOLAR, para.rules.ts) · arcade.service.ts (stake aynı bakiyeden, MAIN havuz)',
    alanlar: {
      nedir: {
        once: 'Your virtual balance, shared by Fun, Ranked, Arcade, LFA focus sessions and the manipulation mode. PvP Arena matches use their own equal $1,000.',
        sonra: 'Your virtual balance, shared by every mode that trades: Fun, Ranked, LFA focus sessions and Arcade rounds today. Design, not in the game yet: the manipulation mode and PvP Arena’s own equal $1,000.',
      },
      nasil: {
        once: [
          'It accumulates. There is no daily reset.',
          'If it reaches zero you refill it with gold, and modules can farm it too.',
          'Idle virtual dollars earn no interest.',
        ],
        sonra: [
          'It accumulates. There is no daily reset.',
          'If it reaches zero, refilling it with gold isn’t built yet.',
          'Idle virtual dollars earn no interest.',
        ],
      },
      prototip: {
        once: 'Stored in this browser. Starter pack: $10,000 (in-game value). Refilling it with gold is not built yet.',
        sonra: 'Balance on the game server. Connecting your account with Apple or Google adds a one-time $10,000; refilling it with gold is not built yet.',
      },
    },
  },

  'bar.gold': {
    kod: 'strike.rules.ts (STRIKE_GOLD win 50 / loss 25) · arcade-tur.rules.ts ARCADE_GIRIS_GOLD · UserRepository.fetchUserItemByCode(GOLD); h.34 paketi gold VERMEZ (cuzdan.service.ts); pil/kaldıraç gold ücreti YOK (activeMission fee GOLD: 0)',
    alanlar: {
      nasil: {
        once: [
          'Fun battery: 1 gold per 1x of leverage. Ranked battery: 1 gold + 1 H2O per 1x.',
          'Sources: the one-time starter pack, leaderboard rewards, quests, the Daily Streak, invites once the friend plays, forge milestones, LFA combo quality, session time (daily cap per account), events and purchases.',
          'No daily login gold, because that is what feeds bot farms.',
        ],
        sonra: [
          'Design, not in the game yet: Fun battery 1 gold per 1x of leverage; Ranked battery 1 gold + 1 H2O per 1x.',
          'Sources today: your First Strike, invites once the friend plays, leaderboard rewards and purchases. Design, not in the game yet: quests, the Daily Streak’s gold, forge milestones, LFA combo quality, session time and events.',
          'No daily login gold, because that is what feeds bot farms.',
        ],
      },
      prototip: {
        once: 'In-game balance. Starter pack 300 gold; +50 or +25 for your first strike (in-game values).',
        sonra: 'Balance on the game server. Your First Strike pays +50 gold for a win and +25 gold otherwise (in-game values); an Arcade entry costs 1 gold. The starter pack adds no gold.',
      },
    },
  },

  'bar.h2o': {
    kod: 'SKUstBar (h2o "-"); sunucuda H2O bakiyesi/ucu YOK',
    alanlar: {
      nedir: {
        once: 'The water that cools the AI inside your keyboard. An SPL token on Solana with a fixed supply.',
        sonra: 'Design, not in the game yet: the water that cools the AI inside your keyboard, an SPL token on Solana with a fixed supply.',
      },
      nasil: {
        once: [
          'Spent on Ranked batteries, scroll and cosmetic packs, and minting items as NFTs.',
          'Spent H2O isn’t burned: it returns to the treasury and is sold again or paid out as Fun rewards. Network fees and NFT mint costs go to the company.',
          'Earned from Fun module leaderboards, purchases, the starter pack and the launch Rewards Hub campaign.',
        ],
        sonra: [
          'Spent on Ranked batteries, scroll and cosmetic packs, and minting items as NFTs.',
          'Spent H2O isn’t burned: it returns to the treasury and is sold again or paid out as Fun rewards. Network fees and NFT mint costs go to the company.',
          'Earned from Fun module leaderboards, purchases and the launch Rewards Hub campaign.',
        ],
      },
      prototip: {
        once: 'In-game balance. Starter pack 40 H2O (in-game value). No token exists here.',
        sonra: 'Not in the game yet: no H2O balance or token exists on the game server today; the chip shows a dash.',
      },
    },
  },

  'bar.standard': {
    kod: 'SKUyanisKimlikSahnesi (sabit "Standard +0"); klavye envanteri/forge ucu YOK',
    alanlar: {
      nasil: {
        once: [
          'Standard runs from 1.0x to 2.0x in 10 + levels.',
          'After +10 the keyboard transforms into Paragon; the transformation adds no leverage and the counter resets.',
          'Forge: gold + virtual dollars + the same item (or a Copy Scroll) + a Boost Scroll = 100% success. Without a Boost Scroll the chance drops (here 90% for a Standard level and 50% for a transformation, in-game values); on failure the item never burns.',
          'Forge your Quantum Reforge Master first: no keyboard goes above its Master’s level. Standard’s 10 levels cost no KEYS; every step from the Paragon transformation on does.',
        ],
        sonra: [
          'Design, not in the game yet: Standard runs from 1.0x to 2.0x in 10 + levels.',
          'Design, not in the game yet: after +10 the keyboard transforms into Paragon; the transformation adds no leverage and the counter resets.',
          'Design, not in the game yet: forge = gold + virtual dollars + the same item (or a Copy Scroll) + a Boost Scroll = 100% success; without a Boost Scroll the chance drops (90% for a Standard level, 50% for a transformation, in-game values); on failure the item never burns.',
          'Design, not in the game yet: forge your Quantum Reforge Master first, no keyboard goes above its Master’s level; Standard’s 10 levels cost no KEYS, every step from the Paragon transformation on does.',
        ],
      },
      prototip: {
        once: 'In-game item in this browser.',
        sonra: 'Shown as Standard +0 on your account; keyboard levels and the forge aren’t on the game server yet.',
      },
    },
  },

  'bar.streak': {
    kod: 'CH Daily Streak (signalProgress.currentStreak) · arcade.service.ts turuKilitle → recordActivity(EXECUTE); SK seri gold eğrisi/konsey ucu YOK',
    alanlar: {
      nasil: {
        once: [
          'Opening one position a day keeps it. Winning isn’t required.',
          'Longer streaks earn more daily gold: 10 on day 1, +2 a day, up to 60 (in-game values). Days 7, 30 and 100 add a streak cosmetic and a badge.',
          'The same streak decides the 21 council seats among Primal Ancient Legendary owners.',
          'Days roll over at 00:00 UTC (in-game value).',
        ],
        sonra: [
          'Opening one position a day keeps it. Winning isn’t required.',
          'Design, not in the game yet: longer streaks earning more daily gold, 10 on day 1, +2 a day, up to 60 (in-game values); days 7, 30 and 100 adding a streak cosmetic and a badge.',
          'Design, not in the game yet: the same streak deciding the 21 council seats among Primal Ancient Legendary owners.',
          'Days roll over at 00:00 UTC (in-game value).',
        ],
      },
      prototip: {
        once: 'Stored in this browser. A terminal position, an Arcade entry, a manipulation position, an LFA focus session, a duel or a royale seat all keep it.',
        sonra: 'Kept on the game server by CryptoHighway’s Daily Streak; an Arcade entry keeps it when its round locks. Design, not in the game yet: manipulation positions, LFA focus sessions, duels and royale seats keeping it too.',
      },
    },
  },

  'wallet.connect': {
    kod: 'cuzdan.service.ts (Firebase link → POST /sk/wallet/link · defer; h.34 paketi yalnız bağlanınca, bir kez; Not now/misafir VERMEZ) · SKCuzdanBaglayici (Apple · Google; kripto cüzdan/passkey YOK)',
    alanlar: {
      baslik: {
        once: 'Connect a wallet',
        sonra: 'Connect your account',
      },
      nedir: {
        once: 'Sign up and log in with a wallet. Playing needs no SOL.',
        sonra: 'Attach an Apple or Google identity to this account so your gold, keyboard and results follow you to every device. Playing needs no wallet and no SOL.',
      },
      nasil: {
        once: [
          'Have a wallet: Phantom, Jupiter Wallet or MetaMask, or scan a QR code with Jupiter Mobile.',
          'New to crypto: a passkey smart wallet, or social login with Google, X or Apple.',
          'Connecting keeps your gold and your trial keyboard and adds the starter pack.',
          'Fun, Arcade and the manipulation mode are off-chain, so they need no SOL.',
        ],
        sonra: [
          'Sign in with Apple or Continue with Google: the system window opens; the game never sees your password.',
          'Your guest account stays the same account: the identity is attached to it, nothing is copied or reset.',
          'Not now: you keep playing as a guest. The gold from your First Strike stays on this account either way.',
          'One identity, one account: if it is already attached elsewhere, the game says so and nothing changes.',
        ],
      },
      prototip: {
        once: 'In-game wallet: nothing is created, nothing is signed on-chain, no data leaves your browser.',
        sonra: 'Apple and Google sign-in through Firebase; the link is written on the game server. The first time you connect, a one-time $10,000 in virtual dollars is added; Not now and guest play add nothing. No crypto wallet, no passkey.',
      },
    },
  },

  'wallet.handle': {
    kod: '/users/me (username; misafirde de üretilir) · strike.service.ts (alan satırı handle)',
    alanlar: {
      nasil: {
        once: [
          'Generated when you connect.',
          'Fun leaderboards show positions next to each handle; in Ranked a player can hide theirs while it is open.',
        ],
        sonra: [
          'Generated by the game server when your account is created, guest or not.',
          'Design, not in the game yet: Fun leaderboards showing positions next to each handle, and hiding yours in Ranked while it is open.',
        ],
      },
      prototip: {
        once: 'Generated from this browser’s world seed.',
        sonra: 'Your CryptoHighway username; the leaderboard shows it next to your strike.',
      },
    },
  },

  // ── M1-D S1-c (2026-09-27): terminal sunucuda KURULDU → metin koda uyar ──
  'terminal.feed': {
    kod: 'binance.service.ts (trade akışı, 500 ms flush, kopunca 5 s sonra yeniden bağlanır) · terminal.fiyat.ts + terminal.gozcu.ts (TAZE_MS 5 s: OFFLINE’da tetik yok, açılış/kapanış 409 PRICE_OFFLINE; geri gelince o anki tik) · not §4.5 (istemci 5 s tek sayı, CONNECTING ≤ 8 s; IN-GAME fiyat YOK)',
    alanlar: {
      baslik: { once: 'LIVE and IN-GAME prices', sonra: 'LIVE and OFFLINE prices' },
      nasil: {
        once: [
          'LIVE: each trade on Binance’s free public stream updates the price within milliseconds.',
          'A quiet market is topped up from Binance’s REST price every 5 seconds.',
          'OFFLINE: with no price within 8 seconds, or 15 seconds of silence, the badge shows OFFLINE. Nothing is invented; live data is retried every 10 seconds.',
          'While IN-GAME shows, positions, triggers and Arcade rounds run on the in-game price.',
        ],
        sonra: [
          'LIVE: each trade on Binance’s free public stream updates the price within milliseconds.',
          'The game server holds the Binance connection and sends each fresh price to the app; nothing on your device talks to Binance.',
          'CONNECTING waits up to 8 seconds for the first price. OFFLINE: the last price is more than 5 seconds old. Nothing is invented; the server reconnects every 5 seconds.',
          'While OFFLINE your position is frozen: no trigger fires, and opening or closing is refused. When LIVE returns, triggers check that moment’s price; the gap isn’t replayed.',
        ],
      },
      prototip: {
        once: 'stream.binance.com, then data-stream.binance.vision, then OFFLINE; after both streams fail it retries in 10 seconds. SpaceX, KEYS and H2O are always in-game prices: no Jupiter calls are made.',
        sonra: 'Binance’s live trade stream for BTC, ETH, SOL and JUP, read by the game server every 500 ms. A price older than 5 seconds is never used; there is no in-game stand-in price.',
      },
    },
  },

  // ── M3 · S4-D (2026-09-28): perps akışı + şeffaflık sunucuda KURULDU → metin koda uyar ──
  'perps.flow': {
    kod: 'sk-akis/akis.rules.ts (AKIS_ESIK_USD = BASLANGIC_PAKETI_DOLAR × FUN_KALDIRACI × 1/10 = 1.000 $, `≥`, kaynak izi EPMAMFDP · boyutBandi · anonimKimlik) · akis.service.ts (yalnız SK_1 Fun/Ranked, liq10m her likidasyon, büyük likidasyon kare chat:world) · M3 S4-D (2026-09-28)',
    alanlar: {
      baslik: {
        once: 'Jupiter Perps flow',
        sonra: 'Perps flow',
      },
      nedir: {
        once: 'Big positions opening and liquidations on Jupiter Perps, live beside the chart.',
        sonra: 'Big positions opening and liquidations among this game’s players, beside the chart. Design, not in the game yet: the same flow read from Jupiter Perps.',
      },
      nasil: {
        once: [
          'Opens of $100,000 and more on SOL, ETH and BTC, with side, leverage up to 250x and size.',
          'A position is liquidated when the price crosses its liquidation price: entry × (1 − (1 ÷ leverage − 0.2%)) for a long, entry × (1 + (1 ÷ leverage − 0.2%)) for a short.',
          'The header adds up the size liquidated on each side over the last 10 minutes.',
          'Everyone sees the same flow, so it is information, not an edge.',
        ],
        sonra: [
          'Positions of $1,000 or more on BTC, ETH, SOL and JUP: a tenth of the biggest position a new player can open today (the $10,000 starter pack at 1x). Each row shows market, side, leverage and a size band, never a name or an account.',
          'A position is liquidated when the price crosses its liquidation price: entry × (1 − (1 ÷ leverage − 0.2%)) for a long, entry × (1 + (1 ÷ leverage − 0.2%)) for a short.',
          'The header adds up the size of every position liquidated on each side over the last 10 minutes, big or small.',
          'Everyone sees the same flow, so it is information, not an edge. A big liquidation also appears in world chat as a system line.',
        ],
      },
      prototip: {
        once: 'IN-GAME DATA: positions and wallet addresses are generated; they liquidate against live Binance prices.',
        sonra: 'Only real players’ positions, from the game server; nothing is generated and no wallet address is shown. When no one holds a big position, the panel says so and shows no numbers.',
      },
    },
  },

  'transparency.page': {
    kod: 'sk-seffaflik/seffaflik.service.ts (EconomyMutation `sk-` önekli satırların UTC gün toplamı, tür başına iz, SkTreasuryDaily Ed25519 imzası terminal anahtarıyla, bugün partial) · seffaflik.rules.ts havuzOdemeYuzdesi · §9 D9: buyback/rezerv/adres Faz 3',
    alanlar: {
      zincir: {
        once: 'on-chain',
        sonra: 'off-chain',
      },
      nedir: {
        once: 'A public page that turns “every day we buy back at $1 with the announced budget” into something anyone can check.',
        sonra: 'Today: the game’s own ledger, added up day by day: virtual dollars created and taken, Arcade stakes and payouts, positions, gold and H2O paid. Design, not in the game yet: a public page that turns “every day we buy back at $1 with the announced budget” into something anyone can check.',
      },
      nasil: {
        once: [
          'Live: the buyback reserve, today’s buyback, KEYS for sale, the KEYS and H2O treasuries, referral fee revenue and KEYS locked for voting.',
          'Every figure points to its on-chain address.',
          'Weak days stay visible, including the days the budget did not cover the buyback.',
        ],
        sonra: [
          'Today’s figures and the last 30 days, each added up from the ledger rows behind it: every line names the kind of entry and how many rows it counts. Design, not in the game yet: the buyback reserve, today’s buyback, KEYS for sale, the KEYS and H2O treasuries, referral fee revenue and KEYS locked for voting.',
          'Each closed day is signed with the game server’s key, the same key that signs your trade log. Design, not in the game yet: every figure pointing to its on-chain address.',
          'Weak days stay visible: a quiet day shows zero, and an Arcade day shows the share of the pool paid back, below 100% when no one picked the winning side.',
        ],
      },
      prototip: {
        once: 'In-game figures from a seeded model and in-game addresses.',
        sonra: 'Figures come only from the game server’s ledger; nothing is seeded and no address is shown. Today is still filling in; a day is written once it closes at 00:00 UTC.',
      },
    },
  },

  'transparency.buyback': {
    kod: 'M3-MIMARI-NOTU §5.7 · §9 D9: buyback / USDC rezerv / mint adresleri Faz 3 — oyunda yok, ekranda çizilmez (AI Automation S9 L084 · L244)',
    alanlar: {
      nedir: {
        once: 'Every day the company bids 1 USDC for as many KEYS as were distributed, up to that day’s announced budget.',
        sonra: 'Design, not in the game yet: Every day the company bids 1 USDC for as many KEYS as were distributed, up to that day’s announced budget.',
      },
      prototip: {
        once: 'A seeded fill curve across the UTC day.',
        sonra: 'Not in this game yet: there is no KEYS market and no buyback, so nothing is drawn.',
      },
    },
  },

  'transparency.reserve': {
    kod: 'M3-MIMARI-NOTU §5.7 · §9 D9: buyback / USDC rezerv / mint adresleri Faz 3 — oyunda yok, ekranda çizilmez (AI Automation S9 L084 · L244)',
    alanlar: {
      nedir: {
        once: 'USDC waiting to buy back KEYS.',
        sonra: 'Design, not in the game yet: USDC waiting to buy back KEYS.',
      },
      prototip: {
        once: 'In-game figure: today’s unspent budget plus today’s revenue so far (H2O sales, referral and platform fees only).',
        sonra: 'Not in this game yet: no reserve wallet exists, so no figure is shown.',
      },
    },
  },

  'transparency.stock': {
    kod: 'M3-MIMARI-NOTU §5.7 · §9 D9: buyback / USDC rezerv / mint adresleri Faz 3 — oyunda yok, ekranda çizilmez (AI Automation S9 L084 · L244)',
    alanlar: {
      nedir: {
        once: 'The game’s own stock of KEYS for sale.',
        sonra: 'Design, not in the game yet: The game’s own stock of KEYS for sale.',
      },
      prototip: {
        once: 'In-game figure.',
        sonra: 'Not in this game yet: no figure is shown.',
      },
    },
  },

  'transparency.treasuries': {
    kod: 'M3-MIMARI-NOTU §5.7 · §9 D9: buyback / USDC rezerv / mint adresleri Faz 3 — oyunda yok, ekranda çizilmez (AI Automation S9 L084 · L244)',
    alanlar: {
      nedir: {
        once: 'The programs that hold the reward supply.',
        sonra: 'Design, not in the game yet: The programs that hold the reward supply.',
      },
      prototip: {
        once: 'In-game figures: 1,875 KEYS a day since an in-game launch.',
        sonra: 'Not in this game yet: the treasury programs don’t exist, so no figure is shown.',
      },
    },
  },

  'transparency.referral': {
    kod: 'M3-MIMARI-NOTU §5.7 · §9 D9: buyback / USDC rezerv / mint adresleri Faz 3 — oyunda yok, ekranda çizilmez (AI Automation S9 L084 · L244)',
    alanlar: {
      nedir: {
        once: 'What the game earns when players trade KEYS and H2O inside it.',
        sonra: 'Design, not in the game yet: What the game earns when players trade KEYS and H2O inside it.',
      },
      prototip: {
        once: 'In-game figure.',
        sonra: 'Not in this game yet: no figure is shown.',
      },
    },
  },

  'transparency.locked': {
    kod: 'M3-MIMARI-NOTU §5.7 · §9 D9: buyback / USDC rezerv / mint adresleri Faz 3 — oyunda yok, ekranda çizilmez (AI Automation S9 L084 · L244)',
    alanlar: {
      nedir: {
        once: 'KEYS that players locked to vote.',
        sonra: 'Design, not in the game yet: KEYS that players locked to vote.',
      },
      prototip: {
        once: 'In-game figure.',
        sonra: 'Not in this game yet: no figure is shown.',
      },
    },
  },

  'transparency.emission': {
    kod: 'M3-MIMARI-NOTU §5.7 · §9 D9: buyback / USDC rezerv / mint adresleri Faz 3 — oyunda yok, ekranda çizilmez (AI Automation S9 L084 · L244)',
    alanlar: {
      nedir: {
        once: 'How many KEYS go out, and what buying them back costs.',
        sonra: 'Design, not in the game yet: How many KEYS go out, and what buying them back costs.',
      },
    },
  },

  'transparency.addresses': {
    kod: 'M3-MIMARI-NOTU §5.7 · §9 D9: buyback / USDC rezerv / mint adresleri Faz 3 — oyunda yok, ekranda çizilmez (AI Automation S9 L084 · L244)',
    alanlar: {
      nedir: {
        once: 'Every figure on this page points to the account it is read from.',
        sonra: 'Design, not in the game yet: Every figure on this page points to the account it is read from.',
      },
      prototip: {
        once: 'In-game addresses that do not exist on chain.',
        sonra: 'Not in this game yet: no address is shown.',
      },
    },
  },

  'transparency.history': {
    kod: 'sk-seffaflik (SEFFAFLIK_GUN_SAYISI 30, rollup 00:10 UTC yalnız kapanmış günü yazar, ilk SK kaydından önce satır yok, sessiz gün rows 0, gün ucu tür başına iz + imza) · §9 D9',
    alanlar: {
      zincir: {
        once: 'on-chain',
        sonra: 'off-chain',
      },
      nedir: {
        once: 'Each bar is one day’s buyback budget against the 1,875 USDC it needed.',
        sonra: 'Each bar is one closed day of the game’s ledger. Design, not in the game yet: each bar as one day’s buyback budget against the 1,875 USDC it needed.',
      },
      nasil: {
        once: [
          'A day’s budget is the previous day’s revenue.',
          'Dashed line: the need, equal to the KEYS distributed that day.',
          'Ember bars: weak days, when the budget fell short and the difference stayed in circulation.',
          'Tap a bar for its breakdown.',
        ],
        sonra: [
          'A day runs from 00:00 to 00:00 UTC and is written once it closes; the day in progress is shown apart and marked as still filling in.',
          'Design, not in the game yet: a dashed line for the need, equal to the KEYS distributed that day.',
          'A day with no activity shows zero; days before the game’s first ledger entry have no bar. Design, not in the game yet: ember bars for weak buyback days.',
          'Tap a bar for its breakdown: each kind of ledger entry with its row count, and the day’s signature.',
        ],
      },
      prototip: {
        once: 'Seeded in-game days.',
        sonra: 'Real days from the game server’s ledger, 30 at most.',
      },
    },
  },

  'terminal.costs': {
    kod: 'sk.config.ts (SK_UCRET_BPS = 10, MARKETS: impact · slippage · borrow) · perps.rules.ts closePosition (likidasyonda payout 0, costs.close görünür; KARAR 3 dipnotu, LKQGRXRH)',
    alanlar: {
      nasil: {
        once: [
          'Open fee 0.06% of size; close fee 0.06% of the position’s value at close (in-game).',
          'Price impact: 1 basis point per $2.5M of size on BTC ($1.5M on ETH, $1M on SOL, $150K on JUP), charged on the whole size.',
          'Slippage against you at open and at close: 1 basis point on BTC and ETH, 2 on SOL, 6 on JUP (in-game).',
          'Borrow, Jupiter Perps’ version of funding, accrues continuously: 0.0012% of size an hour on BTC, 0.0014% on ETH, 0.0018% on SOL, 0.003% on JUP (in-game).',
          'What sinks new traders isn’t guessing direction; it’s the costs they never see.',
        ],
        sonra: [
          'Open fee 0.1% of size; close fee 0.1% of the position’s value at close. On liquidation the close fee comes out of the lost collateral.',
          'Price impact: 1 basis point per $2.5M of size on BTC ($1.5M on ETH, $1M on SOL, $150K on JUP), charged on the whole size.',
          'Slippage against you at open and at close: 1 basis point on BTC and ETH, 2 on SOL, 6 on JUP (in-game).',
          'Borrow, Jupiter Perps’ version of funding, accrues continuously: 0.0012% of size an hour on BTC, 0.0014% on ETH, 0.0018% on SOL, 0.003% on JUP (in-game).',
          'What sinks new traders isn’t guessing direction; it’s the costs they never see.',
        ],
      },
      prototip: {
        once: 'In-game parameters shaped like Jupiter Perps.',
        sonra: 'The open and close fee is 0.1%, the game’s own fee. Price impact, slippage and borrow are in-game parameters shaped like Jupiter Perps.',
      },
    },
  },

  'arcade.round': {
    kod: 'arcade-tur.rules.ts (BTC · ARCADE_TUR_MS 60 s saat hizalı · ARCADE_CAGRI_MS 12 s · ARCADE_GIRIS_GOLD 1 · ARCADE_MIKTARLAR 10/50/100/500) · arcade.service.ts (paylaşılan tur, yalnız gerçek girişler, lockAt/closeAt anının fiyatı, VOID → stake + gold iade, kilitte recordActivity EXECUTE) · sk-arcade (2026-09-27)',
    alanlar: {
      nedir: {
        once: 'Will the price be higher or lower when the round closes than at its lock?',
        sonra: 'Will BTC be higher or lower when the round closes than at its lock?',
      },
      nasil: {
        once: [
          'You enter the next round only, and there is no cancel after entry.',
          'Entry closes at the lock. The lock price is the price at that moment; the round closes one round length later.',
          'Durations as on Jupiter: 1-minute rounds only on BTC and SOL, 5- and 15-minute rounds on every market.',
          'Entry: 1 gold (in-game value). Stake: virtual dollars from your shared balance.',
          'The countdown, the swinging odds and the smaller side’s ~10x are the thrill.',
        ],
        sonra: [
          'You enter the round that is called, at least 12 seconds before its lock, and there is no cancel after entry.',
          'Entry closes at the lock. The lock price is the price at that moment; the round closes one round length later.',
          'Today: one-minute BTC rounds on the clock, shared by every player. Design, not in the game yet: SOL rounds and 5- and 15-minute rounds on every market, as on Jupiter.',
          'Entry: 1 gold. Stake: $10, $50, $100 or $500 of virtual dollars from your shared balance; if either one is short, nothing is taken.',
          'The countdown and the odds moving as real players enter are the thrill.',
        ],
      },
      prototip: {
        once: 'Binance prices where the stream answers; SpaceX, KEYS and H2O, and any stream that doesn’t answer, run on a labeled in-game price.',
        sonra: 'Rounds run on the game server with Binance’s live BTC price read at the lock and at the close. If either price can’t be read, the round is void and your stake and gold come back. An entry keeps your Daily Streak when its round locks.',
      },
    },
  },

  'arcade.pool': {
    kod: 'arcade-tur.rules.ts havuzlar (yalnız gerçek girişler) · arcade.rules.ts settle/payoutMultiple (ücret yok; eşit fiyat → iade; kazanan havuz boşsa kaybeden stake kimseye ödenmez) · arcade.service.ts turuKilitle (havuz kilitte donar, multiple son havuzdan)',
    alanlar: {
      nedir: {
        once: 'Every stake in the round sits in one pot.',
        sonra: 'Every real stake in the round sits in one pot.',
      },
      nasil: {
        once: [
          'The losers’ stakes go to the winners in proportion to what they put in.',
          'Payout multiple = whole pool ÷ your side’s pool, stake included.',
          'When the smaller side wins, it’s a jackpot.',
          'If the close equals the lock price, everyone gets their stake back.',
          'No fee comes out of winnings (Jupiter takes 1%; the design sets none yet).',
        ],
        sonra: [
          'The losers’ stakes go to the winners in proportion to what they put in. If no one picked the winning side, the losing stakes are paid to no one.',
          'Payout multiple = whole pool ÷ your side’s pool, stake included.',
          'When the smaller side wins, it’s a jackpot.',
          'If the close equals the lock price, everyone gets their stake back.',
          'No fee comes out of winnings (Jupiter takes 1%; this game takes none).',
        ],
      },
      prototip: {
        once: 'In-game crowd stakes grow and swing until the lock, then freeze. Deeper markets and longer rounds draw bigger crowds.',
        sonra: 'Only real players’ stakes, pooled on the game server: no crowd is added, and a side no one picked shows 0. The pool freezes at the lock and every multiple is written from it.',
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
