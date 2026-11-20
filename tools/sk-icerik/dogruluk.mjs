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

  'arena.duel': {
    kod: 'queue.ts (60/180/300 s · en yakın ELO, pencere 50 × (1 + ⌊bekleme/10 s⌋) · 10 dk’da düşer) · duel.ts (piyasa royaleMarket dönüşü · forfeit · them.pnlPct · 60 s fiyatsız VOID + iade) · arena.rules.ts duelGold 10/5/0 · drawBandPct 0.01 · mac.service.ts SK_ARENA_STAKE/PAYOUT',
    alanlar: {
      nedir: {
        once: 'One on one for 1, 3 or 5 minutes.',
        sonra: 'One on one for 1, 3 or 5 minutes.',
      },
      prototip: {
        once: 'A bot opponent near your rating; its PnL follows the live market, its skill and its leverage. The presenter can settle a duel early on the current PnL.',
        sonra: 'On the game server: real players only, queued by length and paired by the closest rating; the rating window widens the longer you wait, and an unmatched entry lapses after 10 minutes. With no live price for 60 seconds, the duel is void and both players get the $1,000 and the battery back.',
      },
      nasil: {
        once: [
          'Same market, same $1,000 balance, each with their own keyboard’s leverage.',
          'The higher percent PnL at the end wins; within 0.01 percentage points it’s a draw.',
          'The opponent’s PnL bar runs live across from yours.',
          'Gold: 10 for a win, 5 for a draw, none for a loss (in-game). Arena points for the daily board.',
          'Players can’t stop the clock early. Forfeit (press twice) counts as a loss: your rating drops and it pays no gold and no arena points.',
          'Your match balance never touches your shared balance.',
        ],
        sonra: [
          'Same market, same $1,000 balance: pick BTC, ETH or SOL when you queue, or take the one turning every 10 minutes. Each player trades at their own equipped keyboard’s leverage; until the game server switches keyboards on for you, both trade at 1x.',
          'The higher percent PnL at the end wins; within 0.01 percentage points it’s a draw.',
          'The opponent’s PnL bar runs live across from yours.',
          'Gold: 10 for a win, 5 for a draw, none for a loss (in-game). Arena points for the daily board.',
          'Players can’t stop the clock early. Forfeit (press twice) counts as a loss: your rating drops and it pays no gold and no arena points.',
          'The $1,000 comes out of your shared balance when the duel starts, and what’s left goes back at the end: the duel’s profit or loss is yours.',
        ],
      },
    },
  },

  'lfa.focus': {
    kod: 'lfk.service.ts odakBaslat (SK_FOCUS_STAKE 100.000 P1X MAIN · batarya funBataryasi(FUN_KALDIRACI) = 1 gold · BTC/ETH/SOL/JUP · 60/180/300 s) · lfk.odak-koprusu.ts (emir /sk/terminal/positions + matchId; teminat seans nakdinden, tek açık) · focus.rules.ts (nakit < 1 $ erken biter · bitişten sonra 60 s fiyatsız VOID + iade) · SK_FOCUS_PAYOUT',
    alanlar: {
      nedir: {
        once: 'A timed session locked onto one coin.',
        sonra: 'LSA: a timed session locked onto one coin.', // Blok 466 · KARAR 134 (d): kısa ad bağı
      },
      prototip: {
        once: 'Binance prices where the stream answers. Focus trades don’t count on the cryptomarket board.',
        sonra: 'On the game server: orders go through the CryptoTerminal on the live price. If no live price arrives for 60 seconds after the end, the session is void and the $1,000 and the battery come back.',
      },
      nasil: {
        once: [
          'Pick a coin and 1, 3 or 5 minutes. The session takes a $1,000 stake from your shared balance.',
          'One battery powers it: 1 gold per 1x of your keyboard’s leverage, no H2O.',
          'Every order uses the whole session balance at your leverage, with Fun’s costs: fees, price impact, slippage and borrow.',
          'Each profitable close scores 250 × the combo multiplier and builds the focus combo; a loss breaks it unless a Steady Scope covers a small one.',
          'At the end the balance comes back and profit adds 1,000 points per 1%. A liquidation ends the session.',
        ],
        sonra: [
          'Pick BTC, ETH, SOL or JUP and 1, 3 or 5 minutes. The session takes a $1,000 stake from your shared balance.',
          'One battery powers it: 1 gold per 1x of leverage, no H2O. A session trades at your equipped keyboard’s leverage, fixed when it starts; until the game server switches keyboards on for you, sessions trade at 1x, so it costs 1 gold.',
          'You set each position’s margin from the session balance, one position at a time, with Fun’s costs: fees, price impact, slippage and borrow.',
          'Each profitable close scores 250 × the combo multiplier and builds the focus combo; a loss breaks it unless a Steady Scope covers a small one.',
          'At the end, what’s left of the session balance goes back to your shared balance, and profit adds 1,000 points per 1%. The session ends early if its balance falls below $1.',
        ],
      },
      dengeler: {
        once: [
          'High leverage can burn a session in seconds.',
        ],
        sonra: [
          'Once the game server switches keyboards on, leverage comes from keyboards, and high leverage can burn a session in seconds.',
        ],
      },
    },
  },

  'token.card': {
    kod: 'token karnesi ucu YOK (M1-D kapsamı)',
    alanlar: {
      // Blok 166 (KARAR 90): ⓘ gövdesinde üçüncü taraf adı yok; karşılaştırma sayısı kalır, ad rol
      // adına döner (adın evi KAYNAK İZİ kaydı). Yalnız bu satır; öteki satırlar prototip metni.
      nasil: {
        once: [
          'Mint and freeze authority: off or on.',
          'Top holders’ share, organic buyers, organic score (0–100, bot trades filtered) and Jupiter verification.',
          'Information only: it doesn’t filter markets. You learn to spot scam tokens while you play.',
        ],
        sonra: [
          'Mint and freeze authority: off or on.',
          'Top holders’ share, organic buyers, organic score (0–100, bot trades filtered) and swap-router verification.',
          'Information only: it doesn’t filter markets. You learn to spot scam tokens while you play.',
        ],
      },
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
          'Price ticks in your favor in a row build a combo, shown from 3x. Effects never change the rules.',
        ],
        sonra: [
          'PnL = position size × percent price change since entry, minus costs; a SHORT gains when the price falls. The percent shown is PnL ÷ your $1,000 margin.',
          'Size here = $1,000 margin × 5.0x = $5,000, so a 0.1% move is $5.',
          'The keyboard warms amber in profit and vents steam in loss.',
          'Price ticks in your favor in a row build a combo, shown from 3x. Effects never change the rules.',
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
        sonra: 'Live Data · Virtual $',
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
          'A daily gold claim after you play: 10 on day 1, +2 a day, up to 60 (in-game values); days 7, 30 and 100 add a streak cosmetic and a badge.',
          'Design, not in the game yet: the same streak deciding the 21 council seats among Primal Ancient Legendary owners.',
          'Days roll over at 00:00 UTC (in-game value).',
        ],
      },
      prototip: {
        once: 'Stored in this browser. A terminal position, an Arcade entry, a manipulation position, an LFA focus session, a duel or a royale seat all keep it.',
        sonra: 'Kept on the game server by CryptoHighway’s Daily Streak; an Arcade entry keeps it when its round locks, and a terminal position, a manipulation fill, an LFA run or focus session, a finished duel or royale and a finished Merge Fall or BTC Fall game keep it too.',
      },
    },
  },

  // ── M1-D S1-c (2026-09-27): terminal sunucuda KURULDU → metin koda uyar ──
  'terminal.feed': {
    kod: 'binance.service.ts (trade akışı, 500 ms flush, kopunca 5·10·20·40·60 s artan bekleme ±%30 jitter, `yenidenBaglanmaGecikmesi`; 418/429 → max(Retry-After, 60 s), en çok 24 sa) · terminal.fiyat.ts + terminal.gozcu.ts (TAZE_MS 5 s: OFFLINE’da tetik yok, açılış/kapanış 409 PRICE_OFFLINE; geri gelince o anki tik) · not §4.5 (istemci 5 s tek sayı, CONNECTING ≤ 8 s; IN-GAME fiyat YOK)',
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
          'CONNECTING waits up to 8 seconds for the first price. OFFLINE: the last price is more than 5 seconds old. Nothing is invented; the server reconnects after about 5 seconds, and each failed try roughly doubles the wait, up to 60 seconds. If Binance temporarily blocks the connection, the server waits at least 60 seconds, longer if Binance asks, up to 24 hours.',
          'While OFFLINE your position is frozen: no trigger fires, and opening or closing is refused. When LIVE returns, triggers check that moment’s price; the gap isn’t replayed.',
        ],
      },
      prototip: {
        once: 'stream.binance.com, then data-stream.binance.vision, then OFFLINE; after both streams fail it retries in 10 seconds. SpaceX, KEYS and H2O are always in-game prices: no Jupiter calls are made.',
        sonra: 'Binance’s live trade stream for BTC, ETH, SOL and JUP, read by the game server every 500 ms. A price older than 5 seconds is never used; there is no in-game stand-in price.',
      },
      // SOR-J (Blok 180, KARAR 22 c · 90): Jupiter okunmuyor → dengenin ikinci satırı
      // okunmayan kaynağın planını değil, okunan akışın gerçek bedelini söyler.
      dengeler: {
        once: [
          'Binance prices can’t be verified on-chain, and Binance’s API is closed to US IP addresses.',
          'Jupiter prices update every few seconds, and the free plan may not keep up as traffic grows.',
        ],
        sonra: [
          'Binance prices can’t be verified on-chain, and Binance’s API is closed to US IP addresses.',
          'If Binance goes quiet for 5 seconds, the price shows OFFLINE and trading waits: there is no backup source.',
        ],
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

  // ── Terminal grubu · "IN THIS GAME" satırları 2.0 sunucusuna (dal `sk-tr-terminal`, 2026-09-29) ──
  // #26'nın ayrılan 10 prototip alanı (tarayıcı, Web Worker, HMAC seans sırrı, uydurma 3.000 oyuncu) +
  // aynı sayfalarda koda uymayan cümleler (kline geçmişi, IN-GAME yedek fiyat, bakiye paydalı tahta, SK·AI nabzı,
  // deneme/ay sonu özeti). Dalga 3 tabanı: klavyeler (M2) sunucuda ama terminal okumaz; Fun tahtası S3-A kesiminde
  // öder (boards.play ile aynı). Kurulmamış olan "Design, not in the game yet:" işaretli (E-S kuralı). Yeni marka
  // adı eklenmedi (KARAR 22). TR eşi info-tr/terminal.icerik.tr.json elle, aynı anlam. Nöbet: terminal-bilgi-dogrulugu.
  'terminal.chart': {
    kod: 'IOS SKFiyatGrafigi.swift + RN (KARAR 159: GET /market/klines → Binance 1 dk mumlar, sunucu okur ve yollar; RN yedek yolu /market/chart noktalarından cihazda mum; canlı taze fiyat 500 ms, son mumu günceller; LightweightChartsIOS) · Onay 282 · terminal.fiyat.ts TAZE_MS 5 s (OFFLINE, uydurma nokta yok)',
    alanlar: {
      nasil: {
        once: [
          'History comes from Binance klines; each new trade then updates the live candle.',
          'Your entry is a solid line; liquidation and take-profit are dashed; stop-loss and trailing stop are dotted.',
          'Up candles are cool blue, down candles are ember. No green anywhere.',
        ],
        sonra: [
          'The game server reads the history from Binance and sends it to the app; each fresh price then updates the live candle.', // Onay 282 (KARAR 159): 1 dk mum Binance'ten, sunucu okur ve yollar
          'Your entry is a solid line; liquidation and take-profit are dashed; stop-loss and trailing stop are dotted.',
          'Up candles are cool blue, down candles are ember. No green anywhere.',
        ],
      },
      prototip: {
        once: 'Binance public klines and aggTrade stream, drawn with TradingView’s open-source Lightweight Charts. OFFLINE if Binance is unreachable; no history is invented.',
        sonra: 'Binance’s one-minute history and live trade stream, both as the game server reads them, drawn with TradingView’s open-source Lightweight Charts. When the stream stops, the price shows OFFLINE and no candle is invented.', // Onay 282 (komşu)
      },
    },
  },

  'terminal.markets': {
    kod: 'terminal.rules.ts TERMINAL_PAZARLARI [BTC, ETH, SOL, JUP] · terminal.service.ts modKapisi (Ranked 409 RANKED_NOT_OPEN) · terminal.fiyat.ts (yedek fiyat YOK) · likidite tabanı / haftalık oy ucu YOK',
    alanlar: {
      prototip: {
        once: 'BTC, ETH, SOL and JUP from Binance in both modes; no liquidity floor or weekly vote yet. An IN-GAME tag means Binance gives no price for it, so an in-game price is used.',
        sonra: 'Four markets, BTC, ETH, SOL and JUP, all on Binance’s live stream. Ranked isn’t open yet, and there is no liquidity floor or weekly vote yet. No market runs on a stand-in price: without a live price it shows OFFLINE.',
      },
    },
  },

  'terminal.leverage': {
    kod: 'terminal.rules.ts K3 FUN_KALDIRACI = leverageOf(standard, 0) = 1,0× · VARSAYILAN_KLAVYE (terminal.adapter klavyeRefi → keyboardRef null) · M2 SkKeyboard sunucuda var ama terminal kuşanılmış klavyeyi OKUMAZ · istemci kaldıraç göndermez',
    alanlar: {
      // Blok 166 (KARAR 90): ⓘ gövdesinde üçüncü taraf adı yok; karşılaştırma sayısı kalır, ad rol
      // adına döner (adın evi KAYNAK İZİ kaydı). Yalnız bu satır; öteki satırlar prototip metni.
      nasil: {
        once: [
          'Standard 1x–2x · 10 levels',
          'Paragon 2x–10x · 80 levels',
          'Ancient 10x–25x · 150 levels',
          'Legendary 25x–50x · 250 levels',
          'Ancient Legendary 50x–125x · 750 levels (50x is Hyperliquid’s cap)',
          'Primal 125x–250x · 1,250 levels (125x is the Binance, OKX and Bitget cap)',
          'Primal Ancient Legendary 250x (Jupiter Perps’ cap)',
          'Each + adds 0.1x: 2,490 levels from 1x to 250x.',
        ],
        sonra: [
          'Standard 1x–2x · 10 levels',
          'Paragon 2x–10x · 80 levels',
          'Ancient 10x–25x · 150 levels',
          'Legendary 25x–50x · 250 levels',
          'Ancient Legendary 50x–125x · 750 levels (50x is Hyperliquid’s cap)',
          'Primal 125x–250x · 1,250 levels (125x is the Binance, OKX and Bitget cap)',
          'Primal Ancient Legendary 250x (an on-chain perps exchange’s cap)',
          'Each + adds 0.1x: 2,490 levels from 1x to 250x.',
        ],
      },
      prototip: {
        once: 'In-game keyboards in this browser.',
        sonra: 'Once the game server switches keyboards on for you, every position takes the leverage of your equipped keyboard; until then it opens on one default slot, Standard +0, at 1.0x.',
      },
    },
  },

  'terminal.equip': {
    kod: 'M2 sk-klavye/klavye.service.ts (SkKeyboard, equipped) · terminal.service.ts pozisyonAc VARSAYILAN_KLAVYE sabit, kusanilmisKlavye ÇAĞRILMAZ · deneme klavyesi terminalde yok · su bloğu ucu YOK',
    alanlar: {
      // Blok 166 (KARAR 57 f): ekranın adı Quantum Reforge; "the forge" / "forge material" → Quantum Reforge.
      nasil: {
        once: [
          "Each keyboard carries its own position, its own batteries and its own leverage.",
          "The equipped keyboard sets the leverage and the batteries of your next position.",
          "Open positions stay on the keyboard that opened them when you switch.",
          "Trial keyboards are marked trial: Fun only, and they go back to the forge when the trial ends.",
        ],
        sonra: [
          "Each keyboard carries its own position, its own batteries and its own leverage.",
          "The equipped keyboard sets the leverage and the batteries of your next position.",
          "Open positions stay on the keyboard that opened them when you switch.",
          "Trial keyboards are marked trial: Fun only, and they go back to the Quantum Reforge when the trial ends.",
        ],
      },
      prototip: {
        once: 'Keyboards are kept in this browser. The waterblock, which raises a keyboard’s one-position cap, isn’t built yet.',
        sonra: 'Your keyboards are kept on the game server. Once the game server switches keyboards on for you, the keyboard you equip sets leverage and batteries here, trial keyboards included while they last, in Fun only; until then every position opens on Standard +0, the one default slot. Design, not in the game yet: the waterblock that raises a keyboard’s one-position cap.',
      },
    },
  },

  'terminal.side': {
    kod: 'terminal.service.ts pozisyonAc (canlı tik ≤ 5 s yoksa 409 PRICE_OFFLINE · perps.rules openPosition kayma + ücret · FUN_KALDIRACI 1,0× · Ranked 409)',
    alanlar: {
      prototip: {
        once: 'Opens in this browser at the live Binance price with in-game slippage and fees.',
        sonra: 'The game server opens it at the live Binance price, with slippage and fees, at 1.0x in Fun; Ranked isn’t open yet. If the price is more than 5 seconds old, opening is refused.',
      },
    },
  },

  'terminal.battery': {
    kod: 'terminal.rules.ts K1 funBataryasi = max(1, floor(kaldıraç)) gold, H2O 0 · terminal.service.ts pozisyonAc consumeUserItemByCode GOLD aynı transaction\'da (409 NO_BATTERY) · K2 Ranked kapalı',
    alanlar: {
      // Blok 166 (KARAR 57 f): ekranın adı Quantum Reforge; "the forge" / "forge material" → Quantum Reforge.
      nasil: {
        once: [
          "Fun: leverage × 1 gold. Ranked: leverage × 1 gold + leverage × 1 H2O. A 250x Ranked battery is 250 gold + 250 H2O.",
          "A battery is spent when its position opens and never comes back, whatever the result. Liquidation burns it.",
          "Upgrading a keyboard keeps loaded batteries; they open at the new leverage.",
          "Batteries on a keyboard used up as forge material are lost with it.",
          "The price is fixed in tokens: the same H2O buys the same batteries whatever H2O trades at.",
          "When batteries run out, a small window refills them on the spot.",
        ],
        sonra: [
          "Fun: leverage × 1 gold. Ranked: leverage × 1 gold + leverage × 1 H2O. A 250x Ranked battery is 250 gold + 250 H2O.",
          "A battery is spent when its position opens and never comes back, whatever the result. Liquidation burns it.",
          "Upgrading a keyboard keeps loaded batteries; they open at the new leverage.",
          "Batteries on a keyboard used up as Quantum Reforge material are lost with it.",
          "The price is fixed in tokens: the same H2O buys the same batteries whatever H2O trades at.",
          "When batteries run out, a small window refills them on the spot.",
        ],
      },
      prototip: {
        once: 'Batteries are paid from in-game balances. Spending one on every position, not only on liquidation, is a prototype assumption.',
        sonra: 'Today a Fun battery is 1 gold, because leverage is 1.0x (leverage rounded down, never below 1). The gold is taken the moment the position opens and never comes back. Ranked isn’t open yet, so no H2O is spent.',
      },
    },
  },

  'terminal.margin': {
    kod: 'terminal.service.ts centTeminat (tam cent) · applyMutationTx pool MAIN: açılışta −teminat (sk-pos-open), kapanışta +ödeme (sk-pos-close) · h.34 tek havuz',
    alanlar: {
      prototip: {
        once: 'Your in-game balance in this browser.',
        sonra: 'Your virtual-dollar balance on the game server, the same one the rest of the game uses. The margin, counted in whole cents, leaves it when the position opens, and whatever the close pays comes back to it.',
      },
    },
  },

  'terminal.liquidation': {
    kod: 'terminal.gozcu.ts (her canlı tikte checkTriggers; OFFLINE\'da hiçbir tetik yok; bayraktan bağımsız; likidasyonda sendNotificationEvent TRADE) · perps.rules MAINTENANCE_RATE 0,002 · IOS SKPozisyonPaneli likidasyonaKalanOran < 0,25 → kartta uyarı satırı (push değil)',
    alanlar: {
      nasil: {
        once: [
          'Liquidation happens when equity falls to 0.2% of position size (in-game maintenance margin).',
          'The margin is lost, the battery burns and the loss counts on the leaderboard. Hiding losses is impossible.',
          'Higher leverage puts the line closer to the price.',
          'Borrow pulls the line toward the price the longer the position stays open.',
          'A notification fires once the price has covered three quarters of the way from entry to liquidation.',
        ],
        sonra: [
          'Liquidation happens when equity falls to 0.2% of position size (in-game maintenance margin).',
          'The margin is lost, the battery burns and the loss counts on the leaderboard. Hiding losses is impossible.',
          'Higher leverage puts the line closer to the price.',
          'Borrow pulls the line toward the price the longer the position stays open.',
          'Once the price has covered three quarters of the way from entry to liquidation, the position card shows a warning.',
        ],
      },
      prototip: {
        once: 'Checked on every price update in this browser, on every screen.',
        sonra: 'The game server checks every live price, whether the app is open or not, and sends you a notification when a position is liquidated. While the price is OFFLINE, nothing is checked.',
      },
    },
  },

  'terminal.orders': {
    kod: 'terminal.gozcu.ts (her canlı tikte nextTrailAnchor → checkTriggers: likidasyon → SL → TP → trailing; çapa sunucuda, DB\'ye ≤ 1/s koşullu; OFFLINE\'da tetik yok)',
    alanlar: {
      prototip: {
        once: 'Checked on every price update in this browser.',
        sonra: 'The game server checks them on every live price, whether the app is open or not, and keeps the trailing stop’s best price. While the price is OFFLINE, none of them fires.',
      },
    },
  },

  'terminal.position': {
    kod: 'terminal.service.ts pozisyonAc (ActiveMission SK_1; klavyeYuvasiKosulu(VARSAYILAN_KLAVYE) açıksa 409 POSITION_OPEN) · pozisyonlar (GET /positions) · terminal.rules.ts karne (movePct = mark açılış → kapanış · breakEvenMovePct = costs.total ÷ size) + iOS SKKarneEkseni (short\'ta eksi, KARAR 160 d) — Onay 286 (2), KARAR 161 e',
    alanlar: {
      nasil: {
        once: [
          'One position per keyboard in the first release; the waterblock raises the cap later.',
          'Net PnL includes every cost paid so far and the cost of closing right now.',
          'PnL % is net PnL ÷ margin.',
          'The borrow fee counter runs while the position is open.',
        ],
        sonra: [
          'One position per keyboard in the first release; the waterblock raises the cap later.',
          'Net PnL includes every cost paid so far and the cost of closing right now.',
          'PnL % is net PnL ÷ margin.',
          'The borrow fee counter runs while the position is open. Price move is the mark price change from open to close; slippage is in the Costs line. Break-even move is Costs ÷ size: the price move that covers them; minus for a short.',
        ],
      },
      prototip: {
        once: 'Stored in this browser.',
        sonra: 'Kept on the game server. The terminal doesn’t use your keyboards yet, so it has one slot: one position open at a time.',
      },
    },
  },

  'terminal.close': {
    kod: 'terminal.service.ts pozisyonuKapatUc → pozisyonuKapat (canlı tik yoksa 409 PRICE_OFFLINE, pozisyon açık kalır; ödeme MAIN\'e; terminal.imza Ed25519 v2) · SK·AI ucu YOK (IOS\'ta 8 s nabız kurulu ama tetikleyen yok)',
    alanlar: {
      nasil: {
        once: [
          'It fills at the mark price with slippage against you and the close fee.',
          'You get back what is left of the margin plus or minus PnL; the result lands in your virtual balance and your signed trade record.',
          'The battery doesn’t come back.',
          'When the AI prepares a close, the key pulses for 8 seconds; only your press closes the position.',
        ],
        sonra: [
          'It fills at the mark price with slippage against you and the close fee.',
          'You get back what is left of the margin plus or minus PnL; the result lands in your virtual balance and your signed trade record.',
          'The battery doesn’t come back.',
          'Design, not in the game yet: when the AI prepares a close, the key pulses for 8 seconds, and only your press closes the position.',
        ],
      },
      prototip: {
        once: 'Closes in this browser at the live price and signs the record with the in-game session secret.',
        sonra: 'The game server closes it at the live price, pays the result into your virtual balance and signs the record with its own key. If the price is more than 5 seconds old, the close is refused and the position stays open.',
      },
    },
  },

  'terminal.history': {
    kod: 'terminal.imza.ts (Ed25519, sürüm v2-ed25519, GET /sk/terminal/signing-key açık anahtar) · trade-log.rules canonicalTrade V2 (V1 alanları + mode + waived + pnlPct + costs toplamı) · terminal.service islemler monthCostsUsd · kesim sonrası kayıt yayını / ay sonu özeti ucu YOK',
    alanlar: {
      nasil: {
        once: [
          'Your session key signs each record, so anyone can recompute the leaderboard.',
          'Winners’ records are opened after each cutoff.',
          'Verify recomputes the signature right here.',
          'The line above the table is this month’s cost total so far; the product also sends a month-end summary.',
        ],
        sonra: [
          'The game server signs each record with its own key and publishes the matching public key, so a record can’t be changed without the check failing.',
          'Design, not in the game yet: winners’ records opened after each cutoff.',
          'Verify checks the signature right here, on your device.',
          'The line above the table is this month’s cost total so far. Design, not in the game yet: a month-end summary.',
        ],
      },
      prototip: {
        once: 'HMAC-SHA256 with an in-game session secret over id, market, side, leverage, margin, size, entry and exit price, open and close time, reason, payout and net PnL. Percent PnL, the Fun or Ranked mode, the gifted-costs flag and the cost total are signed too, and records signed before those fields were added still verify.',
        sonra: 'An Ed25519 signature from the game server over id, market, side, leverage, margin, size, entry and exit price, open and close time, reason, payout, net PnL, percent PnL, the Fun or Ranked mode, the gifted-costs flag and the cost total. Verify checks it on your device against the server’s public key.',
      },
    },
  },

  'terminal.leaderboard': {
    kod: 'terminal.service.ts tahta (SK_1 FUN CLOSED, closedAt ≥ gunBasi 00:00 UTC; Σ net ÷ Σ teminat; TAHTA_SATIR 20) · sk-kesim/kesim.kaynak.ts PLAY_KAYNAGI aynı ölçü · kesim.service.ts kesimTik (her dakika, bayraktan bağımsız; ilk 100, 1/sıra, ödenmeyen basılmaz) · sk.config.ts rewards playH2OPool 1_000 / playGoldPool 500 · NFT/deneme klavyesi YOK',
    alanlar: {
      nedir: {
        once: 'Fun cryptomarket, ranked live by the day’s PnL %: net PnL of Fun trades closed since the last cutoff ÷ your virtual balance at that cutoff.',
        sonra: 'Fun cryptomarket, ranked live by the day’s PnL %: net PnL of Fun trades closed since the last cutoff ÷ the margin you put into them.',
      },
      nasil: {
        once: [
          'Rewards: H2O, gold and cosmetic and prestige NFTs. No KEYS: KEYS come only from Ranked’s cryptomarket.',
          'Trial keyboards count here, in Fun.',
          'No minimum trade count: a single trade can place you.',
        ],
        sonra: [
          'Rewards: H2O and gold, paid at the 00:00 UTC cutoff. Design, not in the game yet: cosmetic and prestige NFTs. No KEYS: KEYS come only from Ranked’s cryptomarket.',
          'Positions opened with a trial keyboard count here, in Fun.',
          'No minimum trade count: a single trade can place you.',
        ],
      },
      prototip: {
        once: '3,000 in-game players computed in a Web Worker. The top 100 share 1,000 H2O and 500 gold a day on the 1/rank curve (in-game); no NFTs are paid.',
        sonra: 'Every player with a Fun trade closed since 00:00 UTC, ranked live on the game server; the top 20 show by username. At the 00:00 UTC cutoff the top 100 are paid once on the 1/rank curve from a pool of 1,000 H2O and 500 gold, whatever the curve leaves unpaid is not minted, and the board starts over.',
      },
    },
  },

  'terminal.heat': {
    kod: 'IOS SKKlavyeYuvasi.swift (ısı PnL %\'den, buharEsigiPct −1, istemci efekti) · sunucuda ısı yok',
    alanlar: {
      prototip: {
        once: 'CSS variables on the keyboard art, updated with the price.',
        sonra: 'Drawn on your device from your position’s live PnL; below -1% the keyboard lets off steam. It changes nothing on the game server.',
      },
    },
  },

  // ── BOARDS / KESİM (M3 · S3-A, 2026-09-28; `M3-MIMARI-NOTU.md` §5.1 · §9 D7) ──
  // Kesim motoru kuruldu: günlük pencere 00:00 UTC, kaynağı kurulu kulvar (play ·
  // arcade) ödenir, kurulmamış kulvar LİSTELENMEZ (AI Automation S9 L238), ödenmeyen
  // havuz basılmaz, kayıt Ed25519 imzalı. Haftalık/aylık KEYS kulvarları ve öteki
  // Fun board'ları kaynağı takılınca gelir — "Design, not in the game yet".
  // Test: tests/sk/sk-kesim-vektorler.test.ts › "boards ⓘ".
  'boards.periods': {
    kod: 'kesim.service.ts kesimTik (pencere = UTC günü, competition.rules nextCutoffAt; kaçan pencereler sırayla) · kesim.kaynak.ts kuruluKaynaklar (weekly*/monthly* kaynağı yok → listelenmez, ödenmez) · sk.config.ts rewards weeklyPool 1_250 / monthlyPool 2_500',
    alanlar: {
      nedir: {
        once: 'Every board runs on four clocks.',
        sonra: 'Every board runs on four clocks; today the daily one is on the game server.',
      },
      nasil: {
        once: [
          'Daily resets every day at the cutoff.',
          'Weekly and monthly build up until the period ends.',
          'All time never resets: permanent reputation.',
          'Weekly, monthly and season KEYS come on top of the daily 625 per lane, not out of it.',
        ],
        sonra: [
          'Daily resets every day at the 00:00 UTC cutoff; a missed cutoff is caught up in order, never skipped.',
          'Design, not in the game yet: weekly and monthly lanes building up until the period ends.',
          'Design, not in the game yet: all time, which never resets.',
          'Design, not in the game yet: weekly, monthly and season KEYS on top of the daily 625 per lane.',
        ],
      },
      prototip: {
        once: 'Only trade PnL average and account % have weekly, monthly and all time tabs. Weekly 1,250 and monthly 2,500 KEYS per lane are in-game values, paid at scheduled cutoffs (Monday 00:00 UTC and the 1st); all time pays nothing.',
        sonra: 'The daily cutoff runs on the game server every minute after 00:00 UTC and pays each finished day once. Design, not in the game yet: weekly (1,250 KEYS per lane) and monthly (2,500) lanes, which need the Ranked lanes’ source; all time pays nothing.',
      },
    },
  },
  'boards.unrewarded': {
    kod: 'kesim.kaynak.ts (kurulu kaynaklar yalnız play · arcade; hacim ve kazanma oranı kulvarı yok) · kesim.service.ts board (kaynaksız kulvar 404 LANE_NOT_INSTALLED)',
    alanlar: {
      nedir: {
        once: 'Tabs without rewards, kept clearly apart from the rewarded lanes.',
        sonra: 'Design, not in the game yet: tabs without rewards, kept clearly apart from the rewarded lanes.',
      },
      prototip: {
        once: 'In-game players; Ranked trades only.',
        sonra: 'Not in the game yet: Ranked trades are recorded on the game server, but no board reads their volume or win rate until the Ranked lanes are installed.',
      },
    },
  },
  'boards.play': {
    kod: 'kesim.kaynak.ts PLAY_KAYNAGI (ActiveMission SK_1 FUN CLOSED, Σ net / Σ teminat) · ARCADE_KAYNAGI (SkArcadeEntry.profit) · kesim.rules.ts buildCutoffRecord + laneReward (1/sıra, ilk 100) · sk.config.ts rewards 1_000/500 · 400/250 · kesim.service.ts oyuncuyaOde (H2O centi + gold tam sayı; ödenmeyen havuz basılmaz) · S5-ⓘ: manip/lfa/mergeFall/arena tahtaları sunucuda sıralar (piyasa.route /manip/board · /lfk/me · /merge-fall/board · /arena/board), kesim kaynağı bağlı değil',
    alanlar: {
      nedir: {
        once: 'Every Fun module has its own board.',
        sonra: 'Every Fun module has its own board; the game server ranks six today and pays two.',
      },
      nasil: {
        once: [
          'Rewards: H2O, gold and cosmetic and prestige NFTs such as badges, profile pictures and frames.',
          'No KEYS: KEYS come only from Ranked’s cryptomarket.',
          'Trial keyboards count here.',
        ],
        sonra: [
          'Rewards: H2O and gold, paid at the 00:00 UTC cutoff. Design, not in the game yet: cosmetic and prestige NFTs such as badges, profile pictures and frames.',
          'No KEYS: KEYS come only from Ranked’s cryptomarket.',
          'Trial keyboards count here.',
        ],
      },
      prototip: {
        once: 'Daily in-game pools for each top 100 on the same 1/rank curve: cryptomarket 1,000 H2O and 500 gold; Arcade, manipulation mode, LFA, Merge Fall and PvP Arena 400 H2O and 250 gold each. No NFTs are paid at the cutoff.',
        sonra: 'On the game server today: the cryptomarket board (Fun positions closed since the last cutoff, ranked by net PnL %) and the Arcade board (settled rounds’ profit) are paid. Each pays its top 100 at the cutoff on the same 1/rank curve — cryptomarket 1,000 H2O and 500 gold, Arcade 400 H2O and 250 gold; whatever the curve doesn’t pay is not minted. The manipulation mode, LFA, Merge Fall and PvP Arena boards rank today’s players but aren’t paid yet. No NFTs are paid at the cutoff.',
      },
    },
  },
  'boards.records': {
    kod: 'kesim.service.ts kesimKaydiniImzalaVarsa (Ed25519, kanon sk-cutoff:<digest>) · kesimKaydi (yalnız kendi kaydı: /sk/cutoff/:windowStart) · başkasının kaydını açan uç yok',
    alanlar: {
      nedir: {
        once: 'The signed trade records of reward winners open to everyone right after each cutoff.',
        sonra: 'Design, not in the game yet: the signed trade records of reward winners open to everyone right after each cutoff.',
      },
      prototip: {
        once: 'Other winners’ records aren’t browsable yet; your own are signed and verifiable in the terminal and on your profile.',
        sonra: 'Other winners’ records aren’t browsable yet. Your own cutoff record is signed by the game server (Ed25519) and readable through the cutoff endpoints; the screen that shows it is not in the game yet.',
      },
    },
  },
  // ── M2 · Quantum Reforge adı (sk-forge-ad, 2026-09-28): S2-f'in kapsam dışı bıraktığı "Forge" ──
  // Kaynak: M2-MIMARI-NOTU.md §9 D1 + T18 (Reader 2026-09-07 "Onun ismi Quantum Reforge"; KARAR 16).
  // Mekaniğin oyuncuya okunan adı Quantum Reforge, fiil "reforge". YALNIZ AD değişti: anlam, sayı,
  // "Design, not in the game yet" işareti aynen (D8 anlatımı bu dilimin değil). Hariç: terminal.*
  // (sk-terminal) · landing.* (landing.keyboard dışı, E-S). Test: tests/sk/quantum-reforge-adi.test.ts.

  // ── Ranked açılışı ⓘ (C-R, DERSLER KARAR 56 (c) · RANKED-ACILIS-MIMARI-NOTU §2.2 c/e) ──
  // Ağ ücreti bir Solana işleminin bedelidir; oyunda zincir işlemi yok → ücret alınmaz, sunucu
  // `networkFeeH2o: 0` yollar (terminal.rules.ts funBataryasi). Bütün ağ ücreti anlatısı ve
  // Ranked bataryası "Design, not in the game yet:" önekini alır; demo H2O fiyatı ($0.10)
  // `prototip`ten kalkar (uydurma sayı). Ranked kapalı (409 RANKED_NOT_OPEN) → bugün hiçbir
  // Ranked bataryası ödenmez. Açılış günü (bayrakla aynı gün, ayrı commit) açılışla doğru olan
  // satırlar önekten çıkar: craft.mode.nasil[1] · craft.battery.nasil[0] · craft.battery.prototip.
  // Test: tests/sk/erisilen-bilgi-dogrulugu.test.ts (E-R).

  'craft.fee': {
    kod: 'T18 · M2 notu §9 D1 (tek ad Quantum Reforge) · KARAR 56 (c): oyunda zincir işlemi yok, terminal.rules.ts funBataryasi networkFeeH2o 0 · terminal.service.ts kotasyon battery alanı sunucudan',
    alanlar: {
      nedir: {
        once: 'You never need SOL. The company pays the Solana fee through Kora and takes the same value from the transaction’s own currency.',
        sonra: 'Design, not in the game yet: you never need SOL. The company pays the Solana fee through Kora and takes the same value from the transaction’s own currency.',
      },
      nasil: {
        once: [
          'Ranked battery and gift H2O: the fee comes out in H2O.',
          'Forge after Paragon, marketplace, KEYS listing and vote lock: in key. Gold-only forge: in gold. A battery bought with USDC: in USDC. Jupiter swaps: inside the swap.',
          'The amount is the live price plus a small margin. Each confirmation screen shows it on its own line.',
        ],
        sonra: [
          'Design, not in the game yet: for a Ranked battery and for gift H2O, the fee comes out in H2O.',
          'Design, not in the game yet: reforge after Paragon, Marketplace, KEYS listing and vote lock: in key. Gold-only reforge: in gold. A battery bought with USDC: in USDC. Jupiter swaps: inside the swap.',
          'Design, not in the game yet: the amount is the live price plus a small margin, and each confirmation screen shows it on its own line.',
        ],
      },
      prototip: {
        once: '0.000015 SOL at the live SOL price ($150 if there is none), charged in H2O at an in-game $0.10 plus 5%, rounded up to 0.01 H2O.',
        sonra: 'In the game there is no on-chain step, so no network fee is taken. The game server sends the fee as 0 H2O.',
      },
      dengeler: {
        once: ['H2O taken as fees goes to the company, not the treasury, and selling it for SOL adds sell pressure.'],
        sonra: ['Design, not in the game yet: H2O taken as fees goes to the company, not the treasury, and selling it for SOL adds sell pressure.'],
      },
    },
  },

  'craft.battery': {
    kod: 'KARAR 56 (b)(c)(e) · terminal.service.ts modKapisi → 409 RANKED_NOT_OPEN (kotasyon + pozisyonAc; hiçbir Ranked bataryası ödenmez) · funBataryasi networkFeeH2o 0 · batteryRanked okunmaz (Server DURUM "yüklü sayaç ayrı karar")',
    alanlar: {
      nasil: {
        once: [
          'Cost: leverage × 1 gold + leverage × 1 H2O.',
          'Each Ranked battery also pays the network fee in H2O, on its own line; that H2O goes to the company.',
          'The H2O goes back to the treasury in one on-chain transaction; opening the position afterwards is instant.',
          'Fun batteries and Ranked batteries are kept apart.',
        ],
        sonra: [
          'Design, not in the game yet: the cost is leverage × 1 gold + leverage × 1 H2O.',
          'Design, not in the game yet: each Ranked battery also pays the network fee in H2O, on its own line; that H2O goes to the company.',
          'Design, not in the game yet: the H2O goes back to the treasury in one on-chain transaction; opening the position afterwards is instant.',
          'Design, not in the game yet: Fun batteries and Ranked batteries are kept apart.',
        ],
      },
      prototip: {
        once: 'In-game balances.',
        sonra: 'Ranked isn’t open yet, so no Ranked battery is paid today. In the game there is no on-chain step, so no network fee is taken.',
      },
    },
  },

  'craft.trial': {
    kod: 'T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen)',
    alanlar: {
      nasil: {
        once: [
          'The forge cost is the sybil defense: a new account opens at most 2x with a Standard keyboard.',
          'Thousands of fake accounts would mean thousands of forges.',
        ],
        sonra: [
          'The reforge cost is the sybil defense: a new account opens at most 2x with a Standard keyboard.',
          'Thousands of fake accounts would mean thousands of reforges.',
        ],
      },
    },
  },

  'lfa.reforge': {
    kod: 'T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen) · Server-3 (S5-a′): lfk.service.ts esyaDemirci — gold → sk-zar zarAt ×2 (LFK_REFORGE) → reforges +1 → SkLfkForgeLog; FORGE_NOT_OPEN kalktı',
    alanlar: {
      nasil: {
        once: [
          'Two rolls of the forge’s verifiable dice pick the power and how strong it is.',
          'Costs 25 gold × the rarity multiplier (in-game).',
          'The item never burns.',
        ],
        sonra: [
          'Two rolls of Quantum Reforge’s verifiable dice pick the power and how strong it is.',
          'Costs 25 gold × the rarity multiplier (in-game).',
          'The item never burns.',
        ],
      },
      prototip: {
        once: 'The same dice as the forge.',
        sonra: 'On the game server: the gold is taken first, then two rolls of Quantum Reforge’s verifiable dice; the item’s reforge count goes up by one, and every attempt is kept in its reforge log.',
      },
      nedir: {
        once: 'Rerolls an item’s secondary power.',
        sonra: 'Rerolls an item’s secondary power.',
      },
    },
  },

  'lfa.plus': {
    kod: 'T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen) · Server-3 (S5-a′): lfk.service.ts esyaDemirci — gold → sk-zar zarAt ×1 (LFK_PLUS), başarısızlıkta eşya yanmaz, +10 MAX_PLUS → SkLfkForgeLog; FORGE_NOT_OPEN kalktı',
    alanlar: {
      nasil: {
        once: [
          'Up to +10. The chance falls from 90% at +0 to 22% at +9.',
          'Cost: 15 gold, times 1.5 for each level already reached: 15 at +0, 23 at +1, 577 at +9 (in-game).',
          'A failed attempt keeps the item as it was: nothing burns.',
          'One roll of the forge’s verifiable dice.',
        ],
        sonra: [
          'Up to +10. The chance falls from 90% at +0 to 22% at +9.',
          'Cost: 15 gold, times 1.5 for each level already reached: 15 at +0, 23 at +1, 577 at +9 (in-game).',
          'A failed attempt keeps the item as it was: nothing burns.',
          'One roll of Quantum Reforge’s verifiable dice.',
        ],
      },
      prototip: {
        once: 'The same dice as the forge.',
        sonra: 'On the game server: the gold is taken first, then one roll of Quantum Reforge’s verifiable dice; a failed attempt keeps the item as it was, and every attempt is kept in its reforge log.',
      },
      nedir: {
        once: 'Each + makes the passive and secondary powers 4% stronger.',
        sonra: 'Each + makes the passive and secondary powers 4% stronger.',
      },
    },
  },

  'week.page': {
    kod: 'T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen)',
    alanlar: {
      nasil: {
        once: [
          'The design’s example order: day 1 first position, day 2 forge, day 3 Ranked, day 4 a leaderboard reward.',
          'Everything stays open; the order only guides.',
        ],
        sonra: [
          'The design’s example order: day 1 first position, day 2 reforge, day 3 Ranked, day 4 a leaderboard reward.',
          'Everything stays open; the order only guides.',
        ],
      },
    },
  },

  // ── M2 · S2-f (2026-09-28): M2 yüzeylerinin ⓘ sayfaları bugünkü KARARA ──────────────
  // Kaynak: M2-MIMARI-NOTU.md §2 · §3 · §4 · §9 (KARAR 16). Mekaniğin adı QUANTUM REFORGE
  // (T18 · D1): oyuncuya "Forge" denmez, fiil "reforge". D8: KEYS · NFT · SOL/kira · kulvar ·
  // davet/hediye · konsey/oy anlatımı ÇIKTI — yer tutucu, "yakında", "M3" etiketi YOK.
  // Bütünüyle yapılmamış şeyi anlatan sayfa (forge.keys · forge.nft · inventory.weight ·
  // inventory.nft · packs.gift · wallet.passkey/value/keys/sol/rent/nfts · boards.unrewarded/
  // play/records) kimliğini korur, oyunun bugünkü gerçeğini anlatır. Çıkan metin prototipte
  // durur (`once`); M3/Faz 3'te o girdi silinince geri gelir — liste Server/DURUM.md'de.
  // `urun` alanı çizilmez ve İ3 gereği düzeltilmez. Test: tests/sk/m2-bilgi-dogrulugu.test.ts.
  // Kaynak izi: tools/kaynak-izi/m2-sabitler.tsv.
  //
  // S2-k (dal `sk-forge-keys`, 2026-10-02): KEYS defteri (M3 S3-A `SkWallet.keyUnits`) kuruldu ve
  // Quantum Reforge + paketler KEYS'i GERÇEKTEN düşüyor; aynı-eşya malzemesi ve hediye paketi
  // sunucuda. D8'in bu üç konudaki "kurulmamış" gerekçesi kalktı → forge.recipe · forge.copy ·
  // forge.keys · packs.odds · packs.buyback · packs.currency · packs.gift · inventory.nft ·
  // inventory.cosmetics bugünkü koda göre yazıldı (kaynak `kod` alanlarında). Core NFT / zincir /
  // şirket stoku anlatımı (D8 + token stratejisi) ÇİZİLMEZ — o cümleler `urun`da kalır.
  // "Your openings" sayfası `packs.gift` kimliğinden `packs.openings` ek sayfasına taşındı.

  'forge.recipe': {
    kod: 'sk-klavye/forge.rules.ts stepCost · chanceBps (Boost → 10.000) · sk.config.ts DEMO.forge (goldBase 10 · usdBase 100 · growth 1.0025 · chanceBps · transformChanceBps) · M2 notu §3.4 SkForgeLog (tek $transaction) · S2-k: KEYS adımları gerçek (sk-forge/forge.service.ts deltaKeyUnits) → prototipin nasil[3]\'ü doğru, düzeltme kalktı · T18 ad · KARAR 131 (Blok 436-S): nasil[1] malzeme tüketilir / used up, bedel harcanır / spent',
    alanlar: {
      baslik: {
        once: 'Forge recipe',
        sonra: 'Reforge recipe',
      },
      nedir: {
        once: 'gold + virtual $ + the same item (or a Copy Scroll) + a Boost Scroll = 100% success.',
        sonra: 'On a keyboard or its Master: gold + virtual $ + the same item (or a Copy Scroll) + a Boost Scroll = 100% success.',
      },
      nasil: {
        once: [
          'Without a Boost Scroll the chance of success drops. The odds are shown before every strike.',
          'On failure the item never burns. Only the materials and the costs are spent.',
          'Each + adds 0.1x. At the end of a band the keyboard transforms into the next tier instead.',
          'Standard’s 10 levels cost no KEYS. From the Paragon transformation on, every step also costs KEYS.',
        ],
        sonra: [
          'Without a Boost Scroll the chance of success drops. The odds are shown before every strike.',
          'On failure the item never burns. Only the materials are used up and the costs spent.',
          'Each + adds 0.1x. At the end of a band the keyboard transforms into the next tier instead.',
          'Standard’s 10 levels cost no KEYS. From the Paragon transformation on, every step also costs KEYS.',
        ],
      },
      prototip: {
        once: 'In-game odds without a Boost Scroll: Standard 90%, Paragon 75%, Ancient 60%, Legendary 50%, Ancient Legendary 40%, Primal 30%, transformations 50%. The first step costs 10 gold and $100, then 0.25% more each step. No network fee is charged here.',
        sonra: 'Odds without a Boost Scroll: Standard 90%, Paragon 75%, Ancient 60%, Legendary 50%, Ancient Legendary 40%, Primal 30%, transformations 50%. The first step costs 10 gold and $100, then 0.25% more each step. The game server takes the cost, rolls the dice and writes the result in one step.',
      },
    },
  },

  'forge.boost': {
    kod: 'sk-klavye/forge.rules.ts chanceBps (boost → 10.000) · refinement.service.ts BOOST_CHANCE_PER_SCROLL 5 · MAX_BOOST_SCROLLS 5 (CH motoru, donuk) · KARAR 21 tek scroll kodu (REFINEMENT_BOOST_SCROLL) · h.29 iki motor',
    alanlar: {
      nedir: {
        once: 'Makes the strike certain.',
        sonra: 'Makes a keyboard strike certain; on any other item it raises the chance.',
      },
      nasil: {
        once: [
          'One Boost Scroll turns the chance into 100%.',
          'Boost and Copy Scrolls come from drops, quests, purchases and Scroll Packs. Playing earns them; the hurried buy them.',
        ],
        sonra: [
          'On a keyboard or its Master, one Boost Scroll makes the chance 100%. On any other item, each Boost Scroll adds 5 points, up to 5 scrolls.',
          'It is one Boost Scroll for both: a single stack in your inventory, used by every reforge.',
        ],
      },
      prototip: {
        once: 'The first forge kit gives 1 Boost Scroll and 3 Copy Scrolls (in-game); Scroll Packs give more. The Boost switch starts on whenever you have one.',
        sonra: 'Scroll Packs add more Boost Scrolls; the keyboard reforge and the item reforge draw from the same stack.',
      },
    },
  },

  'forge.copy': {
    kod: 'sk-klavye/forge.rules.ts (özdeş eşya ya da Copy Scroll) · KARAR 21 tek scroll kodu (REFINEMENT_COPY_SCROLL) · M2 notu §3.1 tek envanter · S2-k sk-forge/forge.service.ts kopyalar (yalnız KLAVYE, aynı kademe +, deneme değil, ACTIVE) · kopyayiHarca (CONSUMED, batarya + kuşanma geçer) · engel MATERIAL_IN_USE (açık pozisyon)',
    alanlar: {
      nedir: {
        once: 'Every strike needs an identical item, or a Copy Scroll in its place.',
        sonra: 'Every keyboard or Master strike needs an identical item, or a Copy Scroll in its place.',
      },
      nasil: {
        once: [
          'An identical item has the same tier and the same + level. It is used up.',
          'A Copy Scroll stands in for the identical item.',
        ],
        sonra: [
          'An identical item is another keyboard of yours with the same tier and the same + level, not a trial keyboard. It is used up, and its batteries move to the keyboard you strike.',
          'A Copy Scroll stands in for the identical item. A Master always uses a Copy Scroll.',
        ],
      },
      prototip: {
        once: 'In-game items in this browser.',
        sonra: 'You pick the material before the strike: a Copy Scroll or one of your identical keyboards. A copy that carries an open position can’t be used. Items and scrolls come from your one inventory on the game server.',
      },
    },
  },

  'forge.chance': {
    kod: 'sk.config.ts DEMO.forge.chanceBps · transformChanceBps · dice.rules.ts rollBps (0–9.999) · refinement.service.ts BOOST_CHANCE_PER_SCROLL 5 · MAX_BOOST_SCROLLS 5 · CH motoru donuk (refinement.service.ts:47) · h.29 iki motor',
    alanlar: {
      nasil: {
        once: [
          'A Boost Scroll makes it 100%.',
          'Without one, the chance depends on the tier, and transformations have a chance of their own.',
          'The verifiable dice roll a number from 0 to 9,999: at 90%, any roll below 9,000 succeeds.',
          'On failure the item never burns. Only the materials and the costs are spent.',
        ],
        sonra: [
          'On a keyboard or its Master a Boost Scroll makes it 100%; on any other item each Boost Scroll adds 5 points, up to 5.',
          'Without one, the chance depends on the tier, and transformations have a chance of their own.',
          'On a keyboard or its Master the verifiable dice roll a number from 0 to 9,999: at 90%, any roll below 9,000 succeeds.',
          'On failure the item never burns. Only the materials are used up and the costs spent.',
        ],
      },
      prototip: {
        once: 'In-game odds without a Boost Scroll: Standard 90%, Paragon 75%, Ancient 60%, Legendary 50%, Ancient Legendary 40%, Primal 30%, transformations 50%.',
        sonra: 'Keyboard and Master odds without a Boost Scroll: Standard 90%, Paragon 75%, Ancient 60%, Legendary 50%, Ancient Legendary 40%, Primal 30%, transformations 50%. Other items keep their own Quantum Reforge odds, unchanged.',
      },
    },
  },

  'forge.keys': {
    kod: 'S2-k: KEYS gerçek (M3 S3-A SkWallet.keyUnits; sk-forge/forge.service.ts deltaKeyUnits, keysSpent) · forge.rules.ts stepCost (gold/usd = taban × growth^adım; KEYS = keysFirst × keysRatio^(adım−10)) · keyboard.rules.ts KEYS_STEPS 2.486 · sk.config.ts DEMO.forge goldBase 10 · usdBase 100 · growth 1.0025 · targetDaysToPal 317 · topTwoDailyKeys 90 · sk-kesim/kesim.rules.ts tip keys (KEYS yalnız kesim sıralama ödülü, h.42) · harcanan KEYS geçitten düşer, kimseye yatmaz (şirket stoku/zincir anlatımı urun\'da)',
    alanlar: {
      baslik: {
        once: 'KEYS in the forge',
        sonra: 'KEYS in the Reforge', // #332 · KARAR 121 (a)(c): Reforge mod adı
      },
      nasil: {
        once: [
          'There are 2,486 KEYS steps from the Paragon transformation to the Primal Ancient Legendary transformation; the ratio per step is very small.',
          'The same rule applies to the keyboard and the Master. A Primal Ancient Legendary keyboard needs a Primal Ancient Legendary Master, so the real cost is twice one curve.',
          'Target: a player always in the top two reaches Primal Ancient Legendary in about 317 days.',
          'Spent KEYS aren’t burned. They go to the company’s for-sale stock.',
          'KEYS spent on a keyboard’s forge become its governance weight.',
        ],
        sonra: [
          'Standard’s 10 levels cost only gold and virtual dollars: the first step costs 10 gold and $100, each step after it 0.25% more.',
          'There are 2,486 KEYS steps from the Paragon transformation to the Primal Ancient Legendary transformation; the ratio per step is very small.',
          'The same rule applies to the keyboard and the Master. A Primal Ancient Legendary keyboard needs a Primal Ancient Legendary Master, so the real cost is twice one curve.',
          'The cost is shown before every strike and is spent whether the strike succeeds or not, KEYS included.',
          'If gold, virtual dollars or KEYS are short, the strike is refused and nothing is taken.',
        ],
      },
      prototip: {
        once: 'In-game curve: calibrated to 317 days at 90 KEYS a day. KEYS here are in-game balances.',
        sonra: 'KEYS come only from ranking rewards at the cutoff; they can’t be bought. The curve is set so 90 KEYS a day reach Primal Ancient Legendary in about 317 days. Spent KEYS leave your balance for good.',
      },
    },
  },

  'forge.master': {
    kod: 'forge.rules.ts capProblem (seviye ve kademe tavanı) · M2 notu §3.2 (Master kuşanılmaz) · D8: NFT/KEYS eğrisi anlatımı çıktı',
    alanlar: {
      nasil: {
        once: [
          'No item can be forged above the Master’s level, so you alternate: a step on the Master, then a step on the item.',
          'A Primal Ancient Legendary keyboard needs a Primal Ancient Legendary Master first.',
          'The Master is forged with the same recipe and the same KEYS curve.',
        ],
        sonra: [
          'No item can be reforged above the Master’s level, so you alternate: a step on the Master, then a step on the item.',
          'A keyboard can’t transform into a tier its Master hasn’t reached.',
          'The Master is reforged with the same recipe and the same costs.',
        ],
      },
      prototip: {
        once: 'Your wallet comes with a Master at Standard +0 (in-game). Here every transformation needs a Master of the new tier first.',
        sonra: 'Every transformation needs a Master of the new tier first. The Master is never equipped; it only sets how far your keyboards can go.',
      },
    },
  },

  'forge.dice': {
    kod: 'dice.rules.ts commitSeed · rollBps (HMAC-SHA256) · verifyRoll · sk.config.ts DEMO.forge.seedRotateEvery 20 · M2 notu §3.3 SkSeed/SkRoll (clientSeed değişince tohum döner) · D5 Verify istemcide (SKZar.atisDogru) · CH motoru Math.random (refinement.service.ts zarTutar)',
    alanlar: {
      baslik: {
        once: 'Verifiable forge dice',
        sonra: 'Verifiable Reforge dice', // #332 · KARAR 121 (a)(c)
      },
      nasil: {
        once: [
          'Before any roll the company publishes the hash of its seed.',
          'Each roll mixes that seed with your seed and a nonce (HMAC-SHA256).',
          'The seed is revealed later, and anyone can recompute every roll made with it.',
          'Nothing is written on-chain, so it’s free. The seed record is published without gaps.',
        ],
        sonra: [
          'Before any roll the game server shows the hash of its seed.',
          'Each roll mixes that seed with your seed and a nonce (HMAC-SHA256).',
          'After 20 rolls the seed is revealed, and Verify recomputes every roll made with it on your phone.',
          'Rolls cost nothing extra. Changing your own seed reveals the current server seed and starts a new one.',
        ],
      },
      prototip: {
        once: 'The in-game server seed lives in this browser and is revealed every 20 rolls; the last 20 are kept. Recompute revealed rolls rechecks forge strikes and pack openings; LFA + and reforge use the same dice but aren’t listed. Presenter overrides are marked and skipped.',
        sonra: 'Your server seed is kept on the game server and revealed every 20 rolls. Keyboard and Master strikes and pack openings use these dice and are listed in your log; other items’ reforge doesn’t use them.',
      },
    },
  },

  'forge.transform': {
    kod: 'keyboard.rules.ts TIERS (dönüşüm kaldıraç eklemez) · D8: Paragon\'da NFT basımı anlatımı yok (urun alanı çizilmez)',
    alanlar: {
      prototip: {
        once: 'Cinematic title card; in-game costs.',
        sonra: 'The game server applies the new tier the moment the strike succeeds; a title card marks it.',
      },
    },
  },

  'forge.nft': {
    kod: 'D8 + token stratejisi (App Store oyununda kripto yok): NFT dönüşümü anlatımı çıktı → sayfa eşyanın oyunda kalışını anlatır · M2 notu §3.2 SkKeyboard (serial · season · UserItem 1:1) · wallet.connect (kimlik hesaba bağlanır)',
    alanlar: {
      baslik: {
        once: 'Core NFT at Paragon',
        sonra: 'Your items stay in the game',
      },
      nedir: {
        once: 'Keyboards and Masters become Metaplex Core NFTs at the Paragon transformation.',
        sonra: 'Keyboards and Masters live in your inventory on the game server.',
      },
      nasil: {
        once: [
          'The mint and rent (~0.003 SOL) are paid through Kora. You pay the same value in H2O, which goes to the company.',
          'Season and serial number are given when the item first drops and carry over to the NFT.',
          'Standard items stay in the game: they don’t show in your wallet and can’t be sold.',
          'From Paragon on, keyboards and Masters trade freely: on the game’s marketplace for KEYS, with a commission to the for-sale stock, and royalty-free on Magic Eden or Tensor for SOL.',
        ],
        sonra: [
          'They follow you to every device once your account is connected.',
          'Season and serial number are given when the item first drops and never change.',
          'They exist only in this game; none of them is money.',
          'A failed reforge never burns them.',
        ],
      },
      dengeler: {
        once: [
          'This H2O doesn’t return to the treasury.',
        ],
        sonra: [
          'A guest account can be lost with the phone: connect with Apple or Google to keep your items.',
        ],
      },
      prototip: {
        once: 'The mint address is generated locally. H2O cost: 0.003 SOL at the live SOL price, converted at an in-game H2O price of $0.10, plus 5%, rounded up to 0.1 H2O, charged only if the transformation succeeds.',
        sonra: 'Keyboards, Masters and their history are rows on the game server, tied to your account.',
      },
    },
  },

  'forge.hot': {
    kod: 'istemci efekti (görsel; ihtimali değiştirmez) · T18 ad: "forge" yerine örs',
    alanlar: {
      baslik: {
        once: 'Hot forge',
        sonra: 'Hot anvil',
      },
      nedir: {
        once: 'Successful strikes in a row heat the forge.',
        sonra: 'Successful strikes in a row heat the anvil.',
      },
    },
  },

  'packs.odds': {
    kod: 'packs.rules.ts PACKS (odds weightBps · chainFee gold 1 / h2o 0.2 / keys 0.01) · pickCosmetic ikinci atış · M2 notu §4.3 (oranlar yalnız GET /sk/packs) · S2-k KEYS sütunu (sk-paket/paket.rules.ts PAKET_PARALARI) · sunum modu yok',
    alanlar: {
      nasil: {
        once: [
          'Odds are shown before you buy and add up to 100%.',
          'Scroll packs and cosmetic packs open with verifiable randomness: nobody can pick the result.',
          'Every opening has a chain fee, taken in the pack’s currency.',
        ],
        sonra: [
          'Odds are shown before you buy and add up to 100%.',
          'Scroll packs and cosmetic packs open with verifiable randomness: nobody can pick the result.',
          'Every opening also has a small fee in the pack’s currency: 1 gold, 0.2 H2O or 0.0100 KEYS.',
        ],
      },
      prototip: {
        once: 'Commit-reveal dice in this browser, shared with the forge. A cosmetic pack takes a second roll to pick one of the five cosmetics in its rarity. A presenter override forces a result and marks it. Prices, odds and fees are in-game values.',
        sonra: 'The same verifiable dice as the keyboard reforge, on the game server. A cosmetic pack takes a second roll to pick one cosmetic within its rarity. The odds you see are the ones the game server rolls against.',
      },
    },
  },

  'packs.buyback': {
    kod: 'packs.rules.ts BUYBACK_RATE 0.85 · buybackAmount (iki haneye yuvarlar: 25,5 · 38,25 H2O · 1,27 · 2,13 KEYS) · PACKS fiyat · M2 notu §3.4 SkPackOpening (yalnız son açılış, buybackUntil) · D4 · S2-k paket.rules.ts hediyeBedeli (giftPackValueGold 200 × %85) · W5-ekonomi bulgusu (orkestra 2026-10-02): sunucunun "an"ı paket.rules.ts GERI_ALIM_PENCERESI_MS 60 sn + geriAlimSonu (daha yeni açılış pencereyi kapatır) + paket.service.ts odulGeriAl (ödül kullanıldıysa BUYBACK_CLOSED)',
    alanlar: {
      nasil: {
        once: [
          'Only at the moment of opening: once you keep the item, the offer is gone.',
          'Only for pack items. Drops can’t be cashed.',
          'So bad luck costs at most 15% of the pack price.',
        ],
        sonra: [
          'Only right after opening: for 60 seconds, and only for your latest pack. Opening another pack or using the item ends the offer.',
          'Only for pack items. Drops can’t be cashed.',
          'So bad luck costs at most 15% of the pack price.',
        ],
      },
      prototip: {
        once: 'In-game balances.',
        sonra: 'The refund is paid in the currency you opened with: 102 gold, 25.5 H2O or 1.2700 KEYS for a Scroll Pack, 170 gold, 38.25 H2O or 2.1300 KEYS for a Cosmetic Pack. The gift pack sells back for 170 gold.',
      },
    },
  },

  'packs.currency': {
    kod: 'packs.rules.ts PACKS (gold 120/200 · h2o 30/45 · keys 1,5/2,5) · M2 notu §2.2 (paket = oyun içi parayla açılan açık oranlı sandık; mağaza "Pack"leri ASC adı, sabit içerik) · D4 (yalnız oyun içi para; IAP gold\'u dahil; art arda açma/indirim yok) · S2-k KEYS sütunu (sk-paket/paket.service.ts deltaKeyUnits) · KARAR 55: katalog `keys`i yalnız sk-kesim/kesim.kaynak.ts keysKazanilir() doğruyken taşır (paket.rules.ts katalogParalari), kapalıyken POST 409 PACK_CURRENCY_CLOSED',
    alanlar: {
      nedir: {
        once: 'Packs are bought with gold, H2O or KEYS.',
        sonra: 'Packs here are opened with in-game currency: gold, H2O or KEYS.',
      },
      nasil: {
        once: [
          'Each currency has its own price, sell-back and chain fee.',
          'KEYS packs are priced in key; 1 KEYS is 100 million key.',
        ],
        sonra: [
          'Each currency has its own price and its own sell-back: a Scroll Pack is 120 gold, 30 H2O or 1.5000 KEYS, a Cosmetic Pack 200 gold, 45 H2O or 2.5000 KEYS. Packs show the KEYS column only while a ranking that pays KEYS is open.',
          'These aren’t the Store’s packs: Store bundles are bought with real money through the App Store and have fixed contents, with no odds.',
        ],
      },
      dengeler: {
        once: [
          'A KEYS pack’s dollar value moves with the KEYS price.',
          'A new player without KEYS can’t open KEYS packs.',
        ],
        sonra: [
          'gold is one balance, whether you earned it or bought it, so purchased gold can open packs too.',
          'There is no discount for a second pack and no shortcut to open again.',
        ],
      },
      prototip: {
        once: 'In-game prices.',
        sonra: 'Prices and odds come from the game server; if your balance is short, the opening is refused and nothing is taken.',
      },
    },
  },

  'packs.gift': {
    kod: 'S2-k: hediye paketi sunucuda (sk-paket/paket.service.ts gift · geçit sk-pack-gift:<uid> · SkWallet.giftPackOpenedAt · kısmi tekil SkPackOpening_one_gift_per_user) · paket.rules.ts hediyeBedeli (DEMO.packs.giftPackValueGold 200 × %85 = 170) · prototip nasil aynen doğru · "Your openings" anlatımı ek sayfa packs.openings',
    alanlar: {
      nedir: {
        once: 'One Cosmetic Pack is free, once.',
        sonra: 'One Cosmetic Pack is free, once per account.',
      },
      prototip: {
        once: 'A free gift pack, valued at an in-game 200 gold.',
        sonra: 'The game server opens it once for your connected account; the button goes away after that.',
      },
    },
  },

  'inventory.serial': {
    kod: 'M2 notu §3.2 SkKeyboard.serial (hesap başına artan SkWallet.serialCounter) · season · D8: NFT ve el değiştirme anlatımı çıktı',
    alanlar: {
      nedir: {
        once: '“Season 1, No. 7”: given when an item first drops, and carried into its NFT.',
        sonra: '“Season 1, No. 7”: given when a keyboard or Master first drops, and kept for good.',
      },
      nasil: {
        once: [
          'Early and low numbers carry a premium.',
          'The number never changes when the item changes hands.',
        ],
        sonra: [
          'Numbers count up in your account, one for each keyboard or Master it receives.',
          'The number never changes, whatever you reforge.',
        ],
      },
      prototip: {
        once: 'In-game numbering in this browser.',
        sonra: 'Numbered by the game server when the item is created.',
      },
    },
  },

  'inventory.history': {
    kod: 'M2 notu §3.2 SkKeyboard (ActiveMission.keyboardRef → SkKeyboard.id, G3) · §3.4 SkForgeLog.keyboardId · D8: satış/sezon anlatımı çıktı',
    alanlar: {
      nedir: {
        once: 'Seasons won, best rank and total positions pass to the new owner when the item is sold.',
        sonra: 'A keyboard keeps its own record: the positions opened with it and the reforges made on it.',
      },
      nasil: {
        once: [
          'The StatTrak lesson: the premium comes from the counter existing, not from a big number.',
          'Stats that can be pumped barely move the price; verifiable achievements that can’t be stacked, like “Won Season 3”, do.',
          'The record puts those achievements first.',
        ],
        sonra: [
          'The StatTrak lesson: the value comes from the counter existing, not from a big number.',
          'Stats that can be pumped say little; the record shows only what the game server counted.',
          'The record stays with the keyboard for good.',
        ],
      },
      prototip: {
        once: 'Positions count every position opened with this keyboard. Best rank and seasons won aren’t tracked yet.',
        sonra: 'Positions count every position opened with this keyboard; reforges count every strike on it. Best rank and seasons won aren’t tracked.',
      },
    },
  },

  'inventory.weight': {
    kod: 'D8 (KEYS/oy M3): yönetişim ağırlığı anlatımı çıktı → sayfa kaldıracı anlatır · keyboard.rules.ts leverageOf (Standard 1→2x, +0.1x) · M2 notu §3.2 equipped (kullanıcı başına tek) · Master kuşanılmaz · G3 terminal kuşanılmış klavyeyi okur',
    alanlar: {
      baslik: {
        once: 'Governance weight',
        sonra: 'Leverage',
      },
      nedir: {
        once: 'A keyboard’s voting weight equals the KEYS spent on its forge.',
        sonra: 'A keyboard’s tier and level set the leverage it brings: Standard +1 is 1.1x.',
      },
      nasil: {
        once: [
          'It grows exponentially with the tier, one more reason to forge.',
          'KEYS locked for a vote add one to one and come back when the vote ends.',
        ],
        sonra: [
          'Only one keyboard is equipped at a time; the terminal uses its leverage.',
          'Your Master is never equipped; it only sets how far your keyboards can go.',
        ],
      },
      prototip: {
        once: 'Counted from in-game forge spending, failed strikes included. The vote counts keyboards only; the Master’s KEYS don’t count (in-game assumption).',
        sonra: 'Leverage is computed on the game server from the keyboard’s tier and level; a first keyboard at Standard +0 is 1x.',
      },
    },
  },

  'inventory.nft': {
    kod: 'D8 + token stratejisi: NFT dönüşümü anlatımı çıktı → sayfa tek envanteri anlatır · D2 (tek ekran, tek veri kaynağı) · M2 notu §2.3 (kademe rafı yalnız eşya varsa) · KARAR 21 tek scroll kodu · S2-k sk-klavye/aktarim.rules.ts (klavye/Master hediye · takas · mağaza · exchange 409; prototip "Standard and unconverted items … can’t be sold")',
    alanlar: {
      baslik: {
        once: 'In-game item or Core NFT',
        sonra: 'One inventory',
      },
      nedir: {
        once: 'Items start in the game. Some become Metaplex Core NFTs.',
        sonra: 'Everything you own sits in one inventory: keyboards, the Master, scrolls, cosmetics and the rest.',
      },
      nasil: {
        once: [
          'Keyboards and Masters convert at their Paragon transformation.',
          'Cosmetics, badges, frames, profile pictures, scrolls, season NFTs and LFA items convert whenever you choose, paid in H2O.',
          'Standard and unconverted items don’t show in your wallet, can’t be sold on a market and can’t be collateral.',
        ],
        sonra: [
          'Keyboards and the Master sit beside your other items and stay in your account: they can’t be gifted, traded or sold.',
          'Scrolls are one stack each, used by every reforge.',
          'A shelf is drawn only for a tier you actually own.',
        ],
      },
      dengeler: {
        once: [
          'Converting a cheap badge can cost more than it seems worth.',
        ],
        sonra: [
          'One list means one place to look, so a long collection needs scrolling.',
        ],
      },
      prototip: {
        once: 'H2O cost: 0.003 SOL at the live SOL price, converted at an in-game H2O price of $0.10, plus 5%, rounded up to 0.1 H2O. The mint address is generated locally.',
        sonra: 'Read from your account on the game server: the same list in every mode and on every device.',
      },
    },
  },

  'inventory.slots': {
    kod: 'M2 notu §3.2 equipped (tek kuşanılmış klavye) · D8: "ilk içerik güncellemesiyle gelir" vaadi çıktı',
    alanlar: {
      nasil: {
        once: [
          'A locked, empty slot reads like something missing, so it isn’t drawn.',
          'The waterblock is the first piece of equipment and arrives with the first content update.',
        ],
        sonra: [
          'A locked, empty slot reads like something missing, so it isn’t drawn.',
          'Today one slot is filled: your equipped keyboard.',
        ],
      },
    },
  },

  'inventory.cosmetics': {
    kod: 'cosmetics.rules.ts (dört nadirlik) · growth.rules.ts STREAK_MILESTONES 7/30/100 · packs.rules.ts Cosmetic Pack · S2-k hediye paketi (paket.service.ts gift) · D8: KEYS, oy, şampiyon tasarımı, NFT anlatımı çıktı',
    alanlar: {
      nasil: {
        once: [
          'From Fun module leaderboards, packs, KEYS, the cosmetic vote and Daily Streak milestones.',
          'A season champion designs a cosmetic for the next season; it carries their name.',
          'Cosmetics give no competitive power.',
        ],
        sonra: [
          'From Cosmetic Packs, the one free gift pack and Daily Streak milestones at days 7, 30 and 100.',
          'Each one has a rarity: Common, Rare, Epic or Relic.',
          'Cosmetics give no competitive power.',
        ],
      },
      prototip: {
        once: '20 pack cosmetics in four rarities (Common, Rare, Epic, Relic) plus 6 Daily Streak cosmetics. Here they come from packs, the gift pack, Daily Streak milestones, Merge Fall and battle royale places; leaderboard cutoffs give none yet.',
        sonra: '20 pack cosmetics in four rarities, plus Daily Streak cosmetics and badges at days 7, 30 and 100, kept as items on the game server.',
      },
    },
  },

  'wallet.passkey': {
    kod: 'D8 + M1-C: passkey/sosyal cüzdan anlatımı çıktı → sayfa Apple/Google farkını anlatır · SKCuzdanBaglayici (Apple · Google, Firebase) · cuzdan.service.ts (tek kimlik tek hesap)',
    alanlar: {
      baslik: {
        once: 'Passkey or social login',
        sonra: 'Apple or Google',
      },
      nedir: {
        once: 'Two ways in for people without a crypto wallet, and how they differ.',
        sonra: 'Two ways to keep your account, and what each one means.',
      },
      nasil: {
        once: [
          'Passkey: the key lives only on your device. No one can reach it, the company included. You set up recovery in case the device is lost.',
          'Social login (Google, X or Apple): easier. The key is held by Reown’s infrastructure.',
          'The difference is explained at sign-up, followed by “Are you sure?”.',
        ],
        sonra: [
          'Sign in with Apple: Apple confirms who you are, and you can hide your email from the game.',
          'Continue with Google: Google confirms who you are with your Google account.',
          'Either one attaches to the same game account; the game never sees your password.',
        ],
      },
      dengeler: {
        once: [
          'Social login also makes opening many accounts easier.',
          'QR connection and social login depend on Reown’s WalletConnect infrastructure.',
        ],
        sonra: [
          'If you lose that Apple or Google account, you lose the way back into this one.',
          'One identity holds one game account.',
        ],
      },
      prototip: {
        once: 'No passkey is saved to your device and no account is created.',
        sonra: 'Sign-in runs through Firebase; no crypto wallet is created.',
      },
    },
  },

  'wallet.page': {
    kod: 'D8 + token stratejisi: zincir cüzdanı anlatımı çıktı → M2 notu §2.6 tek cüzdan (Gold · $ · H2O satırı · coin eşyaları · ACTIVITY) · D10 H2O 2 hane · §4.5 /sk/wallet balances',
    alanlar: {
      nedir: {
        once: 'What your address holds on chain, and every transaction that touched it.',
        sonra: 'Everything you hold in the game, in one place.',
      },
      nasil: {
        once: [
          'On chain: KEYS, H2O and NFTs: keyboards, Masters and waterblocks from the Paragon transformation on, and any item you convert (cosmetics, badges, frames, profile pictures, scrolls, season NFTs, LFA items).',
          'gold and virtual dollars are game balances on the game server, not in the wallet.',
          'Rewards from the daily cutoff land here within seconds.',
        ],
        sonra: [
          'Virtual dollars and gold: the two balances every mode shares.',
          'H2O, shown with two decimals.',
          'Your coin items and the latest activity on your account.',
        ],
      },
      prototip: {
        once: 'An in-game wallet kept in this browser. Addresses, signatures and confirm times are generated; nothing is on chain.',
        sonra: 'Balances come from the game server; nothing here is on a blockchain and nothing here is a token.',
      },
    },
  },

  'wallet.value': {
    kod: 'D8 + token stratejisi: KEYS/H2O piyasa değeri anlatımı çıktı · M2 notu §2.6 (cüzdan toplam değer çizmez) · §4.5 balances {usdCents, gold, h2oCenti}',
    alanlar: {
      baslik: {
        once: 'Wallet value',
        sonra: 'Balances, not prices',
      },
      nedir: {
        once: 'What your KEYS and H2O are worth at current prices.',
        sonra: 'Your wallet lists amounts; it doesn’t add them up into one price.',
      },
      nasil: {
        once: [
          'KEYS × the KEYS price + H2O × the H2O price.',
          'NFTs, gold and virtual dollars are not counted.',
        ],
        sonra: [
          'Virtual dollars, gold and H2O each show their own amount.',
          'None of them turns back into real money, so no total is drawn.',
        ],
      },
      prototip: {
        once: 'In-game prices: KEYS at $1 and H2O at $0.10.',
        sonra: 'Amounts come straight from the game server.',
      },
    },
  },

  'wallet.keys': {
    kod: 'D8 (KEYS M3) + D10 → S5-ⓘ (orkestra 2026-10-02, W5-ekonomi): kimlik/başlık KEYS, kaynak izi BKCPQPM9 · BKYD6KY9 · EO3FX7NX KEYS olgularıdır → sayfa KEYS’e döner; H2O cümleleri bar.h2o’ya taşındı · sk.config.ts KEY_PER_KEYS 1e8 · SkWallet.keyUnits (oyun içi defter) · economy.service.ts KEYS_FORBIDDEN_SOURCES (IAP · TOPUP · CARAVAN · AD_SSV) · kesim.kaynak.ts KEYS kulvarı bağlı değil · KARAR 55: paket KEYS sütunu yalnız keysKazanilir() doğruyken (kesim.kaynak.ts) · D8: kurulmamış zincir/pazar yeri/oy anlatılmaz',
    alanlar: {
      baslik: {
        once: 'KEYS · Satoshi’s Keys',
        sonra: 'KEYS · Satoshi’s Keys',
      },
      nedir: {
        once: 'The scarcest currency: the keys of Satoshi’s Keyboard. An SPL token on Solana.',
        sonra: 'The scarcest currency: the keys of Satoshi’s Keyboard, earned only from leaderboard rewards.',
      },
      nasil: {
        once: [
          'Exactly 21,000,000 KEYS with 8 decimals. The smallest unit is the key: 1 KEYS = 100,000,000 key.',
          'KEYS leave the treasury only as rewards: Ranked’s three cryptomarket lanes pay 625 KEYS each a day, plus weekly, monthly and season rewards. No presale, team share or airdrop.',
          'Used to forge from the Paragon transformation on, buy packs, trade keyboards and Masters on the marketplace, and lock for votes. KEYS spent in the game never burn; they join the company’s stock for sale.',
          'Every day the company bids 1 USDC for as many KEYS as were distributed, up to that day’s announced budget.',
        ],
        sonra: [
          'Counted in key: 1 KEYS = 100,000,000 key (8 decimals). Design, not in the game yet: a fixed supply of exactly 21,000,000 KEYS.',
          'No purchase, ad or shop can add KEYS, and no lane pays KEYS today. Design, not in the game yet: Ranked’s three cryptomarket lanes paying 625 KEYS each a day, plus weekly, monthly and season rewards.',
          'Spent today on Quantum Reforge steps from the Paragon transformation on (Standard’s 10 levels cost none) and on packs: 1.5000 KEYS for a Scroll Pack, 2.5000 for a Cosmetic Pack, plus a 0.0100 KEYS fee; spent KEYS leave your balance for good. Packs show the KEYS column only while a ranking that pays KEYS is open. Design, not in the game yet: spent KEYS joining the company’s stock for sale.',
          'Design, not in the game yet: every day the company bidding 1 USDC for as many KEYS as were distributed, up to that day’s announced budget.',
        ],
      },
      dengeler: {
        once: [
          'Until the lock, the treasury rules rest on the company’s word.',
        ],
        sonra: [
          'Until the rules are locked, they rest on the company’s word.',
        ],
      },
      prototip: {
        once: 'In-game balance at an in-game price of $1. No token exists here.',
        sonra: 'Your KEYS are a balance on the game server, counted in key. Only the daily cutoff creates them, and no KEYS lane is connected yet, so no one has earned KEYS so far. Selling back a pack opened with KEYS returns 85% in KEYS.',
      },
    },
  },

  'wallet.sol': {
    kod: 'D8 + token stratejisi (App Store oyununda kripto yok): SOL/ağ ücreti anlatımı çıktı · fiyatlar gold / sanal $ / H2O (packs.rules · forge.rules) · M1-C hesap = Firebase',
    alanlar: {
      baslik: {
        once: 'SOL: none needed',
        sonra: 'No crypto needed',
      },
      nedir: {
        once: 'Your SOL balance stays at 0 and you can still do everything.',
        sonra: 'Everything in this game works without a crypto wallet.',
      },
      nasil: {
        once: [
          'Kora pays each network fee in SOL and takes the same value plus a small margin from the transaction’s own currency: H2O for batteries and gift H2O; key for KEYS listings, the marketplace, vote locks and forging from Paragon on; gold for gold-only forges; USDC for USDC batteries.',
          'The KEYS token account rent of 0.00203928 SOL comes out of your first KEYS reward, once.',
        ],
        sonra: [
          'There are no network fees: prices in the game are paid in gold, virtual $ or H2O.',
          'Nothing in your wallet here lives on a blockchain.',
        ],
      },
      prototip: {
        once: 'Ranked batteries and gift H2O charge an in-game 0.000015 SOL fee at the live SOL price, an in-game H2O price of $0.10 and an in-game 5% margin.',
        sonra: 'Your account is a game account on the game server, signed in through Apple or Google.',
      },
    },
  },

  'wallet.rent': {
    kod: 'D8: kira/ilk ödül anlatımı çıktı → sayfa canlı dil kararını anlatır (plan §0.3 "Live Data · Virtual $") · terminal.fiyat OFFLINE (M1-D) · "$ NEVER SOLD" (Wallet.swift doktrini)',
    alanlar: {
      baslik: {
        once: 'Token account rent',
        sonra: 'Live data, virtual $',
      },
      nedir: {
        once: 'Solana needs a token account before an address can hold KEYS.',
        sonra: 'Prices are live; the money is virtual.',
      },
      nasil: {
        once: [
          'Opening it costs 0.00203928 SOL of rent.',
          'It comes out of your first KEYS reward at the KEYS price, once; a smaller first reward is taken whole.',
          'Later rewards arrive in full, apart from the 1 KEYS shield if you hold Satoshi’s Keyboard.',
        ],
        sonra: [
          'Market prices come live from the exchange; when a price can’t be read, the game shows OFFLINE and invents nothing.',
          'Every position and every balance in the game is virtual.',
          'Virtual dollars are never sold, not even in the Store.',
        ],
      },
      dengeler: {
        once: [
          'Near rank 100 the rent eats a large part of the first reward.',
        ],
        sonra: [
          'Virtual dollars can’t be bought, so a lost balance is rebuilt only through free rewards: playing, and rewarded ads where offered.',
        ],
      },
      prototip: {
        once: 'Converted at an in-game KEYS price of $1 and the SOL price last seen ($150 if none).',
        sonra: 'Live prices are read on the game server; balances are kept there too.',
      },
    },
  },

  'wallet.nfts': {
    kod: 'D8 + token stratejisi: NFT anlatımı çıktı → sayfa GET H2O bölümünü anlatır · D9 (Gold sekmesinde "GET H2O", 3 kademe, biri önerilen, sahte indirim yok) · M2 notu §3.5 TOPUP H2O (addUserItemByCode, centi)',
    alanlar: {
      baslik: {
        once: 'NFTs',
        sonra: 'Get H2O',
      },
      nedir: {
        once: 'Items that became NFTs and now sit in your wallet.',
        sonra: 'Three H2O bundles in the Store, next to GET GOLD.',
      },
      nasil: {
        once: [
          'Keyboards and Masters become NFTs when they transform into Paragon; the mint is paid in H2O.',
          'Items without tiers, such as cosmetics, become NFTs only when you convert them, also for H2O.',
          'Everything below Paragon stays in the game. A failed forge never burns the item; a Primal Ancient Legendary keyboard is used up when it becomes Satoshi’s Keyboard.',
        ],
        sonra: [
          'Each bundle shows how much H2O it holds and its price before you buy.',
          'One is marked as the suggested choice; there are no fake discounts or bonus labels.',
          'The purchase goes through the App Store; the H2O lands in your account once the game server confirms it.',
        ],
      },
      prototip: {
        once: 'In-game mint addresses; the cost uses the live SOL price, a 0.003 SOL mint and an in-game 5% margin.',
        sonra: 'Amounts and prices are the ones in the App Store listing; the game server credits them in hundredths of H2O.',
      },
    },
  },

  'wallet.activity': {
    kod: 'D8: zincir işlem imzası anlatımı çıktı → M2 notu §4.5 activity · §3.4 EconomyMutation türleri · economy.service.ts idempotencyKey @unique · DERSLER KARAR 115 (Blok 361): cuzdan.service.ts etkinlikKosulu = defterin para taşıyan her satırı (iz türleri ETKINLIK_DISI_TURLERI hariç) — örnekler: SK_STARTER_PACK · SK_FORGE_COST · SK_PACK_OPEN/BUYBACK · SK_H2O_TOPUP · SK_CUTOFF_REWARD · SK_STREAK_REWARD + STREAK_DAILY_REWARD · DAILY_CHALLENGE_REWARD (ad Daily Op, KARAR 65) · SEASON_REWARD · EVENT_REWARD · VIP_STIPEND · ORDER_REWARD · LFA_HARVEST (MARKET_FILL örneklerden çıktı, onay 61 §B-2 iii: tek yazanı /v3/exchange, app.ts:427 LFA_ONLY_LAUNCH ile mount, prod\'da 404; uç açılırsa para yüklemiyle kendiliğinden görünür)',
    // KARAR 115 §4.2: kapsam adıyla — ara dönemde "the game ledger records" (CH 1.3'ün deftere yazmayan yolları
    // S5–S9 ile fasada girince "Every change to your game balances" geri gelir). Örnek listesi gerçek kaynaklarla.
    // Görev ödülü (QUEST_REWARD · SK_QUEST_REWARD) da satır alır ama aynı cümlede anılmaz: canli-dil KARAR 65 nöbeti
    // "Daily Op" diyen TR eşte «görev» sözünü yasaklar (TR «Görevler» ↔ «Günlük Operasyon» çakışması).
    alanlar: {
      nedir: {
        once: 'Every transaction for this address, newest first, with its signature.',
        sonra: 'Every change the game ledger records to your balances, newest first.',
      },
      nasil: {
        once: [
          'Cutoff rewards: the server signs the winner list, then the treasury program sends the transfers.',
          'NFT mints and conversions show the H2O they cost.',
          'Confirm time is how long the transaction took to land.',
        ],
        sonra: [
          'The starter pack, Quantum Reforge strikes, pack openings and sell-backs, H2O purchases, cutoff rewards, Daily Streak, Daily Op, Highway Pass, Live Events, VIP, Convergence wins and Laser Yield each get a line.',
          'Each line shows what changed and when.',
          'Lines come from the game’s single ledger, so the same change is never counted twice.',
        ],
      },
      prototip: {
        once: 'In-game signatures and confirm times between 0.4 and 2 s. Only cutoff rewards and item mints are listed; scroll conversions, Ranked batteries and gift H2O are not.',
        sonra: 'The last 30 changes, read from the game server.',
      },
    },
  },

  'profile.page': {
    kod: 'M2 notu §2.7 (EQUITY CURVE · SIGNED TRADES, GET /sk/terminal/trades, M1-D ClosedTradeDTO) · D11 dürüst boş · terminal.imza.ts Ed25519',
    alanlar: {
      nasil: {
        once: [
          'Open positions never appear, so nobody can copy a trade that is still running.',
          'Every number comes from signed trade records.',
          'Fun and Ranked can be viewed together or apart.',
        ],
        sonra: [
          'Open positions never appear, so nobody can copy a trade that is still running.',
          'Every number comes from signed trade records.',
          'With no closed trade yet, the page says so and draws nothing.',
        ],
      },
      prototip: {
        once: 'Your last 100 closed trades in this browser.',
        sonra: 'Your closed trades, read from the game server.',
      },
    },
  },

  'profile.stats': {
    kod: 'M2 notu §2.7: profil M2\'de klavye kartı + özkaynak eğrisi çizer; altı istatistik kurulmadı → M1 kalıbı "Design, not in the game yet" (AI Automation S9 L084 · L244)',
    alanlar: {
      nedir: {
        once: 'Six numbers from your closed trades.',
        sonra: 'Design, not in the game yet: six numbers from your closed trades.',
      },
      prototip: {
        once: 'Your last 100 closed trades in this browser, filtered by ALL, FUN or RANKED.',
        sonra: 'Trading stats aren’t in the game yet; this page describes the design.',
      },
    },
  },

  'profile.chart': {
    kod: 'M2 notu §2.7 SKOzkaynakEgrisi (imzalı kapanmış işlemler) · D11 (örnek eğri yok, dürüst boş)',
    alanlar: {
      prototip: {
        once: 'Your last 100 closed trades in this browser.',
        sonra: 'Drawn from your signed closed trades on the game server; with none yet, the curve stays empty and says what draws it.',
      },
    },
  },

  'profile.card': {
    kod: 'terminal.imza.ts (Ed25519 v2, sunucu imzalar, istemci açık anahtarla yerelde doğrular) · trade-log.rules.ts SIGNED_FIELDS (+mode · waived · pnlPct) + costs.total · oturum anahtarı YOK (wallet.session tasarım)',
    alanlar: {
      baslik: {
        once: 'Verifiable PnL card',
        sonra: 'Signed trades',
      },
      nedir: {
        once: 'A card you can share where every number can be checked.',
        sonra: 'Your closed trades, where every number on a signed record can be checked.', // Onay 266 (X110): K4 imzasız kayıt
      },
      nasil: {
        once: [
          'Each trade is signed with your session key the moment it closes.',
          'Signed: market, side, leverage, margin, size, entry and exit price, open and close time, close reason, payout and net PnL.',
          'Verify recomputes every signature right here. Change a signed number and its signature fails. Try it.',
          'Percent PnL, the Fun or Ranked label, the gifted-costs flag and the cost total are signed as well; records signed before those fields were added still verify against the earlier list.',
          'Only closed trades are on the card.',
        ],
        sonra: [
          'The game server signs a trade the moment it closes; a trade that closes while the server has no signing key stays unsigned and is never signed later.', // Onay 266: terminal.imza.ts K4
          'A signature covers: market, side, leverage, margin, size, entry and exit price, open and close time, close reason, payout and net PnL.', // Onay 266
          'Verify recomputes every signature on your phone. Change a signed number and its signature fails.',
          'Percent PnL, the Fun or Ranked label, the gifted-costs flag and the cost total are covered by the signature too.', // Onay 266
          'Only closed trades are listed.',
        ],
      },
      prototip: {
        once: 'Signed with an in-game session secret in this browser.',
        sonra: 'Signed on the game server with Ed25519; your phone checks each signature itself with the server’s public key.',
      },
    },
  },

  'streak.page': {
    kod: 'Streak KARAR (arşiv :176 :319 :376: tek Daily Streak, herhangi tetikleyici, tek merdiven) · D3 · mission.progress.service.ts recordActivity (UTC gün) · streak-milestones.seed.ts THE ROAD 7/30/90/365/730/1280 · growth.rules.ts STREAK_MILESTONES 7/30/100 · D8: konsey (oy) anlatımı çıktı',
    alanlar: {
      nasil: {
        once: [
          'Opening one position a day keeps it. Winning isn’t required.',
          'The daily gold grows with the streak.',
          'Milestones such as day 7, 30 and 100 add a streak cosmetic and a badge.',
          'The same streak decides the council seats.',
          'Days roll over at 00:00 UTC.',
        ],
        sonra: [
          'Any real play keeps it: a position, an Arcade entry, an LFA chain, a reforge strike or a pack opening. Winning isn’t required; opening the app doesn’t count.',
          'The daily gold grows with the streak.',
          'Days 7, 30 and 100 add a streak cosmetic and a badge; days 7 and 30 are also the road’s first marks, the week and the month.',
          'The same ladder goes on: the quarter at 90 days, the year, the second year and Rank One at 1,280 days.',
          'Days roll over at 00:00 UTC.',
        ],
      },
      prototip: {
        once: 'Stored in this browser. A terminal position, an Arcade entry, a manipulation position, an LFA focus session, a duel or a royale seat all keep it.',
        sonra: 'Counted on the game server once a day, whatever you played. The existing daily streak reward stays, and the daily gold is added on top.',
      },
    },
  },

  'streak.gold': {
    kod: 'growth.rules.ts streakGold (sk.config.ts DEMO.streak baseGold 10 · stepGold 2 · capGold 60) · D3 claim (otomatik değil, günde bir) · M2 notu §4.4 POST /sk/streak/claim',
    alanlar: {
      baslik: { once: 'Daily streak gold', sonra: 'Daily Streak gold' }, // #332 · KARAR 60: Daily Streak tam özel ad
      nedir: {
        once: 'gold paid the first time you open a position each day.',
        sonra: 'gold you claim once a day while your streak runs.',
      },
      nasil: {
        once: [
          'Day 1: 10 gold, then 2 more each day, up to 60 gold a day (in-game amounts).',
          'Breaking the streak starts again at day 1.',
        ],
        sonra: [
          'Day 1: 10 gold, then 2 more each day, up to 60 gold a day.',
          'Breaking the streak starts again at day 1.',
        ],
      },
      prototip: {
        once: 'In-game amounts; the design leaves them open.',
        sonra: 'You claim it yourself with an account connected with Apple or Google; it isn’t paid automatically, and there is one claim per UTC day.',
      },
    },
  },

  'streak.milestones': {
    kod: 'growth.rules.ts STREAK_MILESTONES (7/30/100, cosmeticId + badgeId) · M2 notu §3.4 skMilestone7At/30At/100At (bir kez) · D3 kutlama yalnız 7/30/100 · D8: NFT anlatımı çıktı',
    alanlar: {
      nasil: {
        once: [
          'Milestones such as day 7, 30 and 100 each give a streak cosmetic and a badge.',
          'They start as in-game items; you can turn them into NFTs for H2O.',
        ],
        sonra: [
          'Days 7, 30 and 100 each give a streak cosmetic and a badge.',
          'They land in your inventory as items; the celebration comes only on these days.',
        ],
      },
      prototip: {
        once: 'Days 7, 30 and 100 and the item names are in-game values.',
        sonra: 'Given by the game server when your streak reaches the day, once per account.',
      },
    },
  },

  'trial.path': {
    kod: 'D7 (tek rehber sheet, en çok 3 adım, tek "sıradaki") · trial.rules.ts visiblePath · TRIAL_PATH × MODULE_BUILT × bayrak (M2 notu §4.4 GET /sk/path) · sk.config.ts DEMO.trial (30 dk · açılımlar 0/10/20 · replay 5 dk) · §2.9 EMBER (satır kalır) · §4.4 replay günde bir · D6 gerçek sunucu saati · AI rehberi YOK',
    alanlar: {
      nedir: {
        once: 'Every minute of the trial has a hook, one system at a time, and the list stays afterwards as your guide.',
        sonra: 'Your first steps, three at a time with one marked next, and the list stays afterwards as your guide.',
      },
      nasil: {
        once: [
          'Trial Paragon at minute 0, Ancient at 10, Legendary at 20.',
          'In between: the Arcade result, the first forge, a starter pack, the terminal, a quick Merge Fall, a PvP duel, Laser Focus Again, a taste of Ranked, manipulation mode, the battle royale lobby, the countdown to the cutoff and Satoshi’s Keyboard.',
          'At minute 30 the trial keyboards turn to embers and flow back to the forge.',
          'The list doesn’t go with them: it stays on the streak and quests page as your first steps, ticked as you go, whether you come back in an hour or in a month.',
          'Ask the AI "guide" or "what next" and it names the next step and opens that screen.',
          'The three trial keyboard rows keep a TRY 5 MIN button: each one comes back for five minutes, once a day. What it earns is yours for real; batteries still cost gold and Ranked stays closed to it.',
        ],
        sonra: [
          'Trial Paragon at minute 0, Ancient at 10, Legendary at 20.',
          'The steps come from the modules that are open to you; a step for something not in the game is never listed.',
          'At minute 30 the trial keyboards turn to embers; their rows stay in your inventory, marked as ended.',
          'The list doesn’t go with them: it stays in the GUIDE sheet at the top of the screen, ticked as you go, whether you come back in an hour or in a month.',
          'The GUIDE sheet also lists the tutorials, one tap each.',
          'Once a day, one trial keyboard can come back for five minutes, from the guide. What it earns is yours; Ranked stays closed to it.',
        ],
      },
      prototip: {
        once: 'Runs on the game clock; the presenter panel jumps to 15 set moments from 0:00 to 29:30 and skips ahead 1 minute, 10 minutes or an hour.',
        sonra: 'Runs on the game server’s clock from the moment your account is connected; the chip at the top shows the real time left.',
      },
    },
  },

  'trial.unlock': {
    kod: 'sk.config.ts DEMO.trial.unlocks · G7/D6 (TRIAL KEYBOARD ↔ CH ReforgeTrial: trial.service.ts, kendi eşyana üst seviye, kullanım sayısıyla) · §4.4 replay günde bir · D8: NFT/kulvar anlatımı çıktı',
    alanlar: {
      nasil: {
        once: [
          'Valid only in Fun modules.',
          'Not an NFT: it can’t be traded or forged.',
          'It doesn’t count in Ranked’s KEYS lanes, because the forge cost is the defense against fake accounts.',
          'Long after the trial, the guide lends each one back for five minutes, once a day.',
        ],
        sonra: [
          'Valid only in Fun modules.',
          'It can’t be traded or reforged. It isn’t the Quantum Reforge trial, which lends a higher level to an item you own for a few positions.',
          'It doesn’t count in Ranked, because what you reforge yourself is the defense against fake accounts.',
          'Long after the trial, the guide lends one back for five minutes, once a day.',
        ],
      },
    },
  },

  'trial.end': {
    kod: 'M2 notu §2.9 (30 dk → status EMBER, satır silinmez; sunucu saati) · T18 ad',
    alanlar: {
      nedir: {
        once: 'At minute 30 every trial keyboard goes back to the forge.',
        sonra: 'At minute 30 every trial keyboard turns to embers.',
      },
      nasil: {
        once: [
          'Open positions on them close at the market price.',
          'Your own keyboards stay exactly as they are.',
          '“Want them back? Forge them.”',
        ],
        sonra: [
          'Open positions on them close at the market price.',
          'Your own keyboards stay exactly as they are.',
          '“Want them back? Reforge your own.”',
        ],
      },
      prototip: {
        once: 'Game clock in this browser.',
        sonra: 'The game server’s clock; the rows stay in your inventory as embers, nothing is deleted.',
      },
    },
  },

  'quests.page': {
    kod: 'growth.rules.ts QUESTS (6 görev, gold 30–120) · M2 notu §2.4 (SK görevleri + CH /quests/home tek liste) · §3.4 (QuestDefinition seed\'i) · T18 ad',
    alanlar: {
      nasil: {
        once: [
          'Examples from the design: close your first 10 positions, three profitable days in a row, do your first forge.',
          'Claim the gold when the bar fills.',
        ],
        sonra: [
          'Six quests: close your first 10 positions, three profitable days in a row, your first reforge, open a pack, close a Ranked trade and keep a 3-day streak.',
          'Claim the gold when the bar fills; collecting needs an account connected with Apple or Google.',
        ],
      },
      prototip: {
        once: 'In-game gold amounts, 30 to 120 gold; three in-game quests join the design’s three: open a pack, close a Ranked trade, keep a 3-day streak.',
        sonra: 'Rewards run from 30 to 120 gold, paid when you claim. They sit in one list with the game’s other quests.',
      },
    },
  },

  // ── ULAŞILAN SAYFALAR (plan §0.6 ⏸ M1-B4 · 1, 2026-09-28) ───────────────────────
  // sk-arcade birleşince (arcade uçları + h.34 paketi) bazı 09-26 cümleleri bayatladı —
  // o girdiler aşağıda yerinde güncellendi. Burada: bugün kurulu olan başlangıç paketi
  // ve KAYNAK İZİ balonuyla açılan, modülü kurulmamış sayfalar (AI Automation S9 L084 ·
  // L244: kurulmamış şey kurulmuş gibi gösterilmez, "henüz oyunda değil" diye yazılır).
  // Test: tests/sk/erisilen-bilgi-dogrulugu.test.ts.

  'wallet.starter': {
    kod: 'cuzdan.service.ts paketVer (h.34: BASLANGIC_PAKETI_DOLAR 10.000 $ = 1.000.000 P1X, sk-starter-pack:<uid> bir kez) + kitVer (M2 G4: SK_STARTER_KIT sk-starter-kit:<uid> bir kez — sk.config starterPack gold 300 · h2o 40, forge.kit copy 3 · boost 1, klavyeYarat Standard +0 kuşanılı + Master Standard +0; M2 öncesi bağlıya ilk okumada geriye dönük)',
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
          'Gold for batteries and some H2O come with it: 300 gold and 40 H2O, so a new player can try a few positions on the first day.',
          'Once per account; Not now and guest play get none. Design, not in the game yet: generous early on, shrinking gradually over time.',
        ],
      },
      prototip: {
        once: '$10,000, 300 gold and 40 H2O (in-game values; the design leaves the amounts open). Connecting sets your virtual dollars to $10,000 and adds your own Satoshi’s Keyboard Standard +0 and a Quantum Reforge Master Standard +0.',
        sonra: '$10,000 in virtual dollars on the game server, added to your balance, not replacing it, plus 300 gold, 40 H2O, 3 Copy Scrolls and 1 Boost Scroll, your own Satoshi’s Keyboard Standard +0 (equipped) and a Quantum Reforge Master Standard +0. Once per account; an account connected before the kit existed gets it once on its next wallet visit.',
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
          'Narrow scope and a time limit: trading only, 24 hours.',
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

  // ── UYANIŞA BAĞLI SAYFALAR (orkestra denetimi 2 · 4, 2026-09-26) ─────────────
  // Kural (AI Automation S9 L238 · L244): oyuncuya yalnız BUGÜN gerçek olan yazılır;
  // kurulmamış tasarım cümlesi 'Design, not in the game yet:' ile işaretlenir, silinmez
  // (dizi boyu korunur). Verilmeyen başlangıç paketi, tarayıcı, kripto cüzdan markası,
  // passkey ve 30 dk deneme iddiaları düştü.

  'landing.keyboard': {
    kod: 'strike.rules.ts (STRIKE_KALDIRAC = leverageOf(paragon, 30)); M2: kit Standard +0 klavyesi gerçek eşya (klavye.service klavyeYarat, SK_KEYBOARD + SkKeyboard); seviye/kademe/forge ucu YOK (S2-b)',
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
          'Design, not in the game yet: Quantum Reforge restores that power across 7 tiers: Standard, Paragon, Ancient, Legendary, Ancient Legendary, Primal, Primal Ancient Legendary.',
          'Leverage is equipment, not a slider. Today: Standard 1x, and the trial Paragon +30 at 5.0x for your First Strike.',
          'Design, not in the game yet: every + level adds 0.1x, 2,490 levels from 1x to 250x.',
        ],
      },
      prototip: {
        once: 'Keyboards are in-game items stored in your browser.',
        sonra: 'Your Satoshi’s Keyboard Standard +0 is a real item on the game server, from the starter pack; levels, tiers and the keyboard reforge aren’t on the game server yet.',
      },
    },
  },

  'bar.gold': {
    kod: 'strike.rules.ts (STRIKE_GOLD win 50 / loss 25) · arcade-tur.rules.ts ARCADE_GIRIS_GOLD · UserRepository.fetchUserItemByCode(GOLD); M2 kiti 300 gold verir (cuzdan.service.ts kitVer, sk.config starterPack.gold); pil/kaldıraç gold ücreti YOK (activeMission fee GOLD: 0)',
    alanlar: {
      nasil: {
        once: [
          'Fun battery: 1 gold per 1x of leverage. Ranked battery: 1 gold + 1 H2O per 1x.',
          'Sources: the one-time starter pack, leaderboard rewards, quests, the Daily Streak, invites once the friend plays, forge milestones, LFA combo quality, session time (daily cap per account), events and purchases.',
          'No daily login gold, because that is what feeds bot farms.',
        ],
        sonra: [
          'Design, not in the game yet: Fun battery 1 gold per 1x of leverage; Ranked battery 1 gold + 1 H2O per 1x.',
          'Sources today: the one-time starter pack (300 gold), your First Strike, invites once the friend connects with Apple or Google and plays, the Daily Streak’s daily claim, leaderboard rewards and purchases. Design, not in the game yet: quests, Quantum Reforge milestones, LFA combo quality, session time and events.',
          'No daily login gold, because that is what feeds bot farms.',
        ],
      },
      prototip: {
        once: 'In-game balance. Starter pack 300 gold; +50 or +25 for your first strike (in-game values).',
        sonra: 'Balance on the game server. Your First Strike pays +50 gold for a win and +25 gold otherwise (in-game values); an Arcade entry costs 1 gold. The starter pack adds 300 gold, once.',
      },
    },
  },

  'bar.h2o': {
    kod: 'M2: H2O = Item yığını, centi (para.rules H2O_UNIT_SCALE) · kit 40 H2O (cuzdan.service.ts kitVer) · S5-ⓘ: harcama paket.service.ts ucretAl (Scroll/Cosmetic Pack) · kazanım kesim (play + arcade) · reklam sk_h2o_daily 2 H2O × 3 (caravan.ad-reward) · IAP h2o_tier_1..3 TOPUP (purchase.service.ts SK_H2O_TOPUP, SK_IAP_H2O_ENABLED) · Ranked batarya/NFT/hazine ucu YOK · SPL token YOK',
    alanlar: {
      nedir: {
        once: 'The water that cools the AI inside your keyboard. An SPL token on Solana with a fixed supply.',
        sonra: 'Design, not in the game yet: the water that cools the AI inside your keyboard, an SPL token on Solana with a fixed supply.',
      },
      nasil: {
        once: [
          'Spent on Ranked batteries, scroll and cosmetic packs, and minting items as NFTs.',
          'Spent H2O isn’t burned: it returns to the treasury and is sold again or paid out as Fun rewards. Network fees and NFT mint costs go to the company.',
          'Earned from Fun module leaderboards, purchases, the starter pack and the launch rewards in the Rewards Hub.',
        ],
        sonra: [
          'Spent today on scroll and cosmetic packs. Design, not in the game yet: Ranked batteries and minting items as NFTs.',
          'Design, not in the game yet: spent H2O returning to the treasury to be sold again or paid out as Fun rewards, with network fees and NFT mint costs going to the company.',
          'Earned today from the starter pack (40 H2O), the daily cutoff’s Fun and Arcade boards, rewarded ads (2 H2O, up to 3 a day) and App Store purchases of three bundles. Design, not in the game yet: the other Fun module boards and the launch rewards in the Rewards Hub.',
        ],
      },
      prototip: {
        once: 'In-game balance. Starter pack 40 H2O (in-game value). No token exists here.',
        sonra: 'An in-game balance on the game server, kept in hundredths and shown with two decimals, like 1.25 H2O: the starter pack adds 40 H2O; the daily cutoff, rewarded ads and App Store purchases add more; scroll and cosmetic packs spend it, and a pack opened with H2O sells back in H2O. It stays in your account: it can’t be sold to other players or on the Item Terminal. The Solana token isn’t in the game yet.',
      },
      dengeler: {
        once: [
          'Until the lock, the treasury rules rest on the company’s word.',
        ],
        sonra: [
          'H2O costs real money, and the game never offers a discount to buy more. Design, not in the game yet: the treasury’s rules, which rest on the company’s word until they are locked.',
        ],
      },
    },
  },

  'bar.standard': {
    kod: 'M2: kit Standard +0 klavyesi gerçek eşya, kuşanılı (klavye.service klavyeYarat); seviye/forge ucu YOK (S2-b)',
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
          'Design, not in the game yet: reforge = gold + virtual dollars + the same item (or a Copy Scroll) + a Boost Scroll = 100% success; without a Boost Scroll the chance drops (90% for a Standard level, 50% for a transformation, in-game values); on failure the item never burns.',
          'Design, not in the game yet: reforge your Quantum Reforge Master first, no keyboard goes above its Master’s level; Standard’s 10 levels cost no KEYS, every step from the Paragon transformation on does.',
        ],
      },
      prototip: {
        once: 'In-game item in this browser.',
        sonra: 'Yours on the game server: the starter pack’s Satoshi’s Keyboard Standard +0, equipped; keyboard levels and the keyboard reforge aren’t on the game server yet.',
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
        sonra: 'Attach an Apple or Google identity to this account so your gold, keyboard and results follow you to every device. Playing needs no crypto wallet.',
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

  // ── M1-D S1-c (2026-09-27): terminal sunucuda KURULDU → metin koda uyar ──
  // ── #26 PROTOTİP DİLİ (DENETIM-M1B #26, M1-E E-S içerik alt-ajanı, 2026-09-28) ─────────────
  // "IN THIS GAME" satırı (`prototip`) ve öteki çizilen alanlar tarayıcı, sunum paneli, üretilmiş
  // kalabalık/adres, dünya tohumu, "not built" anlatıyordu. 2.0 gerçeği: tarayıcı yok, sunum paneli
  // yok, uydurma oyuncu/adres yok; para SANAL $, fiyat canlı Binance ya da OFFLINE. Modül kurulu
  // değilse "henüz oyunda değil; bu sayfa tasarımı anlatır" / "Design, not in the game yet:".
  // Uydurma kalabalık kuralı: KARAR (Reader 2026-09-21, DURUM) — manipülasyon ve launchpad gerçek
  // oyuncular arasında, perps akışı gerçek büyük pozisyonlardan. terminal.* bu turda YOK (ayrı oturum).
  // Nöbet: tests/sk/prototip-dili.test.ts.

  'agent.panel': {
    kod: 'SK·AI modeli YOK (landing.ai: yazılı satırlar); 2.0’da tarayıcı/WebGPU yok — denge cihaz içi model tasarımına göre yazıldı · T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen)',
    alanlar: {
      dengeler: {
        once: [
          'On a browser without WebGPU, or on a weak device, the in-browser AI does not run.',
          'A small model can be weak at market analysis; readings describe, they don’t promise.',
        ],
        sonra: [
          'On a weak device, an AI that runs on the device itself may not run.',
          'A small model can be weak at market analysis; readings describe, they don’t promise.',
        ],
      },
      nasil: {
        once: [
          'Orders: "long sol 250", "short btc", "tp 210", "sl 180", "trail 1%", "close". It fills the order form or arms CLOSE; you press the key.',
          'Game: "gold", "quests", "my position", "trial", "craft" or "play" to switch modes, "open forge" or any other screen.',
          'Market: "brief sol" reads the last hour; "watch eth" and "alert sol above 100 then long" keep an eye out for you, within your keyboard’s scope.',
          'Real money: "buy 10 H2O on Jupiter" prepares an unsigned swap on a separate red screen; only your wallet can sign it.',
          'It never opens, closes or signs anything on its own. The leaderboards stay a human race.',
          'The panel starts open in Fun and closed in Ranked; open or close it any time.',
        ],
        sonra: [
          'Orders: "long sol 250", "short btc", "tp 210", "sl 180", "trail 1%", "close". It fills the order form or arms CLOSE; you press the key.',
          'Game: "gold", "quests", "my position", "trial", "craft" or "play" to switch modes, "open quantum reforge" or any other screen.',
          'Market: "brief sol" reads the last hour; "watch eth" and "alert sol above 100 then long" keep an eye out for you, within your keyboard’s scope.',
          'Real money: "buy 10 H2O on Jupiter" prepares an unsigned swap on a separate red screen; only your wallet can sign it.',
          'It never opens, closes or signs anything on its own. The leaderboards stay a human race.',
          'The panel starts open in Fun and closed in Ranked; open or close it any time.',
        ],
      },
    },
  },

  'agent.conditions': {
    kod: 'SK·AI koşul ucu YOK (src/features: agent modülü yok)',
    alanlar: {
      prototip: {
        once: 'Stored in this browser and checked every second against live prices.',
        sonra: 'Conditions aren’t in the game yet: nothing is stored or watched. This page describes the design.',
      },
    },
  },

  'arena.royale': {
    // #332 · KARAR 121 (a)(c) · 123 (c): Battle Royale mod adı = özel ad (TR «Battle Royale» ile aynı).
    kod: 'royale.ts (koltukAl: LOBBY + slotAt öncesi · 2–20 gerçek koltuk, < 2 → iptal + iade · başlamadan çıkış iade · elenen anında ödenir · 60 s fiyatsız iptal + iade) · arena.rules.ts royaleEveryMs 10 dk · eliminationMs 60 s (royaleLobbyMs uygulanmıyor)',
    alanlar: {
      baslik: { once: 'Battle royale', sonra: 'Battle Royale' },
      prototip: {
        once: '19 bots on the live price; the presenter can start a royale now and speed eliminations up to every 10 seconds.',
        sonra: 'On the game server with real players only: every seat is a real player. A royale with fewer than 2 players at the start is cancelled and refunded; with no live price for 60 seconds, it is cancelled and everyone still standing gets the $1,000 and the battery back.',
      },
      nedir: {
        once: '20 players start in the same market; the last one standing wins.',
        sonra: 'Up to 20 players start in the same market; the last one standing wins.',
      },
      nasil: {
        once: [
          'A royale starts every 10 minutes on the clock; the lobby opens 5 minutes before (in-game schedule).',
          'The market rotates between BTC, ETH and SOL.',
          'Every minute the lowest PnL still standing is out, so a full royale takes 19 minutes.',
          'Out means your position closes; you can keep watching to the end.',
          'Leaving before the start refunds the battery.',
        ],
        sonra: [
          'A royale starts every 10 minutes on the clock; you can take a seat in the next one any time before it starts.',
          'The market rotates between BTC, ETH and SOL.',
          'Every minute the lowest PnL still standing is out, so a full royale takes 19 minutes.',
          'Out means your position closes and what’s left of your $1,000 and your gold are paid at once; you can keep watching to the end.',
          'Leaving before the start refunds the $1,000 and the battery.',
        ],
      },
    },
  },

  'bar.trial': {
    kod: 'strike.service.ts (First Strike: Paragon +30, 5.0x, yalnız o strike) · trial.rules.ts saf kural; deneme saati ucu YOK · T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen)',
    alanlar: {
      prototip: {
        once: 'Timer runs on the game clock in this browser; the presenter panel can speed it up.',
        sonra: 'First Strike lends Paragon +30 for that strike alone. The 30-minute trial runs on the game server’s clock: it starts when a connected account finishes the awakening, or connects after it, and only once the game server has switched the trial on for you.',
      },
      nasil: {
        once: [
          'Paragon at minute 0, Ancient at minute 10, Legendary at minute 20.',
          'Valid only in Fun modules. Not NFTs; they can’t be traded or forged.',
          'They don’t count in Ranked’s KEYS lanes, because the forge cost is the sybil defense.',
          'At minute 30 they turn to embers and flow back to the forge: “Want them back? Forge them.”',
          'Afterwards the guide lends each one back for five minutes, once a day; this chip counts that down too.',
        ],
        sonra: [
          'Paragon at minute 0, Ancient at minute 10, Legendary at minute 20.',
          'Valid only in Fun modules. Not NFTs; they can’t be traded or reforged.',
          'They don’t count in Ranked’s KEYS lanes, because the reforge cost is the sybil defense.',
          'At minute 30 they turn to embers and flow back to Quantum Reforge: “Want them back? Reforge them.”',
          'Afterwards the guide lends each one back for five minutes, once a day; this chip counts that down too.',
        ],
      },
    },
  },

  'craft.team': {
    kod: 'takım şeridi YOK (terminal.service.ts kulvar: yalnız oyuncunun kendi iki sayısı)',
    alanlar: {
      prototip: {
        once: 'You are placed in one of 180 in-game teams; members are in-game players. A member’s performance is their Ranked account % for the day (prototype assumption). Fewer than five active members count the rest as zero, and if none of the five is positive, the team’s KEYS aren’t paid.',
        sonra: 'Design, not in the game yet: a member’s performance is their Ranked account % for the day; fewer than five active members count the rest as zero, and if none of the five is positive, the team’s KEYS aren’t paid. No teams are formed today.',
      },
    },
  },

  'craft.privacy': {
    kod: 'Ranked gizlilik anahtarları ucu YOK',
    alanlar: {
      prototip: {
        once: 'Both switches start off and are saved in this browser. Only in-game players are around, so nothing reads them yet.',
        sonra: 'The privacy switches aren’t in the game yet; this page describes the design.',
      },
    },
  },

  'craft.cutoff': {
    kod: 'kesim.service.ts kesimTik (her dakika, biten günü bir kez, sırayla; ödül oyun içi bakiyeye SK_CUTOFF_REWARD) · kesim.kaynak.ts kaynakTak(PLAY) + kaynakTak(ARCADE) → H2O + gold · kesim.craft.kaynak.ts kaynakTak(TRADE_AVG) + kaynakTak(ACCOUNT) → KEYS, girişi Ranked kapısına bağlı (terminal.kapi rankedAcikMi, bugün false = K2 RANKED_NOT_OPEN; kapalıyken listelenmez/ödemez) · team ve haftalık/aylık bağlı değil · zincir aktarım ucu YOK',
    alanlar: {
      nedir: {
        once: 'Every 24 hours the boards freeze and rewards go out; this prototype cuts off at 00:00 UTC (in-game value).',
        sonra: 'Every 24 hours, at 00:00 UTC, the boards start over and the Fun and Arcade boards are paid.',
      },
      prototip: {
        once: 'In-game transfers; the presenter can run a cutoff now. Weekly boards pay at Monday 00:00 UTC and monthly boards on the 1st, only at scheduled cutoffs; season KEYS aren’t paid here; the rent never takes more than the reward.',
        sonra: 'On the game server: the cutoff runs every minute after 00:00 UTC and pays each finished day once, in order. Today it pays the Fun board and the Arcade board in H2O and gold; Ranked’s lanes count your trades but pay no KEYS yet. Design, not in the game yet: weekly boards paying at Monday 00:00 UTC and monthly boards on the 1st; the rent never takes more than the reward.',
      },
      nasil: {
        once: [
          'Rewards follow the rank at the cutoff. KEYS and H2O land in the winner’s wallet within seconds (Solana confirms in 400 ms to a few seconds); gold is credited in the game.',
          'Weekly and monthly rewards are paid at their cutoffs; season KEYS wait 7 days for disputes.',
          'The first KEYS reward opens a token account; its ~0.002 SOL rent comes out of that reward.',
        ],
        sonra: [
          'Rewards follow the rank at the cutoff; H2O and gold are credited in the game. Design, not in the game yet: KEYS and H2O landing in the winner’s on-chain wallet within seconds (Solana confirms in 400 ms to a few seconds).',
          'Design, not in the game yet: weekly and monthly rewards paid at their cutoffs, and season KEYS waiting 7 days for disputes.',
          'Design, not in the game yet: the first KEYS reward opening a token account, with its ~0.002 SOL rent coming out of that reward.',
        ],
      },
    },
  },

  'lfa.page': {
    kod: 'sk-lfk lfk.service.ts (laser/start·finish · focus/start·end·power · SkLfkItem düşüşü envantere) · laser-replay.rules.ts (koşu sunucuda yeniden oynanır, uymazsa VOID) · esyaDemirci + ve reforge kapalı: 409 FORGE_NOT_OPEN · NFT dönüşüm ucu YOK · kesim.kaynak.ts yalnız play + arcade (lfa kulvarının kesim kaynağı bağlı değil → ödeme yok) · S5-ⓘ 2026-10-02 · KARAR 57 K1/K3 + 73 (b′): SK /lfk koşusu (sk-lfk, SkLfkItem) her yüzeyde LFK — M0 "SK › LFK", iOS, web w-tr-ayna 0c24919; "Laser Focus Again"/"LFA" CH 1.3’ün ayrı oyunu',
    alanlar: {
      baslik: { once: 'Laser Focus Again', sonra: 'LFK' },
      dengeler: {
        once: [
          'A script presses keys faster than any hand: reflex rewards invite bots, so drops and the board need anti-bot checks.',
          'Better items score more, inside LFA only.',
        ],
        sonra: [
          'A script presses keys faster than any hand: reflex rewards invite bots, so drops and the board need anti-bot checks.',
          'Better items score more, inside LFK only.',
        ],
      },
      prototip: {
        once: 'Runs in your browser. Drops are seeded rolls; + and reforge use the forge’s verifiable dice.',
        sonra: 'On the game server: LASER runs and focus sessions are live. Every run is replayed from your inputs, and its gold and items are credited when it ends. CryptoHighway’s own Laser Focus Again is a separate game.',
      },
      nasil: {
        once: [
          'Reflex: laser targets light on the keycaps, and you press them before they fade. Hits in a row stretch the combo window.',
          'Focus: a timed, intense trading session locked onto one coin.',
          'The better the combo, the higher the drop chance: gold and LFA items fall.',
          'LFA items have passive and active powers that work only inside LFA; they are reforged, get + levels and convert to NFTs with H2O.',
          'Its own board pays H2O, gold and cosmetics. Fun only; trial keyboards count.',
        ],
        sonra: [
          'LASER: laser targets light on the keycaps, and you press them before they fade. Hits in a row stretch the combo window.',
          'Focus: a timed, intense trading session locked onto one coin.',
          'The better the combo, the higher the drop chance: gold and LFK items fall.',
          'LFK items have passive and active powers that work only inside LFK; + levels and reforging use Quantum Reforge’s dice. Design, not in the game yet: converting them to NFTs with H2O.',
          'Its own board ranks the day’s best score. Fun only. Trial keyboards count here while they last. Design, not in the game yet: the board paying H2O, gold and cosmetics.',
        ],
      },
    },
  },

  'lfa.drops': {
    kod: 'lfa.rules.ts rollDrop (tohum + kombo; force = ilk eşya kesin) · laser-replay.rules.ts (10’un katında, koşu başına en çok 4) · lfk.service.ts SkLfkItem yaratır, kese gold SK_LFK_REWARD’a eklenir · KARAR 57 K1/K3 + 73 (b′): SK /lfk koşusu (sk-lfk, SkLfkItem) her yüzeyde LFK — M0 "SK › LFK", iOS, web w-tr-ayna 0c24919; "Laser Focus Again"/"LFA" CH 1.3’ün ayrı oyunu',
    alanlar: {
      nedir: {
        once: 'Gold pouches and LFA items, better with a better combo.',
        sonra: 'Gold pouches and LFK items, better with a better combo.',
      },
      nasil: {
        once: [
          'Reflex: a roll the first time your combo reaches 10, 20, 30 and 40 in a run: at most four, never twice at one level. Focus: a roll at every profitable close from a focus combo of 2.',
          'Chance: 10% + 1% per combo, up to 60%; drop powers raise it by their percent, up to 75%. A focus combo counts five times: a focus combo of 2 rolls at 20%.',
          'Just under half the drops are gold pouches of 3 to 15; better combos shift item odds toward rare, epic and relic.',
          'Until you get your first LFA item, your next reflex drop roll is a sure item (in-game rule). Focus sessions roll normally.',
        ],
        sonra: [
          'LASER: a roll the first time your combo reaches 10, 20, 30 and 40 in a run: at most four, never twice at one level. Focus: a roll at every profitable close from a focus combo of 2.',
          'Chance: 10% + 1% per combo, up to 60%; drop powers raise it by their percent, up to 75%. A focus combo counts five times: a focus combo of 2 rolls at 20%.',
          'Just under half the drops are gold pouches of 3 to 15; better combos shift item odds toward rare, epic and relic.',
          'Until you get your first LFK item, your next LASER drop roll is a sure item (in-game rule). Focus sessions roll normally.',
        ],
      },
      prototip: {
        once: 'Seeded rolls you can’t choose; the presenter can force a relic.',
        sonra: 'On the game server: drops are rolled from the server’s own seed while your run is replayed. Items go straight to your LFK items; pouch gold is added to the run’s gold.',
      },
    },
  },

  // DERSLER KARAR 114 (Blok 352; DENETIM-ROL-SOZU-4-2026-10-16 §A + §L L1): SK LFK refleks koşusunun tek adı
  // "LASER" (Keyboard › Workshop çipi `cip.json` laser, rota `/sk/lfk/laser/*`); "Reflex run" / "Reflex:" ikinci addı.
  'lfa.reflex': {
    kod: 'sk-lfk lfk.route.ts /sk/lfk/laser/start·finish · koşu türü laser · Server cip.json laser (tek kaynak, KARAR 114)',
    alanlar: {
      baslik: { once: 'Reflex run', sonra: 'LASER run' },
      // Blok 466 · KARAR 134 (j): telefonda 1/2/3 tuşu yok (dinleyici yalnız web); ortak ⓘ yuva düğmesini söyler,
      // tuş cümlesi web override'ında kalır (W1).
      nasil: {
        once: [
          "A run lasts 45 seconds.",
          "A target burns 1.5 seconds at the start and 0.7 at the end; one at a time at first, then two, then three.",
          "Press the lit key, or tap it. A wrong key breaks the combo.",
          "A hit scores 100 × the combo multiplier × speed: up to 1.5 when pressed the moment it lights.",
          "Keys 1, 2 and 3 fire the active power of the item in that slot, once per run.",
        ],
        sonra: [
          "A run lasts 45 seconds.",
          "A target burns 1.5 seconds at the start and 0.7 at the end; one at a time at first, then two, then three.",
          "Press the lit key, or tap it. A wrong key breaks the combo.",
          "A hit scores 100 × the combo multiplier × speed: up to 1.5 when pressed the moment it lights.",
          "A slot’s button fires the active power of the item in it, once per run.",
        ],
      },
    },
  },

  'lfa.grade': {
    kod: 'KARAR 114: parça etiketi koşunun adı (LASER); gövde aynen',
    alanlar: {
      nasil: {
        once: [
          'Reflex: half your best combo (full at 40), three tenths accuracy, a fifth speed.',
          'Focus: half your best focus combo (full at 6), three tenths win rate, a fifth profit (full at +2%).',
          'S from 85%, A from 70%, B from 50%, C below.',
          'Gold at the end: S 20, A 10, B 5, C 2, plus run-gold powers. A run without a hit or a trade pays nothing.',
        ],
        sonra: [
          'LASER: half your best combo (full at 40), three tenths accuracy, a fifth speed.',
          'Focus: half your best focus combo (full at 6), three tenths win rate, a fifth profit (full at +2%).',
          'S from 85%, A from 70%, B from 50%, C below.',
          'Gold at the end: S 20, A 10, B 5, C 2, plus run-gold powers. A run without a hit or a trade pays nothing.',
        ],
      },
    },
  },

  'lfa.powers': {
    kod: 'KARAR 114 a: küçük harf "reflex runs" koşunun adı olarak → "LASER runs" (Blok 352 eki)',
    alanlar: {
      nedir: {
        once: 'Once per run or session, from the slot’s key. Slow Glow, Overcharge and Cool Head work in reflex runs, Lock-on in focus sessions, Lucky Strike in both.',
        sonra: 'Once per run or session, from the slot’s key. Slow Glow, Overcharge and Cool Head work in LASER runs, Lock-on in focus sessions, Lucky Strike in both.',
      },
      // Blok 466 · KARAR 134 (j): telefonda tuş yok → ortak ⓘ yalnız yuva düğmeleri (web override'ı tuşu korur, W1).
      prototip: { once: "Keys 1, 2 and 3, or the slot buttons.", sonra: 'The slot buttons.' },
    },
  },

  'mf.page': {
    kod: 'merge-fall.service.ts (start: sunucu tohumu + son 60 s BTC örneği · finish: mfReplay hamle hamle · SK_MERGE_FALL_REWARD gold) · merge-fall.fiyat.ts (Binance tik serisi)',
    alanlar: {
      prototip: {
        once: 'Runs in your browser. The speed reads the Binance price, or the in-game price when the stream doesn’t answer.',
        sonra: 'On the game server: every game is dealt from the server’s own seed and replayed move by move when it ends, against Binance’s live BTC price. Gold is credited for every finished game.',
      },
    },
  },

  'mf.merge': {
    kod: 'replay.rules.ts mfReplay (her birleşme sunucuda yeniden oynanır; uymayan oyun VOID, gold 0)',
    alanlar: {
      prototip: {
        once: 'The same rules run in your browser.',
        sonra: 'The game server replays every merge when the game ends; a game whose moves don’t add up pays nothing.',
      },
    },
  },

  'mf.next': {
    kod: 'merge-fall.rules.ts spawnTier(seed, i) · merge-fall.service.ts randomInt tohum',
    alanlar: {
      prototip: {
        once: 'Seeded in your browser; the presenter can serve two Primal keycaps next.',
        sonra: 'Dealt by the game server from its own seed.',
      },
    },
  },

  'mf.speed': {
    kod: 'merge-fall.service.ts volSamples (start’tan önceki 60 s, saniyede bir) · replay.rules.ts mfSpeed + TOO_SLOW sınırı · merge-fall.fiyat.ts market:ticks:BTC:1s (Binance)',
    alanlar: {
      prototip: {
        once: 'The live price, sampled every second from when you open the page, so the first minute starts calm. The presenter’s spike adds 0.35 points to the range for 30 seconds.',
        sonra: 'Binance’s live BTC price, sampled every second. A game starts with the last 60 seconds already measured, and the game server checks your pace against the same samples when the game ends.',
      },
    },
  },

  'mf.pal': {
    kod: 'merge-fall.rules.ts (PAL üst kademe, birleşmez) · replay.rules.ts',
    alanlar: {
      prototip: {
        once: 'The presenter can serve two Primal keycaps to show it.',
        sonra: 'Checked by the game server when it replays the game.',
      },
    },
  },

  'notify.page': {
    kod: 'SK bildirim ucu YOK · terminal.gozcu.ts likidasyon uyarısı göndermez',
    alanlar: {
      prototip: {
        once: 'Shown in the bell whatever the switch says; the switch asks nothing of your browser. The liquidation warning comes once the price has covered three quarters of the way, for terminal positions only (in-game rule); the top-100 alert watches Ranked’s two individual lanes.',
        sonra: 'Design, not in the game yet: the liquidation warning comes once the price has covered three quarters of the way, for terminal positions only; the top-100 alert watches Ranked’s two individual lanes. None of the three is sent today.',
      },
    },
  },

  'social.chat': {
    kod: 'SK Fun sohbeti ucu YOK',
    alanlar: {
      prototip: {
        once: 'In-game players talk about the live market, the modules and your trades. Your messages stay in this browser.',
        sonra: 'Fun chat isn’t in the game yet, and no players are invented to fill it. This page describes the design.',
      },
    },
  },

  'arena.page': {
    kod: 'sk-arena: queue.ts (gerçek oyuncu) · duel.ts · royale.ts · mac.service.ts SK_ARENA_STAKE/PAYOUT (MAIN) · mac.rules.ts MAC_BANKROLU_P1X 100.000 · MAC_BATARYASI_GOLD = funBataryasi(FUN_KALDIRACI) = 1 · terminal.service.ts maç dalı (teminat maç nakdinden, tek açık, FUN_KALDIRACI 1x) · kozmetik basılmıyor · arena kesim kulvarı bağlı değil',
    alanlar: {
      // #332 · KARAR 121 (c): modun kendisi anılıyor → Battle Royale (özel ad).
      nedir: {
        once: 'Head-to-head trading in two formats: a one-on-one duel and a 20-player battle royale. A Fun module.',
        sonra: 'Head-to-head trading in two formats: a one-on-one duel and a 20-player Battle Royale. A Fun module.',
      },
      prototip: {
        once: 'Your opponents are bots whose PnL follows the same live price; Binance where the stream answers.',
        sonra: 'On the game server: duels and Battle Royale matches between real players only, on the live price. Only real players fill a queue or a seat.', // #332 · KARAR 121 (c)
      },
      nasil: {
        once: [
          'Everyone in a match plays the same market with the same virtual balance: $1,000 (in-game).',
          'Each player uses their own keyboard’s leverage; trial keyboards count, like in every Fun module.',
          'One battery powers your keyboard for a match: 1 gold per 1x, no H2O.',
          'Every order uses your whole match balance, with Fun’s costs: fees, price impact, slippage and borrow.',
          'Rewards: H2O, gold and cosmetics.',
        ],
        sonra: [
          'Everyone in a match plays the same market with the same virtual balance: $1,000, taken from your shared balance when the match starts; what’s left goes back at the end.',
          'Like every Fun module, a match takes the leverage of the keyboard you have equipped, trial keyboards included while they last. Until the game server switches keyboards on for you, every match trades at 1x.',
          'One battery powers a match: 1 gold per 1x of leverage, no H2O, so 1 gold at 1x.',
          'You set each position’s margin from your match balance, one position at a time, with Fun’s costs: fees, price impact, slippage and borrow.',
          'Rewards today: gold for every match and cosmetics for the Royale podium. Design, not in the game yet: the daily board’s H2O and gold.',
        ],
      },
      dengeler: {
        once: [
          'Leverage comes from keyboards, so a Primal Ancient Legendary owner and a new player don’t start equal even with the same balance.',
        ],
        sonra: [
          'Once the game server switches keyboards on, leverage comes from keyboards, so a Primal Ancient Legendary owner and a new player don’t start equal even with the same balance.',
        ],
      },
    },
  },

  'arena.board': {
    kod: 'board.reader.ts (bugün 00:00 UTC’den; düello + royale puan toplamı; ilk 20; /sk/arena/board) · kesim.kaynak.ts yalnız play + arcade (arena kulvarının kesim kaynağı bağlı değil → ödeme yok)',
    alanlar: {
      prototip: {
        once: 'In-game pools: 400 H2O and 250 gold a day; in-game players. The cutoff pays H2O and gold only; board cosmetics aren’t included here.',
        sonra: 'On the game server: real players ranked by the sum of today’s arena points; the top 20 are shown. The daily cutoff doesn’t pay this board yet.',
      },
      nasil: {
        once: [
          'Resets at the daily cutoff.',
          'Pays H2O and gold to the top 100 on the 1/rank curve, plus cosmetics, like every Fun module. No KEYS.',
        ],
        sonra: [
          'Counts from 00:00 UTC and starts over at the next 00:00 UTC.',
          'Design, not in the game yet: H2O and gold for the top 100 on the 1/rank curve, plus cosmetics, like every Fun module. No KEYS.',
        ],
      },
    },
  },

  'craft.lanes': {
    kod: 'terminal.service.ts kulvar: yalnız oyuncunun bugün (gunBasi 00:00 UTC) kapanan RANKED işlemleri → tradePnlAvg + accountPct (Σ net ÷ Σ teminat) · sıralama/takım/KEYS ödemesi YOK',
    alanlar: {
      prototip: {
        once: '1,500 in-game players computed in a Web Worker. Closed trades count.',
        sonra: 'Today the game server reads your own Ranked trades closed since 00:00 UTC for the two individual lanes: your average trade PnL % and your net PnL as a % of the margin you used. Rankings, the team lane and KEYS payouts aren’t in the game yet.',
      },
    },
  },

  'craft.ghost': {
    kod: 'hayalet rakip ucu YOK',
    alanlar: {
      prototip: {
        once: 'In-game players.',
        sonra: 'The rival ghost isn’t in the game yet; this page describes the design.',
      },
    },
  },

  'lfa.board': {
    kod: 'board.reader.ts (bugün 00:00 UTC’den; en iyi DONE koşu ya da seans; ilk 20; /sk/lfk/me › board) · kesim.kaynak.ts yalnız play + arcade (lfa kulvarının kesim kaynağı bağlı değil → ödeme yok) · KARAR 57 K1/K3 + 73 (b′): SK /lfk koşusu (sk-lfk, SkLfkItem) her yüzeyde LFK — M0 "SK › LFK", iOS, web w-tr-ayna 0c24919; "Laser Focus Again"/"LFA" CH 1.3’ün ayrı oyunu',
    alanlar: {
      baslik: { once: 'LFA board', sonra: 'LFK board' },
      nedir: { once: 'Today’s best LFA score.', sonra: 'Today’s best LFK score.' },
      prototip: {
        once: 'In-game pools: 400 H2O and 250 gold a day; in-game players. The cutoff pays H2O and gold only; board cosmetics aren’t included here.',
        sonra: 'On the game server: real players ranked by their best run or session today; the top 20 are shown. The daily cutoff doesn’t pay this board yet.',
      },
      nasil: {
        once: [
          'Your best reflex run or focus session of the day.',
          'Resets at the daily cutoff.',
          'Pays H2O and gold to the top 100 on the 1/rank curve, plus cosmetics, like every Fun module. No KEYS.',
          'Keyboards don’t change a reflex score; items do. A focus score rides your keyboard’s leverage.',
        ],
        sonra: [
          'Your best LASER run or focus session of the day.',
          'Counts from 00:00 UTC and starts over at the next 00:00 UTC.',
          'Design, not in the game yet: H2O and gold for the top 100 on the 1/rank curve, plus cosmetics, like every Fun module. No KEYS.',
          'Keyboards don’t change a LASER score; items do. Design, not in the game yet: a focus score riding your keyboard’s leverage.',
        ],
      },
    },
  },

  'mf.drops': {
    kod: 'replay.rules.ts zar (sunucu tohumu) · merge-fall.service.ts + sk-arena/m4.kozmetik.ts (Server-3, S5-c′): DONE oyunun düşüşleri bitişte SK_COSMETIC (EARNED_DROP) basılır; katalog yoksa PENDING_M2 bekler, okumada aynı kozmetikle basılır; VOID düşüşsüz',
    alanlar: {
      prototip: {
        once: 'Seeded rolls; the cosmetics are the same set packs use.',
        sonra: 'On the game server: the roll happens while your game is replayed, from the server’s seed, and the cosmetic is added to your inventory when the game ends. A void game drops nothing.',
      },
      nedir: {
        once: 'Big merges can drop cosmetics.',
        sonra: 'Big merges roll for a cosmetic.',
      },
      nasil: {
        once: [
          'A merge that makes Ancient or higher can drop one: 2% for Ancient, 5% Legendary, 12% Ancient Legendary, 25% Primal, 60% Primal Ancient Legendary (in-game).',
          'Higher tiers roll rarer cosmetics.',
          'Your first merge that makes Ancient or higher always drops one (in-game rule).',
          'Drops land in your inventory as in-game items; converting one to an NFT costs H2O.',
        ],
        sonra: [
          'A merge that makes Ancient or higher can drop one: 2% for Ancient, 5% Legendary, 12% Ancient Legendary, 25% Primal, 60% Primal Ancient Legendary (in-game).',
          'Higher tiers roll rarer cosmetics.',
          'Your first merge that makes Ancient or higher always drops one (in-game rule).',
          'The cosmetic lands in your inventory as an in-game item when the game ends. Design, not in the game yet: converting it to an NFT with H2O.',
        ],
      },
    },
  },

  'mf.board': {
    kod: 'board.reader.ts (bugün 00:00 UTC’den; en iyi DONE oyun; ilk 20; /sk/merge-fall/board) · kesim.kaynak.ts yalnız play + arcade (mergeFall kulvarının kesim kaynağı bağlı değil → ödeme yok)',
    alanlar: {
      prototip: {
        once: 'In-game pools: 400 H2O and 250 gold a day; in-game players. The cutoff pays H2O and gold only; board cosmetics aren’t included here.',
        sonra: 'On the game server: real players ranked by their best finished game today; the top 20 are shown. The daily cutoff doesn’t pay this board yet.',
      },
      nasil: {
        once: [
          'Your best game of the day.',
          'Resets at the daily cutoff.',
          'Pays H2O and gold to the top 100 on the 1/rank curve, plus cosmetics, like every Fun module. No KEYS.',
          'Keyboards don’t play a part.',
        ],
        sonra: [
          'Your best game of the day.',
          'Counts from 00:00 UTC and starts over at the next 00:00 UTC.',
          'Design, not in the game yet: H2O and gold for the top 100 on the 1/rank curve, plus cosmetics, like every Fun module. No KEYS.',
          'Keyboards don’t play a part.',
        ],
      },
    },
  },

  'social.board': {
    kod: 'canlı pozisyon tablosu/takip/kopya ucu YOK',
    alanlar: {
      prototip: {
        once: 'In-game players hold a position for up to 12 minutes; its entry is fixed the first time you see it.',
        sonra: 'The live positions board, following and copying aren’t in the game yet, and no players are invented. This page describes the design.',
      },
    },
  },
  // ── M3 · S3-B efsane · konsey · oy · hall (2026-09-28) — modül KURULDU ─────────────
  // Uçlar: /sk/legend · /sk/council · /sk/vote · /sk/hall. "IN THIS GAME" satırı bugünü
  // söyler; kurulmamış parçalar "Design, not in the game yet:" ile başlar (KEYS, PAL, zincir).
  // Test: tests/sk/efsane-bilgi-dogrulugu.test.ts.

  'legend.page': {
    kod: 'efsane.service.ts (efsaneyiOku · tahtiAl tek transaction + danışma kilidi · kalkanIstegi 409 SHIELD_FROM_CRAFT_ONLY · kalkanUygula protectionFor, kesim başına bir kez, sonraki kesime dek) · efsane.rules.ts claimCheck (KEYS kaynağı yoksa NO_KEYS) · efsane.kaynaklar.ts (KEYS M3-A, PAL M2: bu dalda null) · M3 S3-B (2026-09-28)',
    alanlar: {
      // KARAR 79 (c): ⓘ'de kesirli KEYS tutarı ekrandaki gibi 4 hane (`keysMetni`).
      nasil: {
        once: [
          'Any Primal Ancient Legendary keyboard plus 21,000,000 key (0.21 KEYS) takes it.',
          'The Primal Ancient Legendary transforms into Satoshi’s Keyboard. The next player who pays on a day the keeper has no shield takes it, and the previous keeper loses it completely.',
          'Even the keeper never counts the goal as finished.',
        ],
        sonra: [
          'Any Primal Ancient Legendary keyboard plus 21,000,000 key (0.2100 KEYS) takes it.',
          'The Primal Ancient Legendary transforms into Satoshi’s Keyboard. The next player who pays on a day the keeper has no shield takes it, and the previous keeper loses it completely.',
          'Even the keeper never counts the goal as finished.',
        ],
      },
      prototip: {
        once: 'In-game keepers and an in-game claim; nothing is on chain.',
        sonra: 'The keeper and every handoff live on the game server; nothing is on chain. Until KEYS and Primal Ancient Legendary keyboards are in the game, the throne stays empty and can’t be claimed, but its price and rules show.',
      },
    },
  },

  'legend.handoff': {
    kod: 'efsane.service.ts (efsaneyiOku · tahtiAl tek transaction + danışma kilidi · kalkanIstegi 409 SHIELD_FROM_CRAFT_ONLY · kalkanUygula protectionFor, kesim başına bir kez, sonraki kesime dek) · efsane.rules.ts claimCheck (KEYS kaynağı yoksa NO_KEYS) · efsane.kaynaklar.ts (KEYS M3-A, PAL M2: bu dalda null) · M3 S3-B (2026-09-28)',
    alanlar: {
      // KARAR 79 (c): ⓘ'de kesirli KEYS tutarı ekrandaki gibi 4 hane (`keysMetni`).
      nasil: {
        once: [
          'Bring a Primal Ancient Legendary and 21,000,000 key on a day the keeper has no shield.',
          'The Primal Ancient Legendary is burned into Satoshi’s Keyboard; the paid KEYS go to the company’s for-sale stock.',
          'The KEYS price is symbolic. The real price is the burned Primal Ancient Legendary: every handoff destroys one.',
          'Why key: 21 million KEYS would be the entire supply, so the price is 21 million key, 0.21 KEYS.',
        ],
        sonra: [
          'Bring a Primal Ancient Legendary and 21,000,000 key on a day the keeper has no shield.',
          'The Primal Ancient Legendary is burned into Satoshi’s Keyboard; the paid KEYS go to the company’s for-sale stock.',
          'The KEYS price is symbolic. The real price is the burned Primal Ancient Legendary: every handoff destroys one.',
          'Why key: 21 million KEYS would be the entire supply, so the price is 21 million key, 0.2100 KEYS.',
        ],
      },
      prototip: {
        once: 'The claim runs in this browser; the boss fight is a cinematic, the payment decides.',
        sonra: 'The claim runs on the game server in one step: the Primal Ancient Legendary burns, 0.2100 KEYS is paid and the old keeper’s line closes. It stays closed until KEYS and Primal Ancient Legendary keyboards are in the game.',
      },
    },
  },

  'legend.shield': {
    kod: 'efsane.service.ts (efsaneyiOku · tahtiAl tek transaction + danışma kilidi · kalkanIstegi 409 SHIELD_FROM_CRAFT_ONLY · kalkanUygula protectionFor, kesim başına bir kez, sonraki kesime dek) · efsane.rules.ts claimCheck (KEYS kaynağı yoksa NO_KEYS) · efsane.kaynaklar.ts (KEYS M3-A, PAL M2: bu dalda null) · M3 S3-B (2026-09-28)',
    alanlar: {
      prototip: {
        once: 'Any KEYS reward at a cutoff pays it, after the first reward’s account rent; a reward under 1 KEYS is taken whole (in-game assumption). A new keeper starts unshielded. The in-game keeper is vulnerable unless the presenter panel shields it.',
        sonra: 'At the cutoff, before the keeper’s Ranked reward is sent: 1 KEYS, or the whole reward if it is smaller. It protects until the next cutoff, and one cutoff takes it only once. A new keeper starts unshielded, and a wallet can’t buy it. Design, not in the game yet: the Ranked KEYS reward, so no shield is paid today.',
      },
    },
  },

  'legend.keeper': {
    kod: 'efsane.service.ts (efsaneyiOku · tahtiAl tek transaction + danışma kilidi · kalkanIstegi 409 SHIELD_FROM_CRAFT_ONLY · kalkanUygula protectionFor, kesim başına bir kez, sonraki kesime dek) · efsane.rules.ts claimCheck (KEYS kaynağı yoksa NO_KEYS) · efsane.kaynaklar.ts (KEYS M3-A, PAL M2: bu dalda null) · M3 S3-B (2026-09-28)',
    alanlar: {
      prototip: {
        once: 'The title and the record show on this page and in the handoff cinematic.',
        sonra: 'The keeper number and the permanent record come from the game server, and the keeper’s vote weight counts. Design, not in the game yet: the look, the animation and the title on leaderboards, in chat and in team lists.',
      },
    },
  },

  'legend.record': {
    kod: 'efsane.service.ts (efsaneyiOku · tahtiAl tek transaction + danışma kilidi · kalkanIstegi 409 SHIELD_FROM_CRAFT_ONLY · kalkanUygula protectionFor, kesim başına bir kez, sonraki kesime dek) · efsane.rules.ts claimCheck (KEYS kaynağı yoksa NO_KEYS) · efsane.kaynaklar.ts (KEYS M3-A, PAL M2: bu dalda null) · M3 S3-B (2026-09-28)',
    alanlar: {
      prototip: {
        once: 'An in-game history before you arrived, fixed to the day you connected a wallet, plus every handoff you take part in.',
        sonra: 'Only real handoffs on the game server, newest first; no history is invented before you arrived. Until the first handoff the record is empty.',
      },
    },
  },

  'legend.weight': {
    kod: 'efsane.service.ts (efsaneyiOku · tahtiAl tek transaction + danışma kilidi · kalkanIstegi 409 SHIELD_FROM_CRAFT_ONLY · kalkanUygula protectionFor, kesim başına bir kez, sonraki kesime dek) · efsane.rules.ts claimCheck (KEYS kaynağı yoksa NO_KEYS) · efsane.kaynaklar.ts (KEYS M3-A, PAL M2: bu dalda null) · M3 S3-B (2026-09-28) · T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen)',
    alanlar: {
      prototip: {
        once: 'Added to your weight on the vote page.',
        sonra: 'On the game server the keeper’s vote weight adds the 0.2100 KEYS handoff price to their keyboards’ reforge KEYS.',
      },
      nasil: {
        once: [
          'The forge KEYS of the burned Primal Ancient Legendary, plus the 0.21 KEYS handoff price.',
          'So the keeper weighs almost exactly what that Primal Ancient Legendary weighed.',
        ],
        sonra: [
          'The reforge KEYS of the burned Primal Ancient Legendary, plus the 0.2100 KEYS handoff price.',
          'So the keeper weighs almost exactly what that Primal Ancient Legendary weighed.',
        ],
      },
    },
  },

  'council.page': {
    kod: 'efsane.service.ts konseyiOku/koltugumuOku/konseyFotografi (gerçek PAL sahipleri × CH UserMissionProgress) · efsane.rules.ts liveStreak (son eylem < dün → 0) · councilSeats (eksik koltuk boş) · scheduler sk.council.snapshot \'5 0 * * *\' · M3 S3-B',
    alanlar: {
      prototip: {
        once: 'In-game members and in-game streaks.',
        sonra: 'Seats come from real Primal Ancient Legendary owners and their real Daily Streak on the game server. Until those keyboards are in the game, all 21 seats are empty and the condition shows.',
      },
    },
  },

  'council.seats': {
    kod: 'efsane.service.ts konseyiOku/koltugumuOku/konseyFotografi (gerçek PAL sahipleri × CH UserMissionProgress) · efsane.rules.ts liveStreak (son eylem < dün → 0) · councilSeats (eksik koltuk boş) · scheduler sk.council.snapshot \'5 0 * * *\' · M3 S3-B',
    alanlar: {
      nasil: {
        once: [
          'Fixed at 21 seats.',
          'Break your streak and you lose the seat immediately.',
          'The seat passes to the Primal Ancient Legendary owner with the next longest streak, so the council is always full.',
          'A Primal Ancient Legendary can be bought, but a streak can’t, so a seat can’t be bought on its own.',
        ],
        sonra: [
          'Fixed at 21 seats.',
          'Break your streak and you lose the seat immediately.',
          'The seat passes to the Primal Ancient Legendary owner with the next longest streak; a seat stays empty only when no owner is left to fill it.',
          'A Primal Ancient Legendary can be bought, but a streak can’t, so a seat can’t be bought on its own.',
        ],
      },
      prototip: {
        once: '47 seeded Primal Ancient Legendary owners whose streaks break on fixed in-game days; your seat uses your own Daily Streak.',
        sonra: 'No invented owners: the real owners with the longest live Daily Streak sit, and a streak whose last action was before yesterday counts as broken. The council is recorded every day at 00:05 UTC, so a seat change shows on the day it happened.',
      },
    },
  },

  'council.power': {
    kod: 'efsane.service.ts konseyiOku/koltugumuOku/konseyFotografi (gerçek PAL sahipleri × CH UserMissionProgress) · efsane.rules.ts liveStreak (son eylem < dün → 0) · councilSeats (eksik koltuk boş) · scheduler sk.council.snapshot \'5 0 * * *\' · M3 S3-B',
    alanlar: {
      prototip: {
        once: 'In-game consultations.',
        sonra: 'Design, not in the game yet: consultations and on-chain approvals; the game server only shows who sits.',
      },
    },
  },

  'vote.page': {
    kod: 'efsane.service.ts oneriYaz (authoredBy \'reader\' + kararRef şart) · oyVer (voteWeightKey forge + kilit + bekçinin paidKeyUnits; ağırlık 0 → NO_WEIGHT) · oylariKapat (sayım dondurulur, beraberlikte kazanan yok, SK_VOTE_RETURN bir kez) · KOSUL.advisory · scheduler sk.vote.settle \'0 0 * * 1\' · M3 S3-B',
    alanlar: {
      nasil: {
        once: [
          'Season theme and events: options by the council, applied on the company’s public word.',
          'Cosmetic designs: options by the council, plus the designs of the two individual season champions; applied on the company’s public word.',
          'Next module priority: options by the council, applied on the company’s public word.',
          'Ranked’s weekly market set: every market that passes the bar is a candidate, and code applies the result automatically.',
        ],
        sonra: [
          'Season theme and events: options by the council, applied on the company’s public word.',
          'Cosmetic designs: options by the council, plus the designs of the two individual season champions; applied on the company’s public word.',
          'Next module priority: options by the council, applied on the company’s public word.',
          'Design, not in the game yet: Ranked’s weekly market set: every market that passes the bar is a candidate, and code applies the result automatically.',
        ],
      },
      prototip: {
        once: 'In-game proposals and in-game weights; votes run Monday to Monday, 00:00 UTC. The four markets with the most weight enter next week’s Ranked set (in-game count).',
        sonra: 'Proposals come only from a list written by the owner’s decision, each naming its source; a week without one says so. Votes run Monday to Monday, 00:00 UTC, and results are real counts. Every result is advice for now: the company decides and says so publicly.',
      },
    },
  },

  'vote.weight': {
    kod: 'efsane.service.ts oneriYaz (authoredBy \'reader\' + kararRef şart) · oyVer (voteWeightKey forge + kilit + bekçinin paidKeyUnits; ağırlık 0 → NO_WEIGHT) · oylariKapat (sayım dondurulur, beraberlikte kazanan yok, SK_VOTE_RETURN bir kez) · KOSUL.advisory · scheduler sk.vote.settle \'0 0 * * 1\' · M3 S3-B · T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen)',
    alanlar: {
      prototip: {
        once: 'Your keyboards’ forge KEYS, failed strikes and Satoshi’s Keyboard’s 0.21 KEYS included, plus what you lock here. The Master doesn’t count (in-game assumption).',
        sonra: 'Your keyboards’ reforge KEYS plus what you lock here; the keeper adds Satoshi’s Keyboard’s 0.2100 KEYS. The Master doesn’t count. No weight, no vote. Design, not in the game yet: KEYS and reforged keyboards, so no one has weight today.',
      },
      nasil: {
        once: [
          'A keyboard weighs as much as the KEYS spent on its forge.',
          'KEYS locked for the vote add one to one and come back when it ends, like JUP staked on Jupiter.',
          'One unit means no ratio to tune, and splitting KEYS across keyboards gains nothing.',
        ],
        sonra: [
          'A keyboard weighs as much as the KEYS spent reforging it.',
          // Blok 166 (KARAR 90): üçüncü taraf adı → yok; varlık adı JUP kalır (KARAR 22 c).
          'KEYS locked for the vote add one to one and come back when it ends, like staked JUP.',
          'One unit means no ratio to tune, and splitting KEYS across keyboards gains nothing.',
        ],
      },
    },
  },

  'vote.lock': {
    kod: 'efsane.service.ts oneriYaz (authoredBy \'reader\' + kararRef şart) · oyVer (voteWeightKey forge + kilit + bekçinin paidKeyUnits; ağırlık 0 → NO_WEIGHT) · oylariKapat (sayım dondurulur, beraberlikte kazanan yok, SK_VOTE_RETURN bir kez) · KOSUL.advisory · scheduler sk.vote.settle \'0 0 * * 1\' · M3 S3-B',
    alanlar: {
      prototip: {
        once: 'The lock is in-game: KEYS leave your balance, come back when the vote ends, and no network fee is charged.',
        sonra: 'The lock is on the game server: KEYS leave your balance, come back once when the vote ends on Monday 00:00 UTC, and no network fee is charged. Design, not in the game yet: KEYS, so nothing can be locked today.',
      },
    },
  },

  'vote.company': {
    kod: 'efsane.service.ts oneriYaz (authoredBy \'reader\' + kararRef şart) · oyVer (voteWeightKey forge + kilit + bekçinin paidKeyUnits; ağırlık 0 → NO_WEIGHT) · oylariKapat (sayım dondurulur, beraberlikte kazanan yok, SK_VOTE_RETURN bir kez) · KOSUL.advisory · scheduler sk.vote.settle \'0 0 * * 1\' · M3 S3-B',
    alanlar: {
      // Blok 166 (KARAR 90): ⓘ gövdesinde üçüncü taraf adı yok; karşılaştırma sayısı kalır, ad rol
      // adına döner (adın evi KAYNAK İZİ kaydı). Yalnız bu satır; öteki satırlar prototip metni.
      nasil: {
        once: [
          'On Jupiter, team wallets’ voting power broke trust and paused voting.',
          'The promise can’t be enforced by code, because KEYS can move, but transfers and votes are on chain for anyone to watch.',
        ],
        sonra: [
          'On one large on-chain exchange, team wallets’ voting power broke trust and paused voting.',
          'The promise can’t be enforced by code, because KEYS can move, but transfers and votes are on chain for anyone to watch.',
        ],
      },
      prototip: {
        once: 'The company’s weight shows as 0.',
        sonra: 'The company has no weight on the game server: only players’ keyboards and locks count.',
      },
    },
  },

  'vote.markets': {
    kod: 'efsane.service.ts oneriYaz (authoredBy \'reader\' + kararRef şart) · oyVer (voteWeightKey forge + kilit + bekçinin paidKeyUnits; ağırlık 0 → NO_WEIGHT) · oylariKapat (sayım dondurulur, beraberlikte kazanan yok, SK_VOTE_RETURN bir kez) · KOSUL.advisory · scheduler sk.vote.settle \'0 0 * * 1\' · M3 S3-B',
    alanlar: {
      // X93 (Onay 264b): EN «market set» = sayfanın kendi sözü; onaylı TR «haftalık piyasa takımına» sığma mandalını (P3 taban 6) aşmaz.
      nedir: {
        once: 'Which markets can enter Ranked’s weekly set.',
        sonra: 'Which markets can enter Ranked’s weekly market set.',
      },
      // Blok 166 (KARAR 90): ⓘ gövdesinde üçüncü taraf adı yok; karşılaştırma sayısı kalır, ad rol
      // adına döner (adın evi KAYNAK İZİ kaydı). Yalnız bu satır; öteki satırlar prototip metni.
      nasil: {
        once: [
          'A Pyth price, verified on Jupiter, above the organic score bar, and enough volume and pool depth.',
          'Organic score is Jupiter’s 0–100 score that filters out bot and copy trades, keeping bot-inflated tokens out.',
          'Nobody builds the list by hand.',
        ],
        // Blok 206 (TR onay 4 §F F13, KARAR 90): okunmayan fiyat kaynağının adı yok → rol adı
        // (on-chain price oracle; landing.price `urun` ile tek söz — sözlük roller.priceOracle).
        sonra: [
          'A price from an on-chain price oracle, verified on the swap router’s token list, above the organic score bar, and enough volume and pool depth.',
          'Organic score is the swap router’s 0–100 score that filters out bot and copy trades, keeping bot-inflated tokens out.',
          'Nobody builds the list by hand.',
        ],
      },
      prototip: {
        once: 'In-game scores.',
        sonra: 'Design, not in the game yet: scored candidates. A market proposal can only come from the owner’s written list, and its result is advice.',
      },
    },
  },

  'vote.results': {
    kod: 'efsane.service.ts oneriYaz (authoredBy \'reader\' + kararRef şart) · oyVer (voteWeightKey forge + kilit + bekçinin paidKeyUnits; ağırlık 0 → NO_WEIGHT) · oylariKapat (sayım dondurulur, beraberlikte kazanan yok, SK_VOTE_RETURN bir kez) · KOSUL.advisory · scheduler sk.vote.settle \'0 0 * * 1\' · M3 S3-B',
    alanlar: {
      nasil: {
        once: [
          'Theme, cosmetic and module results are applied on the company’s public word.',
          'The market set result is applied by code, automatically, for the next week.',
          'KEYS locked for those votes came back when they ended.',
        ],
        sonra: [
          'Theme, cosmetic and module results are applied on the company’s public word.',
          'Design, not in the game yet: the market set result is applied by code, automatically, for the next week.',
          'KEYS locked for those votes came back when they ended.',
        ],
      },
      prototip: {
        once: 'In-game results from in-game weights. The four markets with the most weight enter next week’s Ranked set (in-game count).',
        sonra: 'Real results from real weights, frozen when the vote closes; if the top two tie, there is no winner. Results are advice: nothing is applied by code yet.',
      },
    },
  },

  'hall.page': {
    kod: 'efsane.service.ts sezonDevri/hallOku (SEASON_DAYS = DEMO.seasons.lengthDays 60, ilk sezon ilk koşunun UTC gün başı, kaynak yoksa championsNote) · SkChampion SET NULL (kayıt silinmez) · scheduler sk.season.roll \'15 0 * * *\' · M3 S3-B',
    alanlar: {
      nasil: {
        once: [
          'Trade PnL average and account %: each season’s first place is written on chain.',
          'The team champion doesn’t enter; the hall honors individual skill.',
          'It gives no power or access, only recognition.',
        ],
        sonra: [
          'Trade PnL average and account %: each season’s first place is written in the hall. Design, not in the game yet: the on-chain record.',
          'The team champion doesn’t enter; the hall honors individual skill.',
          'It gives no power or access, only recognition.',
        ],
      },
      prototip: {
        once: 'In-game seasons of 60 days.',
        sonra: 'Seasons of 60 days on the game server; Season 1 starts on the first day the hall runs. Champions come only from the real ranked lanes; until those lanes run, a season closes without a champion and says why.',
      },
    },
  },

  'hall.season': {
    kod: 'efsane.service.ts sezonDevri/hallOku (SEASON_DAYS = DEMO.seasons.lengthDays 60, ilk sezon ilk koşunun UTC gün başı, kaynak yoksa championsNote) · SkChampion SET NULL (kayıt silinmez) · scheduler sk.season.roll \'15 0 * * *\' · M3 S3-B',
    alanlar: {
      nasil: {
        once: [
          'A season lasts two or three months.',
          'At its end: a large KEYS reward on top of the daily distribution, a special NFT and a permanent badge.',
          'The season KEYS reward waits seven days for disputes; daily, weekly and monthly rewards are paid at the cutoff.',
          'The winners of the two individual lanes enter the Hall of Champions.',
        ],
        sonra: [
          'A season lasts two or three months.',
          'Design, not in the game yet: at its end, a large KEYS reward on top of the daily distribution, a special NFT and a permanent badge.',
          'The season KEYS reward waits seven days for disputes; daily, weekly and monthly rewards are paid at the cutoff.',
          'The winners of the two individual lanes enter the Hall of Champions.',
        ],
      },
      prototip: {
        once: 'In-game seasons of 60 days, with Season 3 live. The season reward is an in-game 5,000 KEYS.',
        sonra: 'Seasons of 60 days on the game server, starting with Season 1; the first places of the two individual lanes enter the hall.',
      },
    },
  },

  'hall.record': {
    kod: 'efsane.service.ts sezonDevri/hallOku (SEASON_DAYS = DEMO.seasons.lengthDays 60, ilk sezon ilk koşunun UTC gün başı, kaynak yoksa championsNote) · SkChampion SET NULL (kayıt silinmez) · scheduler sk.season.roll \'15 0 * * *\' · M3 S3-B',
    alanlar: {
      prototip: {
        once: 'An in-game disqualification in Season 1. The 17-of-21 approval is in-game; the design sets no threshold.',
        sonra: 'Hall lines on the game server are never deleted; a champion’s line stays even if the account is deleted. Design, not in the game yet: disqualification notes and council approval.',
      },
    },
  },

  'hall.dispute': {
    kod: 'efsane.service.ts sezonDevri/hallOku (SEASON_DAYS = DEMO.seasons.lengthDays 60, ilk sezon ilk koşunun UTC gün başı, kaynak yoksa championsNote) · SkChampion SET NULL (kayıt silinmez) · scheduler sk.season.roll \'15 0 * * *\' · M3 S3-B',
    alanlar: {
      prototip: {
        once: 'In-game: a 5,000 KEYS season reward shows as waiting while Season 2’s window is open; nothing is paid out here.',
        sonra: 'Design, not in the game yet: the season KEYS reward and its dispute window; nothing is paid or held today.',
      },
    },
  },

  'hall.design': {
    kod: 'efsane.service.ts sezonDevri/hallOku (SEASON_DAYS = DEMO.seasons.lengthDays 60, ilk sezon ilk koşunun UTC gün başı, kaynak yoksa championsNote) · SkChampion SET NULL (kayıt silinmez) · scheduler sk.season.roll \'15 0 * * *\' · M3 S3-B',
    alanlar: {
      prototip: {
        once: 'In-game designs in this week’s cosmetic vote.',
        sonra: 'Design, not in the game yet: champions’ designs. A champion’s design can enter a cosmetic vote only through the owner’s written proposal list.',
      },
    },
  },

  // ── M3-E · DAVET + HEDİYE (dal `sk-m3-buyume`, 2026-09-28) ─────────────────────
  // Modül bu dalda kuruldu (`features/sk-buyume`); metin koda uyar. Jupiter Send
  // (zincir üstü H2O) Faz 3 tasarımıdır → "Design, not in the game yet:"; oyun
  // içi hediye bugün eşya, yalnız arkadaşa, kodla, 7 gün (not §9 D10).
  // Test: tests/sk/sk-buyume.test.ts (I*, H*) + tests/sk/buyume-bilgi-dogrulugu.test.ts.

  'invite.page': {
    kod: 'davet.service.ts (kod yalnız bağlı hesaba · JOINED = hesap bağlı · PLAYING = kabulden sonra ilk gerçek arcade turu/strike/pozisyon · ödül DAVET_ODULU 100/100 bir kez, ödeme şartı yok) · davet.rules.ts',
    alanlar: {
      nasil: {
        once: [
          'The reward is born when the invited player actually starts playing, not when they sign up.',
          'A bot that never plays earns nothing.',
        ],
        sonra: [
          'The reward is born when the invited player actually starts playing, not when they sign up: their account is connected with Apple or Google and they play their first real game after accepting your code.',
          'A bot that never plays earns nothing, and an account gets no code of its own until it is connected with Apple or Google.',
        ],
      },
      prototip: {
        once: 'In-game friends sign up after 6 seconds and start playing after 14; then you both get 100 gold (in-game amount).',
        sonra: 'On the game server: your code arrives once your account is connected with Apple or Google. A friend enters it once. They count as joined when they connect with Apple or Google, and as playing after their first arcade round, strike or position; an email-only account stays invited. Then you both get 100 gold, once. No purchase is ever required.',
      },
    },
  },

  'gift.page': {
    kod: 'hediye.service.ts (yalnız eşya · yalnız arkadaşa, engelsiz · gönderende hemen düşer · alıcı kodla alır · HEDIYE_IADE_MS 7 gün sonra gönderene döner) · hediye.rules.ts (GOLD hediye edilemez · H2O kapalı)',
    alanlar: {
      nedir: {
        once: 'Send H2O to a friend who has no wallet yet.',
        sonra: 'Design, not in the game yet: send H2O to a friend who has no wallet yet.',
      },
      nasil: {
        once: [
          'From your own wallet with Jupiter Send, as a link or a QR code.',
          'Your friend claims it in Jupiter Mobile, which creates their wallet, and enters the game with it. Invite gold still comes when they start playing.',
          'If nobody claims it, it returns to you when it expires. No fee apart from the network fee, taken in H2O.',
        ],
        sonra: [
          'Design, not in the game yet: from your own wallet with Jupiter Send, as a link or a QR code.',
          'Design, not in the game yet: your friend claims it in Jupiter Mobile, which creates their wallet, and enters the game with it. Invite gold still comes once they connect with Apple or Google and start playing.',
          'Design, not in the game yet: if nobody claims it, it returns to you when it expires. No fee apart from the network fee, taken in H2O.',
        ],
      },
      prototip: {
        once: 'An in-game link and QR; nothing is sent, and the expiry is an in-game 72 hours.',
        sonra: 'On the game server today you gift items, not H2O and not gold, and only to a friend. The item leaves your inventory at once; your friend claims it with the gift code. If it isn’t claimed within 7 days it comes back to you.',
      },
      dengeler: {
        once: ['Claiming works only in Jupiter Mobile.'],
        sonra: ['Design, not in the game yet: claiming H2O works only in Jupiter Mobile.'],
      },
    },
  },

  'gift.code': {
    kod: 'hediye.service.ts hediyeAl (kod tek başına yetmez: alan, hediyenin gönderildiği arkadaş olmalı; başkasına GIFT_NOT_FOUND) · iptal ucu YOK, iade yalnız 7 gün dolunca',
    alanlar: {
      nedir: {
        once: 'Whoever holds the invite code holds the H2O.',
        sonra: 'Design, not in the game yet: whoever holds a Jupiter Send code holds the H2O.',
      },
      nasil: {
        once: [
          'The code works like a private key.',
          'If someone else gets it, the H2O is gone.',
          'Until it’s claimed you can take it back.',
        ],
        sonra: [
          'Design, not in the game yet: the code works like a private key.',
          'Design, not in the game yet: if someone else gets it, the H2O is gone.',
          'Design, not in the game yet: until it’s claimed you can take it back.',
        ],
      },
      prototip: {
        once: 'An in-game code.',
        sonra: 'In this game the gift code is not a key: only the friend you sent it to can claim it; anyone else is told it doesn’t exist. You can’t cancel a gift; unclaimed, it comes back after 7 days.',
      },
      dengeler: {
        once: ['A leaked code can’t be undone once it’s claimed.'],
        sonra: ['Design, not in the game yet: a leaked Jupiter Send code can’t be undone once it’s claimed.'],
      },
    },
  },

  // ── ULAŞILAN SAYFALAR (plan §0.6 ⏸ M1-B4 · 1, 2026-09-28) ───────────────────────
  // sk-arcade birleşince (arcade uçları + h.34 paketi) bazı 09-26 cümleleri bayatladı —
  // o girdiler aşağıda yerinde güncellendi. Burada: bugün kurulu olan başlangıç paketi
  // ve KAYNAK İZİ balonuyla açılan, modülü kurulmamış sayfalar (AI Automation S9 L084 ·
  // L244: kurulmamış şey kurulmuş gibi gösterilmez, "henüz oyunda değil" diye yazılır).
  // Test: tests/sk/erisilen-bilgi-dogrulugu.test.ts.

  'arcade.page': {
    kod: 'M3 · S4-A (2026-09-28) + KAPSAM (2026-10-01, MAGAZA-2.0 §14.10 R3 · KARAR 22): sk-arcade/arcade-tur.rules.ts YAYIN_HAVUZLARI (22 config, 12 yayında: yalnız ilan edilen coinler — sk.config.ts arcadeCoverageMarket; SIM, hisse/şirket ve KEYS · H2O listelenmez) · arcade.service.ts havuzlariOku (live = taze tik) · S5-ⓘ: kesim.kaynak.ts kaynakTak(ARCADE_KAYNAGI) → kesim Arcade tahtasına H2O + gold öder (sk.config.ts arcadeH2OPool/arcadeGoldPool) · Ranked açık değil (RANKED_NOT_OPEN)',
    alanlar: {
      nasil: {
        once: [
          '22 pools: 1-minute rounds on BTC and SOL, 5- and 15-minute rounds on all ten markets; the six stock pools pause while the US exchange is closed.',
          'The same virtual dollar balance as Fun, Ranked and manipulation mode.',
          'Its own leaderboard pays H2O, gold, cosmetics and prestige NFTs, like every Fun module. No KEYS.',
          'Chance is part of the fun.',
        ],
        sonra: [
          'Today 12 pools: 1-minute rounds on BTC and SOL, 5- and 15-minute rounds on BTC, ETH, SOL, JUP and PAXG, which appear only as live price references. KEYS and H2O pools aren’t in the game yet, and there are no stock pools.',
          'The same virtual dollar balance as Fun and the manipulation mode.',
          'Its own leaderboard pays H2O and gold at the 00:00 UTC cutoff, like the Fun board. Design, not in the game yet: cosmetics and prestige NFTs. No KEYS.',
          'Chance is part of the fun.',
        ],
      },
      prototip: {
        once: 'In-game crowd stakes and an in-game leaderboard (400 H2O and 250 gold a day, no NFTs); live Binance prices for seven markets, labeled in-game prices for SpaceX, KEYS and H2O.',
        sonra: 'On the game server: 12 pools on Binance markets, each on its own clock, shared by every player; a pool whose live price isn’t flowing shows OFFLINE and takes no entries. The Arcade board ranks today’s real profit, and the daily cutoff pays its top 100 in H2O and gold.',
      },
      // TR denetimi (2026-10-02, sk-tr-onay2): "More than twenty" tasarım tablosunun 22 havuzuydu;
      // yayında YAYIN_HAVUZLARI = 12 (arcade-kapsam K1). Sayı nasil[0] ve prototip ile aynı.
      dengeler: {
        once: [
          'More than twenty pools are open at once, and with the first release’s few players most of them stay shallow.',
          'With no money barrier, many accounts can farm the Arcade’s H2O.',
          'Jupiter’s license bans promoting gambling; written approval is sought before the closed beta.',
        ],
        sonra: [
          '12 pools are open at once, and with the first release’s few players most of them stay shallow.',
          'With no money barrier, many accounts can farm the Arcade’s H2O.',
          'Jupiter’s license bans promoting gambling; written approval is sought before the closed beta.',
        ],
      },
    },
  },

  'arcade.stocks': {
    // KAPSAM (2026-10-01): feragat "BTC, ETH, SOL, JUP and PAXG appear only as live price
    // references" der; hukuki metne dokunulmaz, ürün ona uyar (MAGAZA-2.0 §14.9 bulgu 1 ·
    // §14.10 R3 · DERSLER KARAR 22). Sayfa yerinde kalır (eksiltme yasak), eksik parçayı
    // adıyla söyler (KARAR 24 c); şirket adı yok. `urun` satırı `kapsam.mjs`te.
    kod: 'KAPSAM (2026-10-01): sk.config.ts arcadeCoverageMarket — AAPL · NVDA · SPCX kapsam dışı, fiyat akışı olsa bile yayına çıkmaz; tasarım tablosu ve us-market.rules.ts usMarketOpen kural olarak yerinde (eksiltme yasak)',
    alanlar: {
      nedir: {
        once: 'Apple, NVIDIA and SpaceX rounds run only while the US exchange is open.',
        sonra: 'Not in the game: the Arcade has no stock pools; it lists only coins the game shows as live price references.',
      },
      nasil: {
        once: [
          'Weekdays 9:30 to 16:00 New York time: 13:30 to 20:00 UTC in US summer time, 14:30 to 21:00 UTC in winter.',
          'A round opens only if the exchange is open from its lock to its close.',
          'No stock rounds outside those hours or on weekends.',
        ],
        sonra: [
          'The listed coins are BTC, ETH, SOL, JUP and PAXG.',
          'They trade around the clock, so no round waits for an exchange to open.',
          'Design, not in the game: stock rounds that would open only in US exchange hours.',
        ],
      },
      prototip: {
        once: 'New York time from the time zone database; exchange holidays aren’t modeled; the presenter can open the exchange.',
        sonra: 'The game server lists no stock pool, whatever price feed exists; the list grows only when the game declares a new coin.',
      },
      dengeler: {
        once: ['Token prices of gold and stocks can drift from the real asset.'],
        sonra: ['PAXG’s price can drift from the metal it stands for.'],
      },
    },
  },

  'arcade.running': {
    kod: 'M3 · S4-A: arcade.service.ts girisDurumu LOCKED (lockPrice + price okuma anının) · sk:arcade WS yayını',
    alanlar: {
      nasil: {
        once: [
          'The moving line is the live price; the flat line is the lock price.',
          '“UP is ahead” means the price is above the lock right now; the result is fixed only at the close.',
          'You can’t enter or leave a running round: stakes went in before the lock.',
          'The lock price shows once this page has seen the lock, or when you are in the round.',
        ],
        sonra: [
          'The moving line is the live price; the flat line is the lock price.',
          '“UP is ahead” means the price is above the lock right now; the result is fixed only at the close.',
          'You can’t enter or leave a running round: stakes went in before the lock.',
          'The lock price shows once the game server has locked the round.',
        ],
      },
      prototip: {
        once: 'Lock and close prices come from this browser’s price feed; the chart keeps the last 90 seconds.',
        sonra: 'Lock and close prices are read on the game server at the lock and the close; while the round runs, your entry shows the lock price and the live price.',
      },
    },
  },

  'arcade.feed': {
    kod: 'canlı giriş akışı ucu YOK (S4-A: pools kartı gerçek toplamları verir)',
    alanlar: {
      nedir: {
        once: 'Other players entering the next round, as it happens.',
        sonra: 'Design, not in the game yet: other players entering the next round, as it happens.',
      },
      prototip: {
        once: 'In-game entries, a new line every 1.4 seconds; they aren’t tied to the pool totals.',
        sonra: 'The live entry feed isn’t in the game yet; the pool bar shows the real totals from the game server.',
      },
    },
  },

  'arcade.history': {
    kod: 'M3 · S4-A: GET /sk/arcade/entries (keyset, 20/sayfa, en çok 50) · girislerim winsInARow (son uzlaşmış girişlerden geriye)',
    alanlar: {
      prototip: {
        once: 'The last 12 of up to 50 entries kept in this browser.',
        sonra: 'Your entries from the game server, newest first, 20 a page; “wins in a row” counts back from your latest settled round.',
      },
    },
  },

  'arcade.thin': {
    kod: 'KAPSAM (2026-10-01): KEYS · H2O ilan edilen coin değil, canlı akışları da yok → yayında değil (sk.config.ts arcadeCoverageMarket; h.42) · SPCX hisse/şirket piyasası, kapsam dışı',
    alanlar: {
      nedir: {
        once: 'KEYS, H2O and SpaceX trade in thin pools.',
        sonra: 'Design, not in the game yet: KEYS and H2O trade in thin pools.',
      },
      prototip: {
        once: 'In-game prices, labeled IN-GAME.',
        sonra: 'These pools aren’t in the game yet: KEYS and H2O have no live price, and the Arcade lists only coins the game declares as live price references.',
      },
    },
  },

  'arcade.streak': {
    kod: 'M3 · S4-A: GET /sk/arcade/results?pool= (yalnız gerçek uzlaşmış/VOID turlar) · arcade.rules.ts streakOf (VOID sayılmaz)',
    alanlar: {
      prototip: {
        once: 'Binance candles for markets Binance serves; in-game history otherwise.',
        sonra: 'The game server’s own settled rounds: only rounds real players entered count, and a void round counts for nothing.',
      },
    },
  },

  'arcade.board': {
    kod: 'GET /sk/arcade/board?window=today (UTC günü, SkArcadeEntry.profit toplamı, ilk 100) · S5-ⓘ: kesim.kaynak.ts ARCADE_KAYNAGI bağlı → kesim.service.ts 00:00 UTC’de ilk 100’e 1/sıra eğrisiyle H2O + gold (sk.config.ts 400/250)',
    alanlar: {
      nasil: {
        once: [
          'Resets at the daily cutoff.',
          'Pays H2O and gold on the same steep 1/rank curve; the product adds cosmetics and prestige NFTs, like every Fun module.',
          'Arcade profit never counts toward Ranked’s KEYS lanes.',
        ],
        sonra: [
          'The window is the UTC day; it starts over at the 00:00 UTC cutoff.',
          'H2O and gold on the same steep 1/rank curve, paid to the top 100 at the cutoff: 400 H2O and 250 gold a day. Design, not in the game yet: cosmetics and prestige NFTs, like every Fun module.',
          'Arcade profit never counts toward Ranked’s KEYS lanes.',
        ],
      },
      prototip: {
        once: 'In-game pools: 400 H2O and 250 gold a day to the top 100; 1,400 in-game players join as the day goes on.',
        sonra: 'On the game server: real players ranked by today’s settled profit, top 100; the daily cutoff pays them in H2O and gold.',
      },
    },
  },

  // M3-S4-B (2026-09-28): olay piyasası PARIMUTUEL kuruldu (`sk-etkinlik`,
  // yalnız crypto-line); $1'lık YES/NO sözleşmesi kurulmadı — contract tasarım kalır.
  'events.page': {
    kod: 'sk-etkinlik/etkinlik.rules.ts (ETKINLIK_MIKTARLARI 10/50/100/250 · ETKINLIK_PENCERE_MS 12 s · cizgi = cryptoMarket · bolustur = arcade settle + D1 iade) · etkinlik.service.ts (canlı fiyat yoksa kurulmaz / PRICE_OFFLINE / VOID + iade) · semboller CRYPTO_LINES (BTC, ETH, SOL)',
    alanlar: {
      nedir: {
        once: 'Jupiter Predict’s sports, economics and crypto events inside the Arcade.',
        // Blok 166 (KARAR 90): üçüncü taraf adı → rol adı (tahmin piyasası).
        sonra: 'Crypto line events inside the Arcade: will BTC, ETH or SOL finish above a line? Sports and economics events from a prediction market are a design, not in the game yet.',
      },
      nasil: {
        once: [
          'Buy YES or NO with virtual dollars.',
          'The price is the chance: a YES at 40¢ pays $1 if the event happens.',
          'The market closes with the real result from Jupiter, not with a price.',
          'In the design this comes in the update after the first release.',
        ],
        sonra: [
          'Back YES or NO with virtual dollars: $10, $50, $100 or $250.',
          'There is no price: every stake joins one pool, and the winning side splits the whole pool in proportion to what each put in, the same rule as Arcade rounds.',
          'Each line resolves with the live Binance price at its close, not with a trade.',
          'If the winning side has no stakes, the price lands exactly on the line, or the price can’t be measured, every stake comes back.',
        ],
      },
      prototip: {
        once: 'Crypto events resolve with the Binance price at the close; sports and economics events are in-game events with in-game results.',
        sonra: 'Lines for BTC, ETH and SOL are listed at 00:00 UTC, one step above the live Binance price; entries close at 12:00 UTC and each line resolves at 00:00 UTC the next day. A symbol without a live price gets no line. Sports and economics events aren’t in the game yet: they need a real result source.',
      },
      dengeler: {
        once: [
          'A 5¢ YES that hits pays 20 times the stake.',
          'The Prediction API is closed to US and South Korean IP addresses.',
        ],
        sonra: [
          'A side with few stakes pays many times the stake if it wins: $10 alone against $190 returns $200.',
          'The Prediction API is closed to US and South Korean IP addresses.',
        ],
      },
    },
  },

  'events.contract': {
    kod: 'sk-etkinlik parimutuel havuz kurulu (M3-S4-B); $1 ödeyen YES/NO sözleşmesi (events.rules.ts eventPayout) ucu YOK',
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
          'On loan for this strike only: not yours to keep, trade or reforge.',
          'After the awakening the 30-minute trial starts with separate trial keyboards: Paragon at once, Ancient at minute 10, Legendary at minute 20.',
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
          'The 30-minute trial runs on the game server’s clock: it starts when a connected account finishes the awakening, or connects after it, and only once the game server has switched the trial on for you.',
      },
    },
  },

  // ── UYANIŞA BAĞLI SAYFALAR (orkestra denetimi 2 · 4, 2026-09-26) ─────────────
  // Kural (AI Automation S9 L238 · L244): oyuncuya yalnız BUGÜN gerçek olan yazılır;
  // kurulmamış tasarım cümlesi 'Design, not in the game yet:' ile işaretlenir, silinmez
  // (dizi boyu korunur). Verilmeyen başlangıç paketi, tarayıcı, kripto cüzdan markası,
  // passkey ve 30 dk deneme iddiaları düştü.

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
          'Today: every SK·AI line you see is written by people, not by a model, and says only what is really happening (live or offline).',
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
    kod: 'wallet (p1xBalance, oyun sunucusu) · cuzdan.service.ts paketVer (h.34: bağlanınca bir kez BASLANGIC_PAKETI_DOLAR, para.rules.ts) · arcade.service.ts (stake aynı bakiyeden, MAIN havuz) · S5-ⓘ: manip.service.ts rezerv MAIN · lfk.service.ts SK_FOCUS_STAKE · mac.service.ts SK_ARENA_STAKE (1.000 $ MAIN’den, kalan geri) · Ranked açık değil (terminal.service.ts RANKED_NOT_OPEN)',
    // onay 57 D-4 (orkestra KARARI; DERSLER KARAR 52 g + 58 emsali): ⓘ başlığı ekranda göründüğü sözle — çip «SANAL $» /
    // "VIRTUAL $" → başlık rolünde "Virtual $" (landing "Live Data · Virtual $" ile aynı söz); nesir «virtual dollars» kalır.
    alanlar: {
      baslik: { once: 'Virtual dollars', sonra: 'Virtual $' },
      nedir: {
        once: 'Your virtual balance, shared by Fun, Ranked, Arcade, LFA focus sessions and the manipulation mode. PvP Arena matches use their own equal $1,000.',
        sonra: 'Your virtual balance, shared by every mode that trades: Fun, Arcade rounds, the manipulation mode, LFA focus sessions and PvP Arena matches today; a session or a match takes its $1,000 from it and returns what’s left. Design, not in the game yet: Ranked trading.',
      },
      nasil: {
        once: [
          'It accumulates. There is no daily reset.',
          'If it reaches zero you refill it with gold, and modules can farm it too.',
          'Idle virtual dollars earn no interest.',
        ],
        sonra: [
          'It accumulates. There is no daily reset.',
          'If it reaches zero, refilling it with gold isn’t in the game yet.',
          'Idle virtual dollars earn no interest.',
        ],
      },
      prototip: {
        once: 'Stored in this browser. Starter pack: $10,000 (in-game value). Refilling it with gold is not built yet.',
        sonra: 'Balance on the game server. Connecting your account with Apple or Google adds a one-time $10,000; refilling it with gold isn’t in the game yet.',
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
          'Assigned by the game server when your account is created, guest or not.',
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
          'A position is liquidated when the price crosses its liquidation price: entry × (1 - (1 ÷ leverage - 0.2%)) for a long, entry × (1 + (1 ÷ leverage - 0.2%)) for a short.',
          'The header adds up the size liquidated on each side over the last 10 minutes.',
          'Everyone sees the same flow, so it is information, not an edge.',
        ],
        sonra: [
          'Positions of $1,000 or more on BTC, ETH, SOL and JUP: a tenth of the biggest position a new player can open today (the $10,000 starter pack at 1x). Each row shows market, side, leverage and a size band, never a name or an account.',
          'A position is liquidated when the price crosses its liquidation price: entry × (1 - (1 ÷ leverage - 0.2%)) for a long, entry × (1 + (1 ÷ leverage - 0.2%)) for a short.',
          'The header adds up the size of every position liquidated on each side over the last 10 minutes, big or small.',
          'Everyone sees the same flow, so it is information, not an edge. A big liquidation also appears in world chat as a system line.',
        ],
      },
      prototip: {
        once: 'IN-GAME DATA: positions and wallet addresses are generated; they liquidate against live Binance prices.',
        sonra: 'Only real players’ positions, from the game server; nothing is invented and no wallet address is shown. When no one holds a big position, the panel says so and shows no numbers.',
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
        sonra: 'Figures come only from the game server’s ledger; nothing is invented and no address is shown. Today is still filling in; a day is written once it closes at 00:00 UTC.',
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
    kod: 'M3-MIMARI-NOTU §5.7 · §9 D9: buyback / USDC rezerv / mint adresleri Faz 3 — oyunda yok, ekranda çizilmez (AI Automation S9 L084 · L244) · T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen)',
    alanlar: {
      nedir: {
        once: 'The game’s own stock of KEYS for sale.',
        sonra: 'Design, not in the game yet: The game’s own stock of KEYS for sale.',
      },
      prototip: {
        once: 'In-game figure.',
        sonra: 'Not in this game yet: no figure is shown.',
      },
      nasil: {
        once: [
          'Filled by KEYS bought back at 1 USDC, KEYS spent on forging, Satoshi’s Keyboard, its daily shield and KEYS packs, plus marketplace commissions and fees taken in key.',
          'The 85% sell-back on KEYS packs is paid from this stock, so no KEYS leave the treasury.',
          'The company sells at a price it sets; there is no fixed price.',
          'The company’s sell orders wait in the same queue as players’ orders.',
        ],
        sonra: [
          'Filled by KEYS bought back at 1 USDC, KEYS spent on reforging, Satoshi’s Keyboard, its daily shield and KEYS packs, plus Marketplace commissions and fees taken in key.',
          'The 85% sell-back on KEYS packs is paid from this stock, so no KEYS leave the treasury.',
          'The company sells at a price it sets; there is no fixed price.',
          'The company’s sell orders wait in the same queue as players’ orders.',
        ],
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
      // Blok 166 (KARAR 90): ⓘ gövdesinde üçüncü taraf adı yok; karşılaştırma sayısı kalır, ad rol
      // adına döner (adın evi KAYNAK İZİ kaydı). Yalnız bu satır; öteki satırlar prototip metni.
      nasil: {
        once: [
          'Trades run through the Jupiter Plugin embedded in the game, with the wallet you already connected.',
          'The game’s referral fee is between 50 and 255 basis points; Jupiter keeps 20% of it.',
          'It is new revenue for the buyback budget.',
        ],
        sonra: [
          'Trades run through the Jupiter Plugin embedded in the game, with the wallet you already connected.',
          'The game’s referral fee is between 50 and 255 basis points; the swap router keeps 20% of it.',
          'It is new revenue for the buyback budget.',
        ],
      },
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
    kod: 'M3-MIMARI-NOTU §5.7 · §9 D9: buyback / USDC rezerv / mint adresleri Faz 3 — oyunda yok, ekranda çizilmez (AI Automation S9 L084 · L244) · T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen)',
    alanlar: {
      nedir: {
        once: 'KEYS that players locked to vote.',
        sonra: 'Design, not in the game yet: KEYS that players locked to vote.',
      },
      prototip: {
        once: 'In-game figure.',
        sonra: 'Not in this game yet: no figure is shown.',
      },
      nasil: {
        once: [
          'The vote unit is KEYS: a keyboard weighs the KEYS spent forging it, plus locked KEYS one to one.',
          'Locked KEYS return when the vote ends; no early exit.',
          'The company does not vote: a public pledge the code can’t enforce, though every transfer and vote is on-chain.',
        ],
        sonra: [
          'The vote unit is KEYS: a keyboard weighs the KEYS spent reforging it, plus locked KEYS one to one.',
          'Locked KEYS return when the vote ends; no early exit.',
          'The company does not vote: a public pledge the code can’t enforce, though every transfer and vote is on-chain.',
        ],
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

  'arcade.round': {
    kod: 'sk-arcade/arcade-tur.rules.ts (YAYIN_HAVUZLARI · cagriTuru havuz başına saat hizalı · ARCADE_CAGRI_MS 12 s · ARCADE_GIRIS_GOLD 1 · ARCADE_MIKTARLAR 10/50/100/500) · arcade.service.ts (paylaşılan tur, yalnız gerçek girişler, lockAt/closeAt anının fiyatı piyasanın tikinden, VOID → stake + gold iade, kilitte recordActivity EXECUTE) · M3 · S4-A (2026-09-28)',
    alanlar: {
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
          'Rounds run on the clock, shared by every player: one-minute rounds on BTC and SOL, 5- and 15-minute rounds on every listed market, as on Jupiter.',
          'Entry: 1 gold. Stake: $10, $50, $100 or $500 of virtual dollars from your shared balance; if either one is short, nothing is taken.',
          'The countdown and the odds moving as real players enter are the thrill.',
        ],
      },
      prototip: {
        once: 'Binance prices where the stream answers; SpaceX, KEYS and H2O, and any stream that doesn’t answer, run on a labeled in-game price.',
        sonra: 'Rounds run on the game server with the market’s live price read at the lock and at the close. If either price can’t be read, the round is void and your stake and gold come back. An entry keeps your Daily Streak when its round locks.',
      },
    },
  },

  'arcade.pool': {
    kod: 'sk-arcade/arcade-tur.rules.ts havuzlar (yalnız gerçek girişler) · uzlas = arcade.rules.ts settle + D1 (kazanan havuz boşsa bahis kurulmamıştır: stake iade, gold kalır — M3 §9 D1) · payoutMultiple (ücret yok; eşit fiyat → iade) · arcade.service.ts turuKilitle (havuz kilitte donar, multiple son havuzdan)',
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
          'The losers’ stakes go to the winners in proportion to what they put in. If no one picked the winning side, no bet was made: every stake comes back, and the gold entry stays spent.',
          'Payout multiple = whole pool ÷ your side’s pool, stake included.',
          'When the smaller side wins, it’s a jackpot.',
          'If the close equals the lock price, everyone gets their stake back.',
          // Blok 166 (KARAR 90): üçüncü taraf adı → rol adı (tahmin piyasası); karşılaştırma sayısı kalır.
          // Blok 206 (TR onay 4 §F F1, KARAR 10): ücret TEK bir piyasanındır, çoğul genelleme yok.
          'No fee comes out of winnings (a real prediction market takes 1%; this game takes none).',
        ],
      },
      prototip: {
        once: 'In-game crowd stakes grow and swing until the lock, then freeze. Deeper markets and longer rounds draw bigger crowds.',
        sonra: 'Only real players’ stakes, pooled on the game server: no crowd is added, and a side no one picked shows 0. The pool freezes at the lock and every multiple is written from it.',
      },
    },
  },
  // ── M3-C · sk-piyasa (2026-09-28): manipülasyon + launchpad KURULDU — gerçek oyuncu piyasası.
  // Kurgusal piyasa yapıcı, sKEYS kopyaları, kalabalık, sniper botu ve rug paniği metinden çıkar (plan §0.3
  // 2026-09-21 KARAR · h.42 · M3-MIMARI-NOTU §9 D4–D5; kaynak izi EKT800A0 · EP9TJWWG). Test:
  // tests/sk/piyasa-bilgi-dogrulugu.test.ts. TR eşi info-tr/{manip,launch}.icerik.tr.json elle, aynı anlam.
  "manip.page": {
    kod: "piyasa.service.ts / manip.service.ts (M3-C): enstrüman = SkTokenLaunch (ACTIVE/GRADUATED/RUGGED); defter = SkManipOrder OPEN gerçek emirler, eslestir() maker fiyatı, self-trade yok; pozisyon 1,0x (K3), likidasyon egriIslemi sonrası aynı transaction; SHORT_NOT_AVAILABLE; balina = SkManipImpact en büyük 5 / 30 dk; board = SkManipRealized günlük toplam; ad servis edilmez",
    alanlar: {
      "nedir": {
            "once": "A Fun module with the game’s own in-game order book, where orders really move the price and manipulation is done with game money.",
            "sonra": "A Fun module where real players trade the virtual tokens other real players launched: a real limit order book and a bonding curve, and only real orders move the price."
      },
      "nasil": {
            "once": [
                  "Virtual copies of gold, H2O, KEYS, key, keyboard NFTs and cosmetics trade here with virtual dollars.",
                  "No real token or NFT changes hands, and the live-data modes aren’t touched.",
                  "Everyone trades in one in-game market. Prices never reset: each day continues from the last close, so a long-running virtual economy forms.",
                  "The same virtual dollar balance as Fun and Ranked. A position costs 1 gold per 1x and no H2O.",
                  "Virtual token launches on Jupiter Studio’s bonding-curve rules are part of the mode."
            ],
            "sonra": [
                  "Instruments are the virtual tokens launched by real players in this game; nothing else trades here.",
                  "No real token or NFT changes hands, and the live-data modes aren’t touched.",
                  "Everyone trades in the same market. There is no house market maker: if nobody has placed an order, the book is empty and says so.",
                  "The same virtual dollar balance as Fun and Ranked. A position costs 1 gold per 1x and no H2O.",
                  "Virtual token launches on Jupiter Studio’s bonding-curve rules are part of the mode."
            ]
      },
      "prototip": {
            "once": "The crowd, its market makers and its whales are generated in-game from the world seed.",
            "sonra": "Game server, real players only: the order book holds real limit orders, the tape shows real trades, whale alarms are the biggest real trades. No invented crowd, market maker or whale."
      }
},
  },
  "manip.copies": {
    kod: "piyasa.service.ts / manip.service.ts (M3-C): enstrüman = SkTokenLaunch (ACTIVE/GRADUATED/RUGGED); defter = SkManipOrder OPEN gerçek emirler, eslestir() maker fiyatı, self-trade yok; pozisyon 1,0x (K3), likidasyon egriIslemi sonrası aynı transaction; SHORT_NOT_AVAILABLE; balina = SkManipImpact en büyük 5 / 30 dk; board = SkManipRealized günlük toplam; ad servis edilmez",
    alanlar: {
      "baslik": {
            "once": "Virtual copies",
            "sonra": "Instruments"
      },
      "nedir": {
            "once": "In-game instruments named after the game’s items. A virtual copy is never the item itself.",
            "sonra": "What trades in manipulation mode: the virtual tokens real players launched. There are no virtual copies of gold, H2O, KEYS or keyboards."
      },
      "nasil": {
            "once": [
                  "Tickers start with s: sKEYS is not KEYS, and sPAL is not a Primal Ancient Legendary keyboard.",
                  "Buying sKEYS doesn’t touch your KEYS balance, and selling sPAL doesn’t touch your keyboards.",
                  "Keyboard and cosmetic instruments trade an in-game floor price.",
                  "1 virtual KEYS = 100,000,000 virtual key, like the real unit."
            ],
            "sonra": [
                  "sKEYS, sH2O, sGOLD, sPAL and the other virtual copies are not in the game: the decision is real players’ markets only, no house-priced instruments.",
                  "Buying a launch token never touches your KEYS, gold, H2O or keyboards.",
                  "A token’s price comes from its bonding curve and from real players’ limit orders, nothing else.",
                  "Expired tokens (6 hours without a trade) leave the instrument list; rugged and graduated ones stay."
            ]
      },
      "prototip": {
            "once": "In-game start prices: sKEYS $1.04, sH2O $0.10, 100 virtual gold $1, sPARAGON $120, sPAL $14,000, sRELIC $45. The crowd’s valuation swings in a band around them (sKEYS about -15% to +17%, sRELIC about -32% to +46%), with fading pushes on top.",
            "sonra": "Game server: the instrument list is exactly the launches that are ACTIVE, GRADUATED or RUGGED. Empty when nobody has launched anything."
      },
      "dengeler": {
            "once": [
                  "An in-game price can say an item is worth far more or far less than it is."
            ],
            "sonra": [
                  "A thin token’s price can move far on one real order."
            ]
      }
},
  },
  "manip.market": {
    kod: "piyasa.service.ts / manip.service.ts (M3-C): enstrüman = SkTokenLaunch (ACTIVE/GRADUATED/RUGGED); defter = SkManipOrder OPEN gerçek emirler, eslestir() maker fiyatı, self-trade yok; pozisyon 1,0x (K3), likidasyon egriIslemi sonrası aynı transaction; SHORT_NOT_AVAILABLE; balina = SkManipImpact en büyük 5 / 30 dk; board = SkManipRealized günlük toplam; ad servis edilmez",
    alanlar: {
      "nedir": {
            "once": "Every player trades against the same in-game prices, day after day.",
            "sonra": "Every player trades the same real books and curves, day after day."
      },
      "nasil": {
            "once": [
                  "No daily reopen and no reset to a real price: every moment continues the last.",
                  "The cutoff resets nothing: a push is still in the price after midnight until market makers pull it back.",
                  "Market makers slowly pull a pushed price back toward the crowd’s own valuation.",
                  "Candles are one minute long; the chart covers the last two hours."
            ],
            "sonra": [
                  "No daily reopen and no reset: a token’s curve and book carry on from the last real trade.",
                  "The cutoff resets nothing: open orders stay on the book until filled or cancelled.",
                  "No market maker pulls a price back. Only another real trade moves it.",
                  "Candles are one minute long, built from real trades; the chart covers the last 240 minutes of trading."
            ]
      },
      "prototip": {
            "once": "A slow crowd valuation plus every push. Yours, the whales’ and the crowd’s answers fade with a half-life of 4 to 20 minutes by instrument, the crowd’s own pumps and dumps with 6 to 30; all are gone within 4 hours.",
            "sonra": "Game server: prices are recomputed from every real trade in order (the replay), so a restart shows the same curve. No push fades on a timer; nothing moves while nobody trades."
      }
},
  },
  "manip.book": {
    kod: "piyasa.service.ts / manip.service.ts (M3-C): enstrüman = SkTokenLaunch (ACTIVE/GRADUATED/RUGGED); defter = SkManipOrder OPEN gerçek emirler, eslestir() maker fiyatı, self-trade yok; pozisyon 1,0x (K3), likidasyon egriIslemi sonrası aynı transaction; SHORT_NOT_AVAILABLE; balina = SkManipImpact en büyük 5 / 30 dk; board = SkManipRealized günlük toplam; ad servis edilmez",
    alanlar: {
      "nedir": {
            "once": "Resting orders on both sides of the price. A market order eats them level by level.",
            "sonra": "Real players’ resting limit orders on both sides. A new order fills against them at their prices, best first."
      },
      "nasil": {
            "once": [
                  "The deeper your order goes, the worse your average fill.",
                  "The price moves to the last level you touched: that is your impact.",
                  "Past the book’s 12 levels (8 are shown) it keeps thinning; past a 50x move up or a 98% move down it runs out.",
                  "Thin instruments such as relics and Paragon floors move with small orders; sKEYS needs deep pockets.",
                  "No trading fee (in-game rule): the spread and your own impact are the cost."
            ],
            "sonra": [
                  "A BUY order reserves price × size in virtual dollars; a SELL order sets the tokens aside from your bag.",
                  "Fills happen at the resting order’s price, first by price, then by time. Your order never fills against your own.",
                  "What isn’t filled rests on the book until you cancel it; cancelling returns the reserve or the tokens.",
                  "No depth is invented: if nobody has placed an order, both sides are empty. Eight levels are shown.",
                  "No trading fee on the book (in-game rule): the spread and your own impact are the cost."
            ]
      },
      "prototip": {
            "once": "In-game market-maker depth per instrument; level sizes breathe every second.",
            "sonra": "Game server matching engine on real orders only; every order and fill is recorded with the price before and after (the impact record)."
      },
      "dengeler": {
            "once": [
                  "Whoever brings the most leverage moves the price the most."
            ],
            "sonra": [
                  "Whoever brings the most virtual dollars moves a thin book the most."
            ]
      }
},
  },
  "manip.position": {
    kod: "piyasa.service.ts / manip.service.ts (M3-C): enstrüman = SkTokenLaunch (ACTIVE/GRADUATED/RUGGED); defter = SkManipOrder OPEN gerçek emirler, eslestir() maker fiyatı, self-trade yok; pozisyon kaldıracı kuşanılmış klavyeden (KARAR 75 b; kusanilmisKlavye → klavyeKaldiraci, klavye yoksa 1,0x), ödeme closePayoutP1x, deneme bitişi manip.deneme trial-ended, taht kaybı manip.deneme legend-lost, likidasyon egriIslemi sonrası aynı transaction; SHORT_NOT_AVAILABLE; balina = SkManipImpact en büyük 5 / 30 dk; board = SkManipRealized günlük toplam; ad servis edilmez",
    alanlar: {
      "nedir": {
            "once": "Long or short a virtual copy with your equipped keyboard’s leverage.",
            "sonra": "A long position on a launch token: your margin buys tokens on the curve, held apart from your bag until you close."
      },
      "nasil": {
            "once": [
                  "Cost: 1 gold per 1x of leverage and no H2O. A 5.0x keyboard pays 5 gold a position.",
                  "Margin comes from the shared virtual dollar balance; size = margin × leverage.",
                  "Opening and closing both walk the book, so a big position moves the price twice.",
                  "Liquidation when the loss reaches 90% of the margin (in-game value): the margin is lost and the forced close hits the book.",
                  "Trial keyboards count here, like in every Fun module; their positions close when the trial ends."
            ],
            "sonra": [
                  "Cost: 1 gold per 1x of leverage, rounded up, and no H2O. The leverage comes from the keyboard you have equipped, the same rule as the terminal; with no keyboard equipped it is 1.0x (Standard), so 1 gold. Trial keyboards count too: a position opened with one closes when the trial ends, selling on the curve at that moment. Satoshi’s Keyboard follows the same rule: when the next keeper takes it, a position opened with it closes, selling on the curve.",
                  "Margin comes from the shared virtual dollar balance: $100, $500, $1,000 or $5,000; size = margin × leverage. Only the margin leaves your balance; the rest of the size is lent and paid back out of the sale when you close.",
                  "Opening buys on the curve and closing sells on it, so a big position moves the price twice — and pays the curve fee both ways.",
                  "Liquidation when the curve price crosses the point where 90% of the margin is lost: the forced sale hits the curve in the same transaction as the trade that pushed it there.",
                  "Short needs a lender of tokens; there is none in the game yet, so short is refused (SHORT_NOT_AVAILABLE). One open position per token."
            ]
      },
      "prototip": {
            "once": "Liquidations checked four times a second against the in-game price.",
            "sonra": "Game server: liquidations are checked on every real trade in that token, not on a timer; nothing moves while nobody trades."
      },
      "dengeler": {
            "once": [
                  "A 50x keyboard can push a thin book far enough to liquidate everyone on the other side."
            ],
            "sonra": [
                  "A creator dumping a big launch bag can crash the curve far enough to liquidate every long on it."
            ]
      }
},
  },
  "manip.whale": {
    kod: "piyasa.service.ts / manip.service.ts (M3-C): enstrüman = SkTokenLaunch (ACTIVE/GRADUATED/RUGGED); defter = SkManipOrder OPEN gerçek emirler, eslestir() maker fiyatı, self-trade yok; pozisyon 1,0x (K3), likidasyon egriIslemi sonrası aynı transaction; SHORT_NOT_AVAILABLE; balina = SkManipImpact en büyük 5 / 30 dk; board = SkManipRealized günlük toplam; ad servis edilmez",
    alanlar: {
      "nedir": {
            "once": "Big players in the in-game crowd push prices hard.",
            "sonra": "The biggest real trades of the last 30 minutes on a token."
      },
      "nasil": {
            "once": [
                  "A whale hits the book at once; a crowd pump or dump builds over one to three minutes, and the crowd’s answer to your push over 20 to 60 seconds.",
                  "Every push fades as market makers step back in.",
                  "When you push hard, the crowd may chase you, or sell into you.",
                  "The alarm shows up to five whales, pumps and dumps from the last 30 seconds, never your own orders. A whale in an instrument you hold also sounds on other screens."
            ],
            "sonra": [
                  "Every real trade that moves the price is recorded with its size and the price before and after.",
                  "The alarm lists up to five of the largest, newest first on ties, without names.",
                  "No pump, dump or whale is invented: if nobody traded big, the list is empty.",
                  "Your own big trades appear too — the record is the same for everyone."
            ]
      },
      "prototip": {
            "once": "In-game crowd: at most one big push per instrument every five minutes, decided by the world seed.",
            "sonra": "Game server: ranked from the real impact records; no threshold is invented."
      }
},
  },
  "manip.records": {
    kod: "piyasa.service.ts / manip.service.ts (M3-C): enstrüman = SkTokenLaunch (ACTIVE/GRADUATED/RUGGED); defter = SkManipOrder OPEN gerçek emirler, eslestir() maker fiyatı, self-trade yok; pozisyon 1,0x (K3), likidasyon egriIslemi sonrası aynı transaction; SHORT_NOT_AVAILABLE; balina = SkManipImpact en büyük 5 / 30 dk; board = SkManipRealized günlük toplam; ad servis edilmez",
    alanlar: {
      "nedir": {
            "once": "Every order and every match in the in-game market becomes public after each daily cutoff.",
            "sonra": "Design, not in the game yet: every order and fill opening with names after each daily cutoff. Today the tape is anonymous, always."
      },
      "nasil": {
            "once": [
                  "During the day the tape shows prices and sizes, not names.",
                  "After the cutoff anyone can see who pushed what, and recompute the board.",
                  "Coordinated pumps, rugs and profit transfers leave a trail."
            ],
            "sonra": [
                  "During the day the tape shows prices and sizes, not names.",
                  "Design, not in the game yet: after the cutoff anyone can see who pushed what, and recompute the board.",
                  "Design, not in the game yet: coordinated pumps, rugs and profit transfers leave a public trail. Today every impact is recorded on the server, unpublished."
            ]
      },
      "prototip": {
            "once": "Your own orders, plus the in-game crowd’s five biggest pushes of the previous day with names. Token trades name only you and the creator; other names and launch-bag sales don’t open in this prototype.",
            "sonra": "Game server records every order, fill and impact with the account behind it; only the anonymous tape is served. Opening names after the cutoff isn’t in the game yet."
      }
},
  },
  "manip.board": {
    kod: "piyasa.service.ts / manip.service.ts (M3-C): enstrüman = SkTokenLaunch (ACTIVE/GRADUATED/RUGGED); defter = SkManipOrder OPEN gerçek emirler, eslestir() maker fiyatı, self-trade yok; pozisyon 1,0x (K3), likidasyon egriIslemi sonrası aynı transaction; SHORT_NOT_AVAILABLE; balina = SkManipImpact en büyük 5 / 30 dk; board = SkManipRealized günlük toplam; ad servis edilmez",
    alanlar: {
      "nedir": {
            "once": "Today’s in-game profit as a percent of your account at the start of the day.",
            "sonra": "Today’s realized profit or loss in virtual dollars, from real trades only."
      },
      "nasil": {
            "once": [
                  "Counts closed positions, sold tokens, sold launch bags and claimed creator fees.",
                  "Resets at the daily cutoff.",
                  "Pays H2O and gold on the 1/rank curve, plus cosmetics and prestige NFTs, like every Fun module. No KEYS.",
                  "It never counts toward Ranked’s KEYS lanes."
            ],
            "sonra": [
                  "Counts closed positions, liquidations, tokens sold on the curve or the book, and claimed creator fees.",
                  "Resets at midnight UTC; the day’s rows are ranked by realized virtual dollars.",
                  "Design, not in the game yet: paying H2O and gold on the 1/rank curve, plus cosmetics and prestige NFTs, like every Fun module. No KEYS.",
                  "It never counts toward Ranked’s KEYS lanes."
            ]
      },
      "prototip": {
            "once": "In-game pools: 400 H2O and 250 gold a day to the top 100, as pool ÷ (H100 × rank); no cosmetics or prestige NFTs yet; in-game players.",
            "sonra": "Game server: the board is the sum of each account’s realized entries for the day; empty when nobody realized anything. Rewards aren’t paid from it yet (the cutoff lane arrives with the boards module)."
      }
},
  },
  "launch.page": {
    kod: "piyasa.service.ts (M3-C): lansmanYap (20 gold, devBuys, vestPcts, AD_EN_COK 24, tickerGecerli), egriIslemi (feeBpsAt, kurucu payı creatorShare), ACTIVE_MS 6 sa → EXPIRED (alım yok, satış açık), RUG_DROP 0.8 gerçek olay, ucretTalepEt günde bir; kalabalık/sniper/panik yok",
    alanlar: {
      "nasil": {
            "once": [
                  "Pick a name and a ticker, an optional dev buy, anti-sniper protection and vesting.",
                  "Buys push the price up the curve; at a set size the token graduates to a pool.",
                  "The creator earns half of the trading fees, before and after graduation.",
                  "Pump, sniper and rug dynamics, learned without minting a real token.",
                  "Launch fee: 20 gold (in-game value). Tickers of real tokens and of the game’s tokens are taken."
            ],
            "sonra": [
                  "Pick a name (up to 24 characters) and a ticker (2–8 letters and digits), an optional dev buy ($0, $250, $1,000 or $5,000), anti-sniper protection and vesting (0–80%).",
                  "Buys push the price up the curve; at a set size the token graduates to a pool.",
                  "The creator earns half of the trading fees, before and after graduation.",
                  "Pump, sniper and rug dynamics, learned without minting a real token — against real players only.",
                  "Launch fee: 20 gold (in-game value). Tickers of real tokens and of the game’s tokens are taken."
            ]
      },
      "prototip": {
            "once": "The in-game crowd launches a token every six minutes; snipers, whales, graduations and rugs are in-game.",
            "sonra": "Game server, real players only: nobody launches for you, nobody buys for you. A token with no trade for 6 hours expires: no new buys, selling back stays open."
      }
},
  },
  "launch.feed": {
    kod: "piyasa.service.ts (M3-C): lansmanYap (20 gold, devBuys, vestPcts, AD_EN_COK 24, tickerGecerli), egriIslemi (feeBpsAt, kurucu payı creatorShare), ACTIVE_MS 6 sa → EXPIRED (alım yok, satış açık), RUG_DROP 0.8 gerçek olay, ucretTalepEt günde bir; kalabalık/sniper/panik yok",
    alanlar: {
      "prototip": {
            "once": "The in-game crowd launches a token every six minutes from the world seed; your own launches are added on top.",
            "sonra": "Game server: exactly the launches of the last 90 minutes plus your own; empty when nobody launched."
      }
},
  },
  "launch.status": {
    kod: "piyasa.service.ts (M3-C): lansmanYap (20 gold, devBuys, vestPcts, AD_EN_COK 24, tickerGecerli), egriIslemi (feeBpsAt, kurucu payı creatorShare), ACTIVE_MS 6 sa → EXPIRED (alım yok, satış açık), RUG_DROP 0.8 gerçek olay, ucretTalepEt günde bir; kalabalık/sniper/panik yok",
    alanlar: {
      "nasil": {
            "once": [
                  "NEW: launched less than 2 minutes ago.",
                  "PUMPING or DUMPING: up or down more than 15% over the last 5 minutes.",
                  "ON THE CURVE: still selling on the bonding curve without a big move.",
                  "GRADUATED: filled its curve and trades on the pool. RUGGED: the creator sold the launch bag into the crowd; it overrides every other status.",
                  "Holders count the accounts that bought and still hold."
            ],
            "sonra": [
                  "NEW: launched less than 2 minutes ago.",
                  "PUMPING or DUMPING: up or down more than 15% over the last 5 minutes.",
                  "ON THE CURVE: still selling on the bonding curve without a big move. EXPIRED: no trade for 6 hours; buying closed, selling back open.",
                  "GRADUATED: filled its curve and trades on the pool. RUGGED: the creator sold the launch bag into the crowd; it overrides every other status.",
                  "Holders count the accounts that bought and still hold."
            ]
      },
      "prototip": {
            "once": "Status comes from the token’s candles. Holders is an in-game count: most crowd buys add one, bigger crowd sales remove one.",
            "sonra": "Status comes from the real candles; holders are real accounts with tokens in their bag."
      }
},
  },
  "launch.bags": {
    kod: "piyasa.service.ts (M3-C): lansmanYap (20 gold, devBuys, vestPcts, AD_EN_COK 24, tickerGecerli), egriIslemi (feeBpsAt, kurucu payı creatorShare), ACTIVE_MS 6 sa → EXPIRED (alım yok, satış açık), RUG_DROP 0.8 gerçek olay, ucretTalepEt günde bir; kalabalık/sniper/panik yok",
    alanlar: {
      "prototip": {
            "once": "Kept in this browser; each token replays from its launch to price your bag.",
            "sonra": "Game server: your bag is a record per token; its value if sold now is priced by replaying the real trades onto the curve."
      }
},
  },
  "launch.curve": {
    kod: "piyasa.service.ts (M3-C): lansmanYap (20 gold, devBuys, vestPcts, AD_EN_COK 24, tickerGecerli), egriIslemi (feeBpsAt, kurucu payı creatorShare), ACTIVE_MS 6 sa → EXPIRED (alım yok, satış açık), RUG_DROP 0.8 gerçek olay, ucretTalepEt günde bir; kalabalık/sniper/panik yok",
    alanlar: {
      "prototip": {
            "once": "The same math in your browser.",
            "sonra": "Game server: the same math, replayed from every real trade in order."
      }
},
  },
  "launch.graduation": {
    kod: "piyasa.service.ts (M3-C): lansmanYap (20 gold, devBuys, vestPcts, AD_EN_COK 24, tickerGecerli), egriIslemi (feeBpsAt, kurucu payı creatorShare), ACTIVE_MS 6 sa → EXPIRED (alım yok, satış açık), RUG_DROP 0.8 gerçek olay, ucretTalepEt günde bir; kalabalık/sniper/panik yok",
    alanlar: {
      "prototip": {
            "once": "In-game pool.",
            "sonra": "Game server: after graduation the same constant-product math continues on the pool’s reserves; no separate pool exists."
      }
},
  },
  "launch.fees": {
    kod: "piyasa.service.ts (M3-C): lansmanYap (20 gold, devBuys, vestPcts, AD_EN_COK 24, tickerGecerli), egriIslemi (feeBpsAt, kurucu payı creatorShare), ACTIVE_MS 6 sa → EXPIRED (alım yok, satış açık), RUG_DROP 0.8 gerçek olay, ucretTalepEt günde bir; kalabalık/sniper/panik yok",
    alanlar: {
      "nasil": {
            "once": [
                  "Trading fee: 1% of each trade (in-game value), more in the anti-sniper minute.",
                  "Half to the creator, before and after graduation.",
                  "Fees are claimed into the virtual dollar balance and count on the manipulation board."
            ],
            "sonra": [
                  "Trading fee: 1% of each trade (in-game value), more in the anti-sniper minute.",
                  "Half to the creator, before and after graduation.",
                  "Fees are claimed into the virtual dollar balance once a day per token, and count on the manipulation board."
            ]
      },
      "prototip": {
            "once": "Accrued on every in-game trade.",
            "sonra": "Game server: accrued on every real trade; the other half of the fee leaves the game."
      }
},
  },
  "launch.sniper": {
    kod: "piyasa.service.ts (M3-C): lansmanYap (20 gold, devBuys, vestPcts, AD_EN_COK 24, tickerGecerli), egriIslemi (feeBpsAt, kurucu payı creatorShare), ACTIVE_MS 6 sa → EXPIRED (alım yok, satış açık), RUG_DROP 0.8 gerçek olay, ucretTalepEt günde bir; kalabalık/sniper/panik yok",
    alanlar: {
      "nasil": {
            "once": [
                  "With protection on, the fee starts at 50% and falls to 1% over the first minute (in-game schedule).",
                  "Without it, bots buy in the first 15 seconds at the lowest prices.",
                  "The extra fee is a trading fee like any other, so half of it goes to the creator."
            ],
            "sonra": [
                  "With protection on, the fee starts at 50% and falls to 1% over the first minute (in-game schedule).",
                  "Without it, whoever is fastest buys the first seconds at the lowest prices — there is no automated buyer here.",
                  "The extra fee is a trading fee like any other, so half of it goes to the creator."
            ]
      },
      "prototip": {
            "once": "Without protection 1 to 3 snipers buy every 5 seconds for the first 15 seconds; with it, each of those 5-second steps has a 30% chance of one.",
            "sonra": "Game server: the fee schedule is the same; no sniper is invented."
      }
},
  },
  "launch.vesting": {
    kod: "piyasa.service.ts (M3-C): lansmanYap (20 gold, devBuys, vestPcts, AD_EN_COK 24, tickerGecerli), egriIslemi (feeBpsAt, kurucu payı creatorShare), ACTIVE_MS 6 sa → EXPIRED (alım yok, satış açık), RUG_DROP 0.8 gerçek olay, ucretTalepEt günde bir; kalabalık/sniper/panik yok",
    alanlar: {
      "nasil": {
            "once": [
                  "Locked tokens can’t be sold until they unlock: a 7-day cliff, then 30 days linear (in-game schedule).",
                  "The curve and the pool share the rest, so each token costs more and the market cap is higher for the same raise.",
                  "The crowd trusts a vested launch a little more."
            ],
            "sonra": [
                  "The vested share never enters the curve or the pool. Design, not in the game yet: unlocking on a 7-day cliff, then 30 days linear.",
                  "The curve and the pool share the rest, so each token costs more and the market cap is higher for the same raise.",
                  "Real buyers see the VESTED tag; whether they trust it is up to them."
            ]
      },
      "prototip": {
            "once": "Nothing unlocks during an in-game session.",
            "sonra": "Game server: nothing unlocks yet; the vested share simply isn’t for sale."
      }
},
  },
  "launch.rug": {
    kod: "piyasa.service.ts (M3-C): lansmanYap (20 gold, devBuys, vestPcts, AD_EN_COK 24, tickerGecerli), egriIslemi (feeBpsAt, kurucu payı creatorShare), ACTIVE_MS 6 sa → EXPIRED (alım yok, satış açık), RUG_DROP 0.8 gerçek olay, ucretTalepEt günde bir; kalabalık/sniper/panik yok",
    alanlar: {
      "nasil": {
            "once": [
                  "Your launch bag is what your dev buy got at launch.",
                  "A sale that knocks at least a fifth off the price is a rug: the holders panic and sell 35% of their bags into it (in-game rule).",
                  "A small bag sold at once is just a sale; the bigger the dev buy, the harder the rug.",
                  "It pays you and costs everyone who bought.",
                  "The sale is in the records everyone can read after the cutoff."
            ],
            "sonra": [
                  "Your launch bag is what your dev buy got at launch.",
                  "A launch-bag sale that knocks at least a fifth off the price is a rug (in-game rule). Nobody sells for you: other holders keep their bags until they act.",
                  "A small bag sold at once is just a sale; the bigger the dev buy, the harder the rug.",
                  "It pays you and costs everyone who bought.",
                  "The sale is on the tape as RUG, and the token is marked RUGGED for good."
            ]
      },
      "prototip": {
            "once": "About a quarter of the in-game crowd’s unvested launches are rugs, and about one in seven vested ones. A rug shows as RUG on the token’s trade list.",
            "sonra": "Game server: a rug is a real event by a real creator; nothing about it is assumed. The RUG label is on the trade and the token."
      }
},
  },


  // ── S5-ⓘ (2026-10-02) — ⓘ metinleri bugünün uçlarına: düzeltmesi olmayan sayfalar ─────────
  // LFA/Merge Fall/Arena M4’te kuruldu (sk-lfk · sk-merge-fall · sk-arena), kesim Fun + Arcade’i
  // H2O ve gold ile öder (sk-kesim), H2O paketlerde harcanır ve IAP ile satılır, zincir yok.
  // Test: tests/sk/m4-bilgi-dogrulugu.test.ts.

  'lfa.items': {
    kod: 'prisma SkLfkItem (sezon/seri alanı YOK · nftItemId boş) · NFT dönüşüm ucu YOK · KARAR 57 K1/K3 + 73 (b′): SK /lfk koşusu (sk-lfk, SkLfkItem) her yüzeyde LFK — M0 "SK › LFK", iOS, web w-tr-ayna 0c24919; "Laser Focus Again"/"LFA" CH 1.3’ün ayrı oyunu',
    alanlar: {
      baslik: { once: 'LFA items', sonra: 'LFK items' },
      nedir: { once: 'Items with powers that work only inside LFA.', sonra: 'Items with powers that work only inside LFK.' },
      nasil: {
        once: [
          'Five kinds: Focus Lens, Laser Diode, Keycap Sigil, Heat Sink and Steady Scope.',
          'Each has a passive power, an active power and a secondary power.',
          'Rarity multiplies the passive: common 1x, rare 1.25x, epic 1.5x, relic 2x. Each + makes the passive and secondary powers 4% stronger; the active doesn’t change.',
          'Three slots. A new item goes into the first free slot.',
          'Season and serial number are set when the item drops and carry into the NFT.',
        ],
        sonra: [
          'Five kinds: Focus Lens, Laser Diode, Keycap Sigil, Heat Sink and Steady Scope.',
          'Each has a passive power, an active power and a secondary power.',
          'Rarity multiplies the passive: common 1x, rare 1.25x, epic 1.5x, relic 2x. Each + makes the passive and secondary powers 4% stronger; the active doesn’t change.',
          'Three slots. A new item goes into the first free slot.',
          'A dropped item carries its season and a serial number, counted together with your keyboards and cosmetics. Design, not in the game yet: both carried into the NFT.',
        ],
      },
    },
  },

  'arena.elimination': {
    kod: 'royale.ts (koltuklar joinedAt sırasıyla; arena.rules.ts nextOut <= → eşitlikte sonra oturan çıkar; placeForOut koltuk sayısıyla)',
    alanlar: {
      nasil: {
        once: [
          'At every tick, percent PnL is taken for everyone still standing, open positions marked at the live price.',
          'The lowest goes out. On an exact tie, the player listed later goes (in-game tie-break).',
          'The first out finishes 20th; the last one standing is 1st.',
        ],
        sonra: [
          'At every tick, percent PnL is taken for everyone still standing, open positions marked at the live price.',
          'The lowest goes out. On an exact tie, the player who took their seat later goes.',
          'The first out finishes last (20th in a full royale); the last one standing is 1st.',
        ],
      },
    },
  },

  'arena.rewards': {
    kod: 'arena.rules.ts duelGold · royaleGold · royaleCosmetic · duelPoints · royalePoints · mac.service.ts odemeYap (gold gerçek) · sk-arena/m4.kozmetik.ts royaleKursuKozmetigi (Server-3, S5-c′): 1. epic, 2.–3. rare SK_COSMETIC (EARNED_RANK) royale bitişinde · arena kesim kulvarı bağlı değil',
    alanlar: {
      nedir: {
        once: 'Gold per match, cosmetics for the royale podium, H2O and gold from the daily board.',
        sonra: 'Gold for every match and cosmetics for the Royale podium. Design, not in the game yet: H2O and gold from the daily board.',
      },
      nasil: {
        once: [
          'Duel gold: 10 for a win, 5 for a draw, none for a loss or a forfeit. Royale gold: 50 for 1st, 30 for 2nd, 20 for 3rd, 5 for 4th to 10th, 1 for the rest (in-game).',
          'The winner rolls an epic cosmetic; 2nd and 3rd a rare one.',
          'Arena points: a duel win is 100 × their rating ÷ yours (between 50 and 200), a draw 40, a loss 10, a forfeit 0; royale 600, 400 and 300 for the podium, 120 for 4th to 10th, 30 for the rest.',
        ],
        sonra: [
          'Duel gold: 10 for a win, 5 for a draw, none for a loss or a forfeit. Royale gold: 50 for 1st, 30 for 2nd, 20 for 3rd, 5 for 4th to 10th, 1 for the rest (in-game).',
          'The winner gets an epic cosmetic, 2nd and 3rd a rare one, added to the inventory when the royale ends.',
          'Arena points: a duel win is 100 × their rating ÷ yours (between 50 and 200), a draw 40, a loss 10, a forfeit 0; royale 600, 400 and 300 for the podium, 120 for 4th to 10th, 30 for the rest.',
        ],
      },
      prototip: {
        once: 'In-game amounts; cosmetics from the same set as packs.',
        sonra: 'On the game server: gold is credited the moment your match ends or you are out, and podium cosmetics when the royale ends. The daily board’s H2O and gold aren’t paid yet.',
      },
    },
  },

  'bar.wallet': {
    kod: 'cuzdan.service.ts (cüzdan adresi YOK — "SAHTE ADRES YOK"; bakiyeler sunucuda: usdCents · gold · h2oCenti) · kesim.service.ts ödülü oyun içi bakiyeye yazar (SK_CUTOFF_REWARD) · zincir okuma/aktarım ucu YOK',
    alanlar: {
      nasil: {
        once: [
          'KEYS, H2O and NFTs are read from the chain and shown here.',
          'Daily rewards go straight to your wallet at the cutoff and appear within seconds, in Phantom too.',
        ],
        sonra: [
          'Design, not in the game yet: KEYS, H2O and NFTs read from the chain and shown here.',
          'Daily rewards land in your in-game balance at the 00:00 UTC cutoff. Design, not in the game yet: paying them to your on-chain wallet, where they appear within seconds, in your wallet app too.',
        ],
      },
      prototip: {
        once: 'In-game wallet. The address belongs to no one and nothing is signed on-chain.',
        sonra: 'Your balances live on the game server: virtual dollars, gold and H2O. There is no wallet address yet, and nothing is read or signed on-chain.',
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
