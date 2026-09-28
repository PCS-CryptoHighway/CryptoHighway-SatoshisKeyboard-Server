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
  // ── M2 · Quantum Reforge adı (sk-forge-ad, 2026-09-28): S2-f'in kapsam dışı bıraktığı "Forge" ──
  // Kaynak: M2-MIMARI-NOTU.md §9 D1 + T18 (Reader 2026-09-07 "Onun ismi Quantum Reforge"; KARAR 16).
  // Mekaniğin oyuncuya okunan adı Quantum Reforge, fiil "reforge". YALNIZ AD değişti: anlam, sayı,
  // "Design, not in the game yet" işareti aynen (D8 anlatımı bu dilimin değil). Hariç: terminal.*
  // (sk-terminal) · landing.* (landing.keyboard dışı, E-S). Test: tests/sk/quantum-reforge-adi.test.ts.

  'agent.panel': {
    kod: 'T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen)',
    alanlar: {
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

  'bar.trial': {
    kod: 'T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen)',
    alanlar: {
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

  'craft.fee': {
    kod: 'T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen)',
    alanlar: {
      nasil: {
        once: [
          'Ranked battery and gift H2O: the fee comes out in H2O.',
          'Forge after Paragon, marketplace, KEYS listing and vote lock: in key. Gold-only forge: in gold. A battery bought with USDC: in USDC. Jupiter swaps: inside the swap.',
          'The amount is the live price plus a small margin. Each confirmation screen shows it on its own line.',
        ],
        sonra: [
          'Ranked battery and gift H2O: the fee comes out in H2O.',
          'Reforge after Paragon, marketplace, KEYS listing and vote lock: in key. Gold-only reforge: in gold. A battery bought with USDC: in USDC. Jupiter swaps: inside the swap.',
          'The amount is the live price plus a small margin. Each confirmation screen shows it on its own line.',
        ],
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

  'legend.weight': {
    kod: 'T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen)',
    alanlar: {
      nasil: {
        once: [
          'The forge KEYS of the burned Primal Ancient Legendary, plus the 0.21 KEYS handoff price.',
          'So the keeper weighs almost exactly what that Primal Ancient Legendary weighed.',
        ],
        sonra: [
          'The reforge KEYS of the burned Primal Ancient Legendary, plus the 0.21 KEYS handoff price.',
          'So the keeper weighs almost exactly what that Primal Ancient Legendary weighed.',
        ],
      },
    },
  },

  'lfa.page': {
    kod: 'T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen)',
    alanlar: {
      prototip: {
        once: 'Runs in your browser. Drops are seeded rolls; + and reforge use the forge’s verifiable dice.',
        sonra: 'Runs in your browser. Drops are seeded rolls; + and reforge use Quantum Reforge’s verifiable dice.',
      },
    },
  },

  'lfa.reforge': {
    kod: 'T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen)',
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
        sonra: 'The same dice as Quantum Reforge.',
      },
    },
  },

  'lfa.plus': {
    kod: 'T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen)',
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
        sonra: 'The same dice as Quantum Reforge.',
      },
    },
  },

  'transparency.stock': {
    kod: 'T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen)',
    alanlar: {
      nasil: {
        once: [
          'Filled by KEYS bought back at 1 USDC, KEYS spent on forging, Satoshi’s Keyboard, its daily shield and KEYS packs, plus marketplace commissions and fees taken in key.',
          'The 85% sell-back on KEYS packs is paid from this stock, so no KEYS leave the treasury.',
          'The company sells at a price it sets; there is no fixed price.',
          'The company’s sell orders wait in the same queue as players’ orders.',
        ],
        sonra: [
          'Filled by KEYS bought back at 1 USDC, KEYS spent on reforging, Satoshi’s Keyboard, its daily shield and KEYS packs, plus marketplace commissions and fees taken in key.',
          'The 85% sell-back on KEYS packs is paid from this stock, so no KEYS leave the treasury.',
          'The company sells at a price it sets; there is no fixed price.',
          'The company’s sell orders wait in the same queue as players’ orders.',
        ],
      },
    },
  },

  'transparency.locked': {
    kod: 'T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen)',
    alanlar: {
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

  'vote.weight': {
    kod: 'T18 · M2 notu §9 D1 (tek ad Quantum Reforge; yalnız ad, anlam aynen)',
    alanlar: {
      nasil: {
        once: [
          'A keyboard weighs as much as the KEYS spent on its forge.',
          'KEYS locked for the vote add one to one and come back when it ends, like JUP staked on Jupiter.',
          'One unit means no ratio to tune, and splitting KEYS across keyboards gains nothing.',
        ],
        sonra: [
          'A keyboard weighs as much as the KEYS spent reforging it.',
          'KEYS locked for the vote add one to one and come back when it ends, like JUP staked on Jupiter.',
          'One unit means no ratio to tune, and splitting KEYS across keyboards gains nothing.',
        ],
      },
      prototip: {
        once: 'Your keyboards’ forge KEYS, failed strikes and Satoshi’s Keyboard’s 0.21 KEYS included, plus what you lock here. The Master doesn’t count (in-game assumption).',
        sonra: 'Your keyboards’ reforge KEYS, failed strikes and Satoshi’s Keyboard’s 0.21 KEYS included, plus what you lock here. The Master doesn’t count (in-game assumption).',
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

  'forge.recipe': {
    kod: 'sk-klavye/forge.rules.ts stepCost · chanceBps (Boost → 10.000) · sk.config.ts DEMO.forge (goldBase 10 · usdBase 100 · growth 1.0025 · chanceBps · transformChanceBps) · M2 notu §3.4 SkForgeLog (tek $transaction) · h.42: KEYS\'li adım M2\'de çizilmez · T18 ad',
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
          'On failure the item never burns. Only the materials and the costs are spent.',
          'Each + adds 0.1x. At the end of a band the keyboard transforms into the next tier instead.',
          'Standard’s 10 levels are paid in gold and virtual $ only.',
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
    kod: 'sk-klavye/forge.rules.ts (özdeş eşya ya da Copy Scroll) · KARAR 21 tek scroll kodu (REFINEMENT_COPY_SCROLL) · M2 notu §3.1 tek envanter',
    alanlar: {
      nedir: {
        once: 'Every strike needs an identical item, or a Copy Scroll in its place.',
        sonra: 'Every keyboard or Master strike needs an identical item, or a Copy Scroll in its place.',
      },
      prototip: {
        once: 'In-game items in this browser.',
        sonra: 'Items and scrolls come from your one inventory on the game server; every reforge draws from the same Copy Scroll stack.',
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
          'On failure the item never burns. Only the materials and the costs are spent.',
        ],
      },
      prototip: {
        once: 'In-game odds without a Boost Scroll: Standard 90%, Paragon 75%, Ancient 60%, Legendary 50%, Ancient Legendary 40%, Primal 30%, transformations 50%.',
        sonra: 'Keyboard and Master odds without a Boost Scroll: Standard 90%, Paragon 75%, Ancient 60%, Legendary 50%, Ancient Legendary 40%, Primal 30%, transformations 50%. Other items keep their own Quantum Reforge odds, unchanged.',
      },
    },
  },

  'forge.keys': {
    kod: 'D8 (KEYS M3, h.42): KEYS anlatımı çıktı → sayfa bugünkü adım bedelini anlatır · forge.rules.ts stepCost (gold/usd = taban × growth^adım) · sk.config.ts DEMO.forge goldBase 10 · usdBase 100 · growth 1.0025 · M2 notu §3.4 tek $transaction (yetmezse hiçbir şey alınmaz)',
    alanlar: {
      baslik: {
        once: 'KEYS in the forge',
        sonra: 'Reforge step costs',
      },
      nedir: {
        once: 'From the Paragon transformation on, every step costs KEYS, a fixed ratio more than the step before.',
        sonra: 'Each keyboard or Master step costs a little more than the one before.',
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
          'The first step costs 10 gold and $100 of virtual dollars.',
          'Each step after it costs 0.25% more, in gold and in virtual dollars.',
          'The same rule applies to the keyboard and to the Master, so progress takes two curves.',
          'The cost is shown before every strike and is spent whether the strike succeeds or not.',
          'Gold and virtual dollars come from your shared balance; if either is short, nothing is taken.',
        ],
      },
      prototip: {
        once: 'In-game curve: calibrated to 317 days at 90 KEYS a day. KEYS here are in-game balances.',
        sonra: 'Costs are computed on the game server from its rules; nothing is charged beyond the price shown.',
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
        sonra: 'Verifiable reforge dice',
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
    kod: 'packs.rules.ts PACKS (odds weightBps · chainFee gold 1 / h2o 0.2) · pickCosmetic ikinci atış · M2 notu §4.3 (oranlar yalnız GET /sk/packs) · D8: KEYS fiyatı/sunum modu yok',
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
          'Every opening also has a small fee in the pack’s currency: 1 gold or 0.2 H2O.',
        ],
      },
      prototip: {
        once: 'Commit-reveal dice in this browser, shared with the forge. A cosmetic pack takes a second roll to pick one of the five cosmetics in its rarity. A presenter override forces a result and marks it. Prices, odds and fees are in-game values.',
        sonra: 'The same verifiable dice as the keyboard reforge, on the game server. A cosmetic pack takes a second roll to pick one cosmetic within its rarity. The odds you see are the ones the game server rolls against.',
      },
    },
  },

  'packs.buyback': {
    kod: 'packs.rules.ts BUYBACK_RATE 0.85 · buybackAmount · PACKS fiyat (scroll gold 120 · cosmetic gold 200) · M2 notu §3.4 SkPackOpening (yalnız son açılış, buybackUntil) · D4',
    alanlar: {
      prototip: {
        once: 'In-game balances.',
        sonra: 'The refund is paid in the currency you opened with: 102 gold for a Scroll Pack, 170 gold for a Cosmetic Pack.',
      },
    },
  },

  'packs.currency': {
    kod: 'packs.rules.ts PACKS (gold 120/200 · h2o 30/45) · M2 notu §2.2 (paket = oyun içi parayla açılan açık oranlı sandık; mağaza "Pack"leri ASC adı, sabit içerik) · D4 (yalnız oyun içi para; IAP gold\'u dahil; art arda açma/indirim yok) · D8: KEYS paketi çıktı',
    alanlar: {
      nedir: {
        once: 'Packs are bought with gold, H2O or KEYS.',
        sonra: 'Packs here are opened with in-game currency: gold or H2O.',
      },
      nasil: {
        once: [
          'Each currency has its own price, sell-back and chain fee.',
          'KEYS packs are priced in key; 1 KEYS is 100 million key.',
        ],
        sonra: [
          'Each currency has its own price and its own sell-back: a Scroll Pack is 120 gold or 30 H2O, a Cosmetic Pack 200 gold or 45 H2O.',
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
    kod: 'D8 (hediye/davet M3): hediye paketi anlatımı çıktı → sayfa açılış defterini anlatır · M2 notu §4.3 GET /sk/packs/openings · §3.4 SkPackOpening (rollId · rewardJson · price)',
    alanlar: {
      baslik: {
        once: 'Gift pack',
        sonra: 'Your openings',
      },
      nedir: {
        once: 'One Cosmetic Pack is free, once.',
        sonra: 'Every pack you open is listed, newest first.',
      },
      nasil: {
        once: [
          'It opens like any pack, with no price and no chain fee, and sells back like a 200-gold pack: 170 gold.',
        ],
        sonra: [
          'Each line keeps the pack, the price, the result and the dice roll, so any opening can be checked later.',
        ],
      },
      prototip: {
        once: 'A free gift pack, valued at an in-game 200 gold.',
        sonra: 'The list is kept on the game server with your account.',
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
    kod: 'D8 + token stratejisi: NFT dönüşümü anlatımı çıktı → sayfa tek envanteri anlatır · D2 (tek ekran, tek veri kaynağı) · M2 notu §2.3 (kademe rafı yalnız eşya varsa) · KARAR 21 tek scroll kodu',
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
          'Keyboards and the Master sit beside your other items; nothing is kept in a second list.',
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
    kod: 'cosmetics.rules.ts (dört nadirlik) · growth.rules.ts STREAK_MILESTONES 7/30/100 · packs.rules.ts Cosmetic Pack · D8: KEYS, oy, şampiyon tasarımı, NFT anlatımı çıktı',
    alanlar: {
      nasil: {
        once: [
          'From Fun module leaderboards, packs, KEYS, the cosmetic vote and Daily Streak milestones.',
          'A season champion designs a cosmetic for the next season; it carries their name.',
          'Cosmetics give no competitive power.',
        ],
        sonra: [
          'From Cosmetic Packs and Daily Streak milestones at days 7, 30 and 100.',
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
    kod: 'D8 (KEYS M3) + D10: KEYS anlatımı çıktı → sayfa H2O\'yu anlatır · para.rules H2O_UNIT_SCALE 100 (centi, M2 notu §3.5) · D9 GET H2O 3 kademe App Store · §3.5 H2O oyuncular arası satılmaz, Item Terminal\'e girmez · packs.rules.ts h2o fiyatları',
    alanlar: {
      baslik: {
        once: 'KEYS · Satoshi’s Keys',
        sonra: 'H2O',
      },
      nedir: {
        once: 'The scarcest currency: the keys of Satoshi’s Keyboard. An SPL token on Solana.',
        sonra: 'An in-game currency you can spend on packs.',
      },
      nasil: {
        once: [
          'Exactly 21,000,000 KEYS with 8 decimals. The smallest unit is the key: 1 KEYS = 100,000,000 key.',
          'KEYS leave the treasury only as rewards: Ranked’s three cryptomarket lanes pay 625 KEYS each a day, plus weekly, monthly and season rewards. No presale, team share or airdrop.',
          'Used to forge from the Paragon transformation on, buy packs, trade keyboards and Masters on the marketplace, and lock for votes. KEYS spent in the game never burn; they join the company’s stock for sale.',
          'Every day the company bids 1 USDC for as many KEYS as were distributed, up to that day’s announced budget.',
        ],
        sonra: [
          'You can get it in the Store: three H2O bundles, bought with real money through the App Store.',
          'It is shown with two decimals, like 1.25 H2O.',
          'It stays in your account: it can’t be sold to other players or on the Item Terminal.',
          'A pack opened with H2O sells back in H2O.',
        ],
      },
      dengeler: {
        once: [
          'Until the lock, the treasury rules rest on the company’s word.',
        ],
        sonra: [
          'H2O costs real money, and the game never offers a discount to buy more.',
        ],
      },
      prototip: {
        once: 'In-game balance at an in-game price of $1. No token exists here.',
        sonra: 'Your H2O is a balance on the game server, kept in hundredths.',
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
          'Virtual dollars can’t be bought, so a lost balance is rebuilt only by playing.',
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
    kod: 'D8: zincir işlem imzası anlatımı çıktı → M2 notu §4.5 activity (son 30 SK_* EconomyMutation) · §3.4 EconomyMutation türleri · economy.service.ts idempotencyKey @unique',
    alanlar: {
      nedir: {
        once: 'Every transaction for this address, newest first, with its signature.',
        sonra: 'Every change to your game balances, newest first.',
      },
      nasil: {
        once: [
          'Cutoff rewards: the server signs the winner list, then the treasury program sends the transfers.',
          'NFT mints and conversions show the H2O they cost.',
          'Confirm time is how long the transaction took to land.',
        ],
        sonra: [
          'The starter pack, reforge costs, pack openings and sell-backs, streak gold and H2O purchases each get a line.',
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
        sonra: 'Your closed trades, where every number can be checked.',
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
          'Each trade is signed by the game server the moment it closes.',
          'Signed: market, side, leverage, margin, size, entry and exit price, open and close time, close reason, payout and net PnL.',
          'Verify recomputes every signature on your phone. Change a signed number and its signature fails.',
          'Percent PnL, the Fun or Ranked label, the gifted-costs flag and the cost total are signed as well.',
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
        sonra: 'You claim it yourself; it isn’t paid automatically, and there is one claim per UTC day.',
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

  'boards.periods': {
    kod: 'utils/time.ts resolveCurrentPeriod (DAILY 00:00 UTC · WEEKLY Pazartesi 00:00 UTC · MONTHLY ayın 1\'i) · iOS LBPeriod daily/weekly/monthly · leaderboard.config.ts (tahta başına kendi sıralama alanı) · D8: kulvar/KEYS anlatımı çıktı',
    alanlar: {
      nedir: {
        once: 'Every board runs on four clocks.',
        sonra: 'Every board runs on three clocks: daily, weekly and monthly.',
      },
      nasil: {
        once: [
          'Daily resets every day at the cutoff.',
          'Weekly and monthly build up until the period ends.',
          'All time never resets: permanent reputation.',
          'Weekly, monthly and season KEYS come on top of the daily 625 per lane, not out of it.',
        ],
        sonra: [
          'Daily resets every day at 00:00 UTC.',
          'Weekly builds up from Monday 00:00 UTC.',
          'Monthly builds up from the 1st of the month, 00:00 UTC.',
          'Each board ranks its own game by that game’s own score.',
        ],
      },
      prototip: {
        once: 'Only trade PnL average and account % have weekly, monthly and all time tabs. Weekly 1,250 and monthly 2,500 KEYS per lane are in-game values, paid at scheduled cutoffs (Monday 00:00 UTC and the 1st); all time pays nothing.',
        sonra: 'Rankings are read from the game server for the period you pick.',
      },
    },
  },

  'boards.unrewarded': {
    kod: 'D8 (Ranked kulvarları M3): hacim/kazanma sekmesi anlatımı çıktı → sayfa tahta listesini anlatır · leaderboard.service.ts getLeaderboard (lfa · market · memoryCore · streak · mindleague · minerift · fightarena · mergefall)',
    alanlar: {
      baslik: {
        once: 'Volume and win rate',
        sonra: 'The boards',
      },
      nedir: {
        once: 'Tabs without rewards, kept clearly apart from the rewarded lanes.',
        sonra: 'One board for each game that keeps a score.',
      },
      nasil: {
        once: [
          'Volume: total size of Ranked trades closed since the last cutoff.',
          'Win rate: share of those trades closed with a net profit; a single winning trade is 100%.',
        ],
        sonra: [
          'LFA, the crypto market, MineRift, Merge Fall, Fight Arena and the Daily Streak each have their own board.',
          'Pick one at the top; the list below is that game’s ranking.',
        ],
      },
      prototip: {
        once: 'In-game players; Ranked trades only.',
        sonra: 'Each board is read from that game’s own record on the game server.',
      },
    },
  },

  'boards.play': {
    kod: 'D8 (kulvar/H2O havuzu/NFT M3): Fun havuzu anlatımı çıktı → leaderboard/reward (tahta + dönem başına ödül yapılandırması, kademe ödülleri, bildirim eşyanın adını söyler: odul-ozeti.ts, F25.14)',
    alanlar: {
      baslik: {
        once: 'Fun leaderboards',
        sonra: 'Board rewards',
      },
      nedir: {
        once: 'Every Fun module has its own board.',
        sonra: 'Some boards pay rewards to their top places when a period ends.',
      },
      nasil: {
        once: [
          'Rewards: H2O, gold and cosmetic and prestige NFTs such as badges, profile pictures and frames.',
          'No KEYS: KEYS come only from Ranked’s cryptomarket.',
          'Trial keyboards count here.',
        ],
        sonra: [
          'What a place can win is shown on the board before the period closes.',
          'Rewards land in your inventory, and the notification names what you won.',
          'A board without rewards still ranks everyone who played.',
        ],
      },
      prototip: {
        once: 'Daily in-game pools for each top 100 on the same 1/rank curve: cryptomarket 1,000 H2O and 500 gold; Arcade, manipulation mode, LFA, Merge Fall and PvP Arena 400 H2O and 250 gold each. No NFTs are paid at the cutoff.',
        sonra: 'Rewards are set per board and per period on the game server and paid once when the period ends.',
      },
    },
  },

  'boards.records': {
    kod: 'D8 (kesim/kazanan kayıtları M3): herkese açık kazanan kaydı anlatımı çıktı → sayfa kendi imzalı kaydını anlatır · terminal.imza.ts Ed25519 · M2 notu §2.7',
    alanlar: {
      baslik: {
        once: 'Records open after cutoff',
        sonra: 'Checkable records',
      },
      nedir: {
        once: 'The signed trade records of reward winners open to everyone right after each cutoff.',
        sonra: 'Your own closed trades are signed and can be checked on your profile.',
      },
      nasil: {
        once: [
          'Anyone can recompute the ranking.',
          'Cheating can be proven straight away, and the records become daily study material.',
        ],
        sonra: [
          'Verify recomputes each signature on your phone.',
          'Other players’ records aren’t browsable.',
        ],
      },
      prototip: {
        once: 'Other winners’ records aren’t browsable yet; your own are signed and verifiable in the terminal and on your profile.',
        sonra: 'Signed by the game server when each trade closes.',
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
          'Claim the gold when the bar fills.',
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
          'On loan for this strike only: not yours to keep, trade or reforge.',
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
          'Sources today: the one-time starter pack (300 gold), your First Strike, invites once the friend plays, leaderboard rewards and purchases. Design, not in the game yet: quests, the Daily Streak’s gold, Quantum Reforge milestones, LFA combo quality, session time and events.',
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
    kod: 'M2: H2O = Item yığını, centi (para.rules H2O_UNIT_SCALE); kit 40 H2O (cuzdan.service.ts kitVer); /sk/wallet balances.h2oCenti; harcama ucu ve üst çubuk çipi henüz YOK (SKUstBar h2o "-")',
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
          'Earned today from the starter pack: 40 H2O. Design, not in the game yet: Fun module leaderboards, purchases and the launch Rewards Hub campaign.',
        ],
      },
      prototip: {
        once: 'In-game balance. Starter pack 40 H2O (in-game value). No token exists here.',
        sonra: 'An in-game balance on the game server: the starter pack adds 40 H2O; no token exists. Spending it and the top-bar chip: not in the game yet — the chip shows a dash.',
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
