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
  // ── #26 PROTOTİP DİLİ (DENETIM-M1B #26, M1-E E-S içerik alt-ajanı, 2026-09-28) ─────────────
  // "IN THIS GAME" satırı (`prototip`) ve öteki çizilen alanlar tarayıcı, sunum paneli, üretilmiş
  // kalabalık/adres, dünya tohumu, "not built" anlatıyordu. 2.0 gerçeği: tarayıcı yok, sunum paneli
  // yok, uydurma oyuncu/adres yok; para SANAL $, fiyat canlı Binance ya da OFFLINE. Modül kurulu
  // değilse "henüz oyunda değil; bu sayfa tasarımı anlatır" / "Design, not in the game yet:".
  // Uydurma kalabalık kuralı: KARAR (Reader 2026-09-21, DURUM) — manipülasyon ve launchpad gerçek
  // oyuncular arasında, perps akışı gerçek büyük pozisyonlardan. terminal.* bu turda YOK (ayrı oturum).
  // Nöbet: tests/sk/prototip-dili.test.ts.

  'agent.panel': {
    kod: 'SK·AI modeli YOK (landing.ai: yazılı satırlar); 2.0’da tarayıcı/WebGPU yok — denge cihaz içi model tasarımına göre yazıldı',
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
    kod: 'arena.rules.ts saf kural; royale/eşleştirme ucu YOK',
    alanlar: {
      prototip: {
        once: '19 bots on the live price; the presenter can start a royale now and speed eliminations up to every 10 seconds.',
        sonra: 'Battle royales aren’t in the game yet: no opponents are matched. This page describes the design.',
      },
    },
  },

  'bar.trial': {
    kod: 'strike.service.ts (First Strike: Paragon +30, 5.0x, yalnız o strike) · trial.rules.ts saf kural; deneme saati ucu YOK',
    alanlar: {
      prototip: {
        once: 'Timer runs on the game clock in this browser; the presenter panel can speed it up.',
        sonra: 'Today only First Strike lends a keyboard: Paragon +30, for that strike alone. The 30-minute trial and its clock aren’t in the game yet.',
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
    kod: 'terminal.rules.ts gunBasi/sonrakiKesim (00:00 UTC) · terminal.service.ts tahta (Fun) + kulvar (Ranked) bugün kapananları sayar · ödül/kesim ödemesi ucu YOK',
    alanlar: {
      nedir: {
        once: 'Every 24 hours the boards freeze and rewards go out; this prototype cuts off at 00:00 UTC (in-game value).',
        sonra: 'Every 24 hours, at 00:00 UTC, the boards start over. Design, not in the game yet: rewards going out at each cutoff.',
      },
      prototip: {
        once: 'In-game transfers; the presenter can run a cutoff now. Weekly boards pay at Monday 00:00 UTC and monthly boards on the 1st, only at scheduled cutoffs; season KEYS aren’t paid here; the rent never takes more than the reward.',
        sonra: 'Today the Fun board and the Ranked lanes count trades closed since 00:00 UTC and start over at the next 00:00 UTC; no rewards are paid. Design, not in the game yet: weekly boards paying at Monday 00:00 UTC and monthly boards on the 1st; the rent never takes more than the reward.',
      },
    },
  },

  'forge.copy': {
    kod: 'forge.rules.ts saf kural; forge ucu YOK',
    alanlar: {
      prototip: {
        once: 'In-game items in this browser.',
        sonra: 'The forge isn’t in the game yet; this page describes the design.',
      },
    },
  },

  'forge.dice': {
    kod: 'dice.rules.ts saf kural; zar/forge ucu YOK',
    alanlar: {
      prototip: {
        once: 'The in-game server seed lives in this browser and is revealed every 20 rolls; the last 20 are kept. Recompute revealed rolls rechecks forge strikes and pack openings; LFA + and reforge use the same dice but aren’t listed. Presenter overrides are marked and skipped.',
        sonra: 'Design, not in the game yet: the server seed is revealed every 20 rolls and the last 20 are kept; recomputing revealed rolls rechecks forge strikes and pack openings. Nothing is rolled today.',
      },
    },
  },

  'forge.nft': {
    kod: 'NFT basım ucu YOK (zincir yok)',
    alanlar: {
      prototip: {
        once: 'The mint address is generated locally. H2O cost: 0.003 SOL at the live SOL price, converted at an in-game H2O price of $0.10, plus 5%, rounded up to 0.1 H2O, charged only if the transformation succeeds.',
        sonra: 'Design, not in the game yet: the H2O cost is 0.003 SOL at the live SOL price, converted at an H2O price of $0.10 (in-game value), plus 5%, rounded up to 0.1 H2O, charged only if the transformation succeeds. Nothing is minted today.',
      },
    },
  },

  'inventory.serial': {
    kod: 'SK envanteri / sezon-seri numarası ucu YOK',
    alanlar: {
      prototip: {
        once: 'In-game numbering in this browser.',
        sonra: 'Season and serial numbers aren’t in the game yet; this page describes the design.',
      },
    },
  },

  'inventory.nft': {
    kod: 'NFT basım ucu YOK (zincir yok)',
    alanlar: {
      prototip: {
        once: 'H2O cost: 0.003 SOL at the live SOL price, converted at an in-game H2O price of $0.10, plus 5%, rounded up to 0.1 H2O. The mint address is generated locally.',
        sonra: 'Design, not in the game yet: the H2O cost is 0.003 SOL at the live SOL price, converted at an H2O price of $0.10 (in-game value), plus 5%, rounded up to 0.1 H2O. Nothing is minted today.',
      },
    },
  },

  'lfa.page': {
    kod: 'sk-arena/lfa.rules.ts saf kural; SK LFA ucu YOK · CH LFA ayrı oyun (lfa.config.ts · lfa.socket.ts)',
    alanlar: {
      prototip: {
        once: 'Runs in your browser. Drops are seeded rolls; + and reforge use the forge’s verifiable dice.',
        sonra: 'This two-part Satoshi’s Keyboard module isn’t in the game yet; this page describes the design. CryptoHighway’s own Laser Focus Again is a separate game.',
      },
    },
  },

  'lfa.drops': {
    kod: 'SK LFA düşüş ucu YOK',
    alanlar: {
      prototip: {
        once: 'Seeded rolls you can’t choose; the presenter can force a relic.',
        sonra: 'LFA drops aren’t in the game yet; this page describes the design.',
      },
    },
  },

  'mf.page': {
    kod: 'merge-fall.rules.ts saf kural; Merge Fall ucu YOK',
    alanlar: {
      prototip: {
        once: 'Runs in your browser. The speed reads the Binance price, or the in-game price when the stream doesn’t answer.',
        sonra: 'Merge Fall isn’t in the game yet; this page describes the design.',
      },
    },
  },

  'mf.merge': {
    kod: 'merge-fall.rules.ts saf kural; Merge Fall ucu YOK',
    alanlar: {
      prototip: {
        once: 'The same rules run in your browser.',
        sonra: 'Merge Fall isn’t in the game yet; this page describes the design.',
      },
    },
  },

  'mf.next': {
    kod: 'merge-fall.rules.ts saf kural; Merge Fall ucu YOK',
    alanlar: {
      prototip: {
        once: 'Seeded in your browser; the presenter can serve two Primal keycaps next.',
        sonra: 'Merge Fall isn’t in the game yet; this page describes the design.',
      },
    },
  },

  'mf.speed': {
    kod: 'Merge Fall ucu YOK',
    alanlar: {
      prototip: {
        once: 'The live price, sampled every second from when you open the page, so the first minute starts calm. The presenter’s spike adds 0.35 points to the range for 30 seconds.',
        sonra: 'Design, not in the game yet: the live BTC price, sampled every second from when you open the game, so the first minute starts calm.',
      },
    },
  },

  'mf.pal': {
    kod: 'Merge Fall ucu YOK',
    alanlar: {
      prototip: {
        once: 'The presenter can serve two Primal keycaps to show it.',
        sonra: 'Merge Fall isn’t in the game yet; this page describes the design.',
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

  'packs.odds': {
    kod: 'packs.rules.ts + dice.rules.ts saf kural; paket ucu YOK',
    alanlar: {
      prototip: {
        once: 'Commit-reveal dice in this browser, shared with the forge. A cosmetic pack takes a second roll to pick one of the five cosmetics in its rarity. A presenter override forces a result and marks it. Prices, odds and fees are in-game values.',
        sonra: 'Design, not in the game yet: commit-reveal dice shared with the forge; a cosmetic pack takes a second roll to pick one of the five cosmetics in its rarity. Prices, odds and fees are in-game values.',
      },
    },
  },

  'profile.page': {
    kod: 'SK profil ucu YOK · kapanan işlemler activeMission (SK_1) · GET /sk/terminal/trades',
    alanlar: {
      prototip: {
        once: 'Your last 100 closed trades in this browser.',
        sonra: 'The profile page isn’t in the game yet; your closed terminal trades are already kept on the game server.',
      },
    },
  },

  'profile.stats': {
    kod: 'istatistik ucu YOK · kapanan Fun/Ranked işlemler activeMission (SK_1, skMode)',
    alanlar: {
      prototip: {
        once: 'Your last 100 closed trades in this browser, filtered by ALL, FUN or RANKED.',
        sonra: 'Trading stats aren’t in the game yet; your closed Fun and Ranked terminal trades are already kept on the game server.',
      },
    },
  },

  'profile.chart': {
    kod: 'PnL grafiği ucu YOK · kapanan işlemler activeMission (SK_1)',
    alanlar: {
      prototip: {
        once: 'Your last 100 closed trades in this browser.',
        sonra: 'The PnL chart isn’t in the game yet; your closed terminal trades are already kept on the game server.',
      },
    },
  },

  'profile.card': {
    kod: 'paylaşım kartı ucu YOK · terminal.imza.ts Ed25519 (v2-ed25519) kapanan kaydı imzalar · GET /sk/terminal/signing-key açık anahtar',
    alanlar: {
      prototip: {
        once: 'Signed with an in-game session secret in this browser.',
        sonra: 'The shareable card isn’t in the game yet. The game server already signs closed terminal trades (Ed25519) and publishes its public key, so anyone can check them.',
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

  'streak.page': {
    kod: 'arcade.service.ts recordActivity(EXECUTE) kilitte (CH Günlük Seri) · terminal.service.ts seri kaydetmez (recordActivity yok) · manip/LFA/düello/royale ucu YOK',
    alanlar: {
      prototip: {
        once: 'Stored in this browser. A terminal position, an Arcade entry, a manipulation position, an LFA focus session, a duel or a royale seat all keep it.',
        sonra: 'Kept on the game server by CryptoHighway’s Daily Streak; an Arcade entry keeps it when its round locks. Design, not in the game yet: terminal positions, manipulation positions, LFA focus sessions, duels and royale seats keeping it too.',
      },
    },
  },

  'trial.path': {
    kod: 'trial.rules.ts saf kural; deneme ucu YOK',
    alanlar: {
      prototip: {
        once: 'Runs on the game clock; the presenter panel jumps to 15 set moments from 0:00 to 29:30 and skips ahead 1 minute, 10 minutes or an hour.',
        sonra: 'The 30-minute trial isn’t in the game yet; this page describes the design.',
      },
    },
  },

  'trial.end': {
    kod: 'trial.rules.ts saf kural; deneme ucu YOK',
    alanlar: {
      prototip: {
        once: 'Game clock in this browser.',
        sonra: 'The 30-minute trial isn’t in the game yet; this page describes the design.',
      },
    },
  },

  'wallet.page': {
    kod: 'cuzdan.service.ts: Apple/Google bağlama, bakiye sunucuda · zincir cüzdanı YOK',
    alanlar: {
      prototip: {
        once: 'An in-game wallet kept in this browser. Addresses, signatures and confirm times are generated; nothing is on chain.',
        sonra: 'An on-chain wallet isn’t in the game yet: no address, signature or transaction is shown or invented. You connect your account with Apple or Google, and your virtual dollars are kept on the game server.',
      },
    },
  },

  'arena.page': {
    kod: 'arena.rules.ts saf kural; eşleştirme ucu YOK',
    alanlar: {
      prototip: {
        once: 'Your opponents are bots whose PnL follows the same live price; Binance where the stream answers.',
        sonra: 'PvP Arena isn’t in the game yet: no opponents are matched. This page describes the design.',
      },
    },
  },

  'arena.board': {
    kod: 'arena tablo/ödül ucu YOK',
    alanlar: {
      prototip: {
        once: 'In-game pools: 400 H2O and 250 gold a day; in-game players. The cutoff pays H2O and gold only; board cosmetics aren’t included here.',
        sonra: 'The PvP Arena board and its rewards aren’t in the game yet; this page describes the design.',
      },
    },
  },

  'boards.unrewarded': {
    kod: 'hacim/kazanma oranı ucu YOK',
    alanlar: {
      prototip: {
        once: 'In-game players; Ranked trades only.',
        sonra: 'The volume and win-rate tabs aren’t in the game yet; this page describes the design.',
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
    kod: 'SK LFA tablo/ödül ucu YOK',
    alanlar: {
      prototip: {
        once: 'In-game pools: 400 H2O and 250 gold a day; in-game players. The cutoff pays H2O and gold only; board cosmetics aren’t included here.',
        sonra: 'The LFA board and its rewards aren’t in the game yet; this page describes the design.',
      },
    },
  },

  'mf.drops': {
    kod: 'Merge Fall ucu YOK',
    alanlar: {
      prototip: {
        once: 'Seeded rolls; the cosmetics are the same set packs use.',
        sonra: 'Design, not in the game yet: drops are rolls no one can choose, from the same cosmetics set packs use.',
      },
    },
  },

  'mf.board': {
    kod: 'Merge Fall tablo/ödül ucu YOK',
    alanlar: {
      prototip: {
        once: 'In-game pools: 400 H2O and 250 gold a day; in-game players. The cutoff pays H2O and gold only; board cosmetics aren’t included here.',
        sonra: 'The Merge Fall board and its rewards aren’t in the game yet; this page describes the design.',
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
      prototip: {
        once: 'In-game keepers and an in-game claim; nothing is on chain.',
        sonra: 'The keeper and every handoff live on the game server; nothing is on chain. Until KEYS and Primal Ancient Legendary keyboards are in the game, the throne stays empty and can’t be claimed, but its price and rules show.',
      },
    },
  },

  'legend.handoff': {
    kod: 'efsane.service.ts (efsaneyiOku · tahtiAl tek transaction + danışma kilidi · kalkanIstegi 409 SHIELD_FROM_CRAFT_ONLY · kalkanUygula protectionFor, kesim başına bir kez, sonraki kesime dek) · efsane.rules.ts claimCheck (KEYS kaynağı yoksa NO_KEYS) · efsane.kaynaklar.ts (KEYS M3-A, PAL M2: bu dalda null) · M3 S3-B (2026-09-28)',
    alanlar: {
      prototip: {
        once: 'The claim runs in this browser; the boss fight is a cinematic, the payment decides.',
        sonra: 'The claim runs on the game server in one step: the Primal Ancient Legendary burns, 0.21 KEYS is paid and the old keeper’s line closes. It stays closed until KEYS and Primal Ancient Legendary keyboards are in the game.',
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
    kod: 'efsane.service.ts (efsaneyiOku · tahtiAl tek transaction + danışma kilidi · kalkanIstegi 409 SHIELD_FROM_CRAFT_ONLY · kalkanUygula protectionFor, kesim başına bir kez, sonraki kesime dek) · efsane.rules.ts claimCheck (KEYS kaynağı yoksa NO_KEYS) · efsane.kaynaklar.ts (KEYS M3-A, PAL M2: bu dalda null) · M3 S3-B (2026-09-28)',
    alanlar: {
      prototip: {
        once: 'Added to your weight on the vote page.',
        sonra: 'On the game server the keeper’s vote weight adds the 0.21 KEYS handoff price to their keyboards’ forge KEYS.',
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
    kod: 'efsane.service.ts oneriYaz (authoredBy \'reader\' + kararRef şart) · oyVer (voteWeightKey forge + kilit + bekçinin paidKeyUnits; ağırlık 0 → NO_WEIGHT) · oylariKapat (sayım dondurulur, beraberlikte kazanan yok, SK_VOTE_RETURN bir kez) · KOSUL.advisory · scheduler sk.vote.settle \'0 0 * * 1\' · M3 S3-B',
    alanlar: {
      prototip: {
        once: 'Your keyboards’ forge KEYS, failed strikes and Satoshi’s Keyboard’s 0.21 KEYS included, plus what you lock here. The Master doesn’t count (in-game assumption).',
        sonra: 'Your keyboards’ forge KEYS plus what you lock here; the keeper adds Satoshi’s Keyboard’s 0.21 KEYS. The Master doesn’t count. No weight, no vote. Design, not in the game yet: KEYS and forged keyboards, so no one has weight today.',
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
      prototip: {
        once: 'The company’s weight shows as 0.',
        sonra: 'The company has no weight on the game server: only players’ keyboards and locks count.',
      },
    },
  },

  'vote.markets': {
    kod: 'efsane.service.ts oneriYaz (authoredBy \'reader\' + kararRef şart) · oyVer (voteWeightKey forge + kilit + bekçinin paidKeyUnits; ağırlık 0 → NO_WEIGHT) · oylariKapat (sayım dondurulur, beraberlikte kazanan yok, SK_VOTE_RETURN bir kez) · KOSUL.advisory · scheduler sk.vote.settle \'0 0 * * 1\' · M3 S3-B',
    alanlar: {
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
          'The reward is born when the invited player actually starts playing, not when they sign up: their account is linked and they play their first real game after accepting your code.',
          'A bot that never plays earns nothing, and a guest account gets no code of its own until it links.',
        ],
      },
      prototip: {
        once: 'In-game friends sign up after 6 seconds and start playing after 14; then you both get 100 gold (in-game amount).',
        sonra: 'On the game server: your code arrives once your account is linked. A friend enters it once. They count as joined when their account is linked, and as playing after their first arcade round, strike or position. Then you both get 100 gold, once. No purchase is ever required.',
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
          'Design, not in the game yet: your friend claims it in Jupiter Mobile, which creates their wallet, and enters the game with it. Invite gold still comes when they start playing.',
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
    kod: 'M3 · S4-A (2026-09-28): sk-arcade/arcade-tur.rules.ts YAYIN_HAVUZLARI (22 config, 16 yayında; SIM: listelenmez — D2) · arcade.service.ts havuzlariOku (live = taze tik + hisse seansı) · board (bugünün kârı, ödül YOK — S3-A)',
    alanlar: {
      nasil: {
        once: [
          '22 pools: 1-minute rounds on BTC and SOL, 5- and 15-minute rounds on all ten markets; the six stock pools pause while the US exchange is closed.',
          'The same virtual dollar balance as Fun, Ranked and manipulation mode.',
          'Its own leaderboard pays H2O, gold, cosmetics and prestige NFTs, like every Fun module. No KEYS.',
          'Chance is part of the fun.',
        ],
        sonra: [
          '22 pools in the design: 1-minute rounds on BTC and SOL, 5- and 15-minute rounds on all ten markets. Today 16 are listed: the SpaceX, KEYS and H2O pools wait for a real price feed, and the four stock pools take entries only while the US exchange is open.',
          'The same virtual dollar balance as Fun, Ranked and manipulation mode.',
          'Design, not in the game yet: its own leaderboard paying H2O, gold, cosmetics and prestige NFTs, like every Fun module. No KEYS. Today the board ranks the day’s profit and pays nothing.',
          'Chance is part of the fun.',
        ],
      },
      prototip: {
        once: 'In-game crowd stakes and an in-game leaderboard (400 H2O and 250 gold a day, no NFTs); live Binance prices for seven markets, labeled in-game prices for SpaceX, KEYS and H2O.',
        sonra: 'On the game server: 16 pools on Binance markets, each on its own clock, shared by every player; a pool whose live price isn’t flowing shows OFFLINE and takes no entries. The Arcade board ranks today’s real profit; its rewards aren’t in the game yet.',
      },
    },
  },

  'arcade.stocks': {
    kod: 'M3 · S4-A: arcade-tur.rules.ts turAcilabilirMi (us-market.rules.ts usMarketOpen kilit→kapanış) · arcade.fiyat.ts market:ticks:AAPL/NVDA (akış sunucuda YOK → OFFLINE) · SPCX SIM: listelenmez',
    alanlar: {
      nedir: {
        once: 'Apple, NVIDIA and SpaceX rounds run only while the US exchange is open.',
        sonra: 'Apple and NVIDIA pools take entries only while the US exchange is open; SpaceX waits for a real price feed.',
      },
      prototip: {
        once: 'New York time from the time zone database; exchange holidays aren’t modeled; the presenter can open the exchange.',
        sonra: 'The Apple and NVIDIA pools are listed on the game server and take entries only in session hours, and only while a live bStocks price is flowing. Today no such feed reaches the server, so they show OFFLINE. Exchange holidays aren’t modeled.',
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
    kod: 'SIM: SPCX/KEYS/H2O yayında değil (arcade-tur.rules.ts pazarSimMi — D2; h.42)',
    alanlar: {
      nedir: {
        once: 'KEYS, H2O and SpaceX trade in thin pools.',
        sonra: 'Design, not in the game yet: KEYS, H2O and SpaceX trade in thin pools.',
      },
      prototip: {
        once: 'In-game prices, labeled IN-GAME.',
        sonra: 'These pools aren’t in the game yet: the markets have no real price feed, so they aren’t listed. They appear the day a real feed exists.',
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
    kod: 'M3 · S4-A: GET /sk/arcade/board?window=today (UTC günü, SkArcadeEntry.profit toplamı, ilk 100, yalnız hesaplar) · ödül ve kesim penceresi S3-A',
    alanlar: {
      nasil: {
        once: [
          'Resets at the daily cutoff.',
          'Pays H2O and gold on the same steep 1/rank curve; the product adds cosmetics and prestige NFTs, like every Fun module.',
          'Arcade profit never counts toward Ranked’s KEYS lanes.',
        ],
        sonra: [
          'Today’s window is the UTC day. Design, not in the game yet: resetting at the daily cutoff.',
          'Design, not in the game yet: H2O and gold on the same steep 1/rank curve, plus cosmetics and prestige NFTs, like every Fun module.',
          'Arcade profit never counts toward Ranked’s KEYS lanes.',
        ],
      },
      prototip: {
        once: 'In-game pools: 400 H2O and 250 gold a day to the top 100; 1,400 in-game players join as the day goes on.',
        sonra: 'On the game server: real players ranked by today’s settled profit, top 100. No rewards are paid yet.',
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

  // M3-S4-B (2026-09-28): olay piyasası PARIMUTUEL kuruldu (`sk-etkinlik`,
  // yalnız crypto-line); $1'lık YES/NO sözleşmesi kurulmadı — contract tasarım kalır.
  'events.page': {
    kod: 'sk-etkinlik/etkinlik.rules.ts (ETKINLIK_MIKTARLARI 10/50/100/250 · ETKINLIK_PENCERE_MS 12 s · cizgi = cryptoMarket · bolustur = arcade settle + D1 iade) · etkinlik.service.ts (canlı fiyat yoksa kurulmaz / PRICE_OFFLINE / VOID + iade) · semboller CRYPTO_LINES (BTC, ETH, SOL)',
    alanlar: {
      nedir: {
        once: 'Jupiter Predict’s sports, economics and crypto events inside the Arcade.',
        sonra: 'Crypto line events inside the Arcade: will BTC, ETH or SOL finish above a line? Jupiter Predict’s sports and economics events are a design, not in the game yet.',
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
          'The 30-minute trial clock and the Ancient and Legendary trials aren’t in the game yet.',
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

  // ── Terminal grubu · "IN THIS GAME" satırları 2.0 sunucusuna (dal `sk-tr-terminal`, 2026-09-29) ──
  // #26'nın ayrılan 10 prototip alanı (tarayıcı, Web Worker, HMAC seans sırrı, uydurma 3.000 oyuncu) +
  // aynı sayfalarda koda uymayan cümleler (kline geçmişi, IN-GAME yedek fiyat, bakiye paydalı tahta, SK·AI nabzı,
  // ödül/deneme/ay sonu özeti). Kurulmamış olan "Design, not in the game yet:" işaretli (E-S kuralı). Yeni marka
  // adı eklenmedi (KARAR 22). TR eşi info-tr/terminal.icerik.tr.json elle, aynı anlam. Nöbet: prototip-dili.test.ts.
  'terminal.chart': {
    kod: 'IOS SKFiyatGrafigi.swift (GET /market/chart interval 1m → market.service getChart: Redis `market:ticks:<SYM>:1m`, Binance trade akışından sunucunun kaydı; canlı tik son mumu günceller; LightweightChartsIOS) · terminal.fiyat.ts TAZE_MS 5 s (OFFLINE, uydurma nokta yok)',
    alanlar: {
      nasil: {
        once: [
          'History comes from Binance klines; each new trade then updates the live candle.',
          'Your entry is a solid line; liquidation and take-profit are dashed; stop-loss and trailing stop are dotted.',
          'Up candles are cool blue, down candles are ember. No green anywhere.',
        ],
        sonra: [
          'History comes from the game server’s own record of Binance’s live trades; each new trade then updates the live candle.',
          'Your entry is a solid line; liquidation and take-profit are dashed; stop-loss and trailing stop are dotted.',
          'Up candles are cool blue, down candles are ember. No green anywhere.',
        ],
      },
      prototip: {
        once: 'Binance public klines and aggTrade stream, drawn with TradingView’s open-source Lightweight Charts. OFFLINE if Binance is unreachable; no history is invented.',
        sonra: 'Binance’s live trade stream as the game server records it, drawn with TradingView’s open-source Lightweight Charts. When the stream stops, the price shows OFFLINE and no candle is invented.',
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
    kod: 'terminal.rules.ts K3 FUN_KALDIRACI = leverageOf(\'standard\', 0) = 1,0× · VARSAYILAN_KLAVYE \'std-default\' (SK klavyesi sunucuda M2\'ye dek YOK) · istemci kaldıraç göndermez',
    alanlar: {
      prototip: {
        once: 'In-game keyboards in this browser.',
        sonra: 'Today the game server gives you one keyboard, Standard +0, so every position opens at 1.0x. Design, not in the game yet: the rest of the ladder.',
      },
    },
  },

  'terminal.equip': {
    kod: 'terminal.rules.ts K3 VARSAYILAN_KLAVYE (tek yuva) · klavye/kuşanma/deneme/su bloğu ucu YOK',
    alanlar: {
      prototip: {
        once: 'Keyboards are kept in this browser. The waterblock, which raises a keyboard’s one-position cap, isn’t built yet.',
        sonra: 'Today you have one keyboard on the game server, Standard +0, so there is nothing to switch yet. Design, not in the game yet: several keyboards, trial keyboards and the waterblock that raises a keyboard’s one-position cap.',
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
    kod: 'terminal.service.ts pozisyonAc (ActiveMission satırı SK_1; VARSAYILAN_KLAVYE\'de açık varsa 409 POSITION_OPEN) · pozisyonlar (GET /positions)',
    alanlar: {
      prototip: {
        once: 'Stored in this browser.',
        sonra: 'Kept on the game server. Today you have one keyboard there, so one position is open at a time.',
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
    kod: 'terminal.service.ts tahta (SK_1 FUN CLOSED, closedAt ≥ gunBasi 00:00 UTC; oyuncu başına Σ net ÷ Σ teminat; TAHTA_SATIR 20; username) · ödül/NFT/deneme klavyesi ucu YOK',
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
          'Design, not in the game yet: rewards of H2O, gold and cosmetic and prestige NFTs. No KEYS: KEYS come only from Ranked’s cryptomarket.',
          'Design, not in the game yet: trial keyboards counting here, in Fun.',
          'No minimum trade count: a single trade can place you.',
        ],
      },
      prototip: {
        once: '3,000 in-game players computed in a Web Worker. The top 100 share 1,000 H2O and 500 gold a day on the 1/rank curve (in-game); no NFTs are paid.',
        sonra: 'Every player with a Fun trade closed since 00:00 UTC, ranked on the game server; the top 20 show by username, and the board starts over at the next 00:00 UTC. No rewards are paid yet.',
      },
    },
  },

  'terminal.heat': {
    kod: 'IOS SKKlavyeYuvasi.swift (ısı PnL %\'den, buharEsigiPct −1, istemci efekti) · sunucuda ısı yok',
    alanlar: {
      prototip: {
        once: 'CSS variables on the keyboard art, updated with the price.',
        sonra: 'Drawn on your device from your position’s live PnL; below −1% the keyboard lets off steam. It changes nothing on the game server.',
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
          'No fee comes out of winnings (Jupiter takes 1%; this game takes none).',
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
            "once": "In-game start prices: sKEYS $1.04, sH2O $0.10, 100 virtual gold $1, sPARAGON $120, sPAL $14,000, sRELIC $45. The crowd’s valuation swings in a band around them (sKEYS about −15% to +17%, sRELIC about −32% to +46%), with fading pushes on top.",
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
    kod: "piyasa.service.ts / manip.service.ts (M3-C): enstrüman = SkTokenLaunch (ACTIVE/GRADUATED/RUGGED); defter = SkManipOrder OPEN gerçek emirler, eslestir() maker fiyatı, self-trade yok; pozisyon 1,0x (K3), likidasyon egriIslemi sonrası aynı transaction; SHORT_NOT_AVAILABLE; balina = SkManipImpact en büyük 5 / 30 dk; board = SkManipRealized günlük toplam; ad servis edilmez",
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
                  "Cost: 1 gold per 1x of leverage and no H2O. Today every position is 1.0x (Standard) until keyboards arrive, so 1 gold.",
                  "Margin comes from the shared virtual dollar balance: $100, $500, $1,000 or $5,000; size = margin × leverage.",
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
