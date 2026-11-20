/**
 * M4 modüllerinin ⓘ'si bugünün uçlarını söyler (S5-ⓘ, 2026-10-02)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * LFA (sk-lfk), Merge Fall (sk-merge-fall) ve PvP Arena (sk-arena) M4'te
 * KURULDU; ⓘ ise hâlâ "isn't in the game yet · this page describes the design"
 * diyordu (M4-MIMARI-NOTU.md:23 "M4'te düşer"). Öte yandan kesim (sk-kesim)
 * Fun + Arcade tahtalarına H2O ve gold ÖDÜYOR, ama arcade/craft ⓘ'si "pays
 * nothing" diyordu ve `boards.play` ile çelişiyordu. Bu test metni KODA bağlar:
 * kod değişince (kaynak bağlanır, kozmetik basılır, örs açılır) burası kırmızı
 * olur ve ⓘ yeniden yazılır (AI Automation S9: "kurulmamış bir şey kurulmuş
 * gibi gösterilmez"; tersi de: kurulmuş bir şey "yok" diye anlatılmaz).
 *
 *  B1 — kuruldu: LFA/MF/Arena sayfasının "IN THIS GAME" satırı modülün
 *       yokluğunu söylemez (EN + TR).
 *  B2 — sayılar koddan: maç bankrolu, süreler, beraberlik bandı, kuyruk ve
 *       kopuş süreleri, royale koltukları, 1x ve pil, odak seansı, havuzlar.
 *  B3 — kesim kaynağı ↔ ⓘ: yalnız play + arcade bağlı → iki tahta ödenir,
 *       LFA/MF/Arena tahtaları sıralar ama ödenmez.
 *  B4 — kurulmamış parça işaretli ve koda bağlı: klavye kaldıracı, zincir.
 *       Server-3 dalgası (2026-10-02) kurulanları gerçeğe çevirdi ve burada
 *       koda bağlar: LFA + / reforge (S5-a′ M2 zarı), MF + royale kozmetiği
 *       (S5-c′ `m4.kozmetik`), KEYS harcaması (S2-k).
 *  B5 — H2O: paketlerde harcanır, IAP ile satılır, reklam miktarı koddan.
 *  B6 — TR: her "Design, not in the game yet:" TR'de "Tasarım, henüz oyunda
 *       değil:" olarak aynı dizede durur.
 *
 * Saf test: veritabanı ve Redis yok. DB'ye bağlanan modüllerin gerçeği kaynak
 * metninden okunur.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { ARENA, royaleCosmetic } from '../../src/features/sk-arena/arena.rules';
import { BUYBACK_RATE, PACK_BY_ID } from '../../src/features/sk-klavye/packs.rules';
import { STANDARD_STEPS } from '../../src/features/sk-klavye/forge.rules';
import { FOCUS_DURATIONS_S, FOCUS_OFFLINE_VOID_MS, FOCUS_STAKE_USD } from '../../src/features/sk-lfk/focus.rules';
import {
  KOPUS_VOID_MS,
  KUYRUK_SURESI_MS,
  MAC_BANKROLU_P1X,
  MAC_BATARYASI_GOLD,
  ROYALE_EN_AZ_KOLTUK,
} from '../../src/features/sk-arena/mac.rules';
import { DEMO, KEY_PER_KEYS } from '../../src/features/sk-cekirdek/sk.config';
import { keysMetni } from '../../src/features/sk-forge/engel.rules';
import { FUN_KALDIRACI } from '../../src/features/sk-terminal/terminal.rules';

type Sayfa = { baslik: string; nedir: string; nasil?: string[]; prototip?: string; dengeler?: string[] };

const KOK = join(__dirname, '../..');
const ICERIK = join(KOK, 'src/content/sk');
const grup = (yol: string): Record<string, Sayfa> =>
  (JSON.parse(readFileSync(join(ICERIK, yol), 'utf8')) as { sayfalar: Record<string, Sayfa> }).sayfalar;
const kaynak = (y: string) => readFileSync(join(KOK, y), 'utf8');

const GRUPLAR = ['lfa', 'mf', 'arena', 'arcade', 'craft', 'boards', 'bar', 'wallet'] as const;
const EN: Record<string, Sayfa> = {};
const TR: Record<string, Sayfa> = {};
for (const g of GRUPLAR) {
  Object.assign(EN, grup(`info/${g}.icerik.json`));
  Object.assign(TR, grup(`info-tr/${g}.icerik.tr.json`));
}
const cizilen = (s: Sayfa) => [s.baslik, s.nedir, ...(s.nasil ?? []), ...(s.prototip ? [s.prototip] : []), ...(s.dengeler ?? [])];
const metin = (s: Sayfa) => cizilen(s).join('\n');
const M4_SAYFALARI = Object.keys(EN).filter((k) => /^(lfa|mf|arena)\./.test(k));

const EN_TASARIM = 'Design, not in the game yet:';
const TR_TASARIM = 'Tasarım, henüz oyunda değil:';
const sure = (ms: number[]) => {
  const d = ms.map((x) => x / 60_000);
  return `${d.slice(0, -1).join(', ')} or ${d[d.length - 1]} minutes`;
};
const trSure = (ms: number[]) => {
  const d = ms.map((x) => x / 60_000);
  return `${d.slice(0, -1).join(', ')} ya da ${d[d.length - 1]} dakika`;
};

// ── B1 ────────────────────────────────────────────────────────────────────
describe('B1 — kuruldu: LFA/MF/Arena "IN THIS GAME" satırı modülün yokluğunu söylemez', () => {
  it('sayfalar bulundu', () => {
    expect(M4_SAYFALARI.length).toBeGreaterThanOrEqual(26);
  });
  it.each(M4_SAYFALARI)('%s', (k) => {
    expect(EN[k].prototip ?? '').not.toMatch(/this page describes the design/);
    expect(EN[k].prototip ?? '').not.toMatch(/no opponents? (is|are) matched/);
    expect(TR[k].prototip ?? '').not.toMatch(/bu sayfa tasarımı anlatır/);
    expect(TR[k].prototip ?? '').not.toMatch(/rakip eşlenmez/);
  });
  it.each(['lfa.focus', 'arena.duel', 'arena.royale'])('%s nedir tasarım değil', (k) => {
    expect(EN[k].nedir.startsWith(EN_TASARIM)).toBe(false);
    expect(TR[k].nedir.startsWith(TR_TASARIM)).toBe(false);
  });
});

// ── B2 ────────────────────────────────────────────────────────────────────
describe('B2 — sayılar koddan (EN + TR)', () => {
  const enDolar = `$${ARENA.balance.toLocaleString('en-US')}`;
  const trDolar = `$${ARENA.balance.toLocaleString('en-US').replace(/,/g, '.')}`;

  it('maç bankrolu ve odak payı aynı $1.000, ortak bakiyeden', () => {
    expect(MAC_BANKROLU_P1X).toBe(ARENA.balance * 100);
    expect(FOCUS_STAKE_USD).toBe(ARENA.balance);
    for (const k of ['arena.page', 'arena.duel', 'lfa.focus']) {
      expect(metin(EN[k])).toContain(enDolar);
      expect(metin(TR[k])).toContain(trDolar);
      expect(metin(EN[k])).toMatch(/shared balance/);
      expect(metin(TR[k])).toMatch(/ortak bakiye/);
    }
  });

  it('1x ve pil (FUN_KALDIRACI · funBataryasi)', () => {
    expect(FUN_KALDIRACI).toBe(1);
    // Blok 241: klavye bağı kapalıyken 1x; pil 1x'te 1 gold (bağ açıkken kaldıraçla büyür).
    expect(EN['arena.page'].nasil![1]).toMatch(new RegExp(`every match trades at ${FUN_KALDIRACI}x\\.$`));
    expect(TR['arena.page'].nasil![1]).toMatch(new RegExp(`her maç ${FUN_KALDIRACI}x oynanır\\.$`));
    expect(EN['arena.page'].nasil![2]).toContain(`so ${MAC_BATARYASI_GOLD} gold at ${FUN_KALDIRACI}x`);
    expect(TR['arena.page'].nasil![2]).toContain(`${FUN_KALDIRACI}x'te ${MAC_BATARYASI_GOLD} gold`);
    expect(EN['lfa.focus'].nasil![1]).toContain(`switches keyboards on for you, sessions trade at ${FUN_KALDIRACI}x, so it costs ${MAC_BATARYASI_GOLD} gold`);
  });

  it('düello: süreler, beraberlik bandı, kuyruk ve kopuş', () => {
    expect(EN['arena.duel'].nedir).toContain(sure([...ARENA.duelDurationsMs]));
    expect(TR['arena.duel'].nedir).toContain(trSure([...ARENA.duelDurationsMs]));
    expect(metin(EN['arena.duel'])).toContain(`within ${ARENA.drawBandPct} percentage points`);
    expect(EN['arena.duel'].prototip).toContain(`lapses after ${KUYRUK_SURESI_MS / 60_000} minutes`);
    expect(EN['arena.duel'].prototip).toContain(`no live price for ${KOPUS_VOID_MS / 1000} seconds`);
    expect(TR['arena.duel'].prototip).toContain(`${KUYRUK_SURESI_MS / 60_000} dakikada düşer`);
    expect(TR['arena.duel'].prototip).toContain(`${KOPUS_VOID_MS / 1000} saniye canlı fiyat yoksa`);
    // piyasa dönüşü royale ile aynı saat (duel.ts duelloPiyasasi = royaleMarket); S5-c′: kuyrukta seçim de var
    expect(EN['arena.duel'].nasil![0]).toContain(`pick ${ARENA.royaleMarkets.join(', ').replace(/, (\w+)$/, ' or $1')} when you queue, or take the one turning every ${ARENA.royaleEveryMs / 60_000} minutes`);
  });

  it('royale: koltuklar, takvim, en az oyuncu, kopuş', () => {
    expect(EN['arena.royale'].nedir).toContain(`Up to ${ARENA.royalePlayers} players`);
    expect(TR['arena.royale'].nedir).toContain(`En çok ${ARENA.royalePlayers} oyuncu`);
    expect(EN['arena.royale'].nasil![0]).toContain(`every ${ARENA.royaleEveryMs / 60_000} minutes`);
    expect(EN['arena.royale'].prototip).toContain(`fewer than ${ROYALE_EN_AZ_KOLTUK} players`);
    expect(TR['arena.royale'].prototip).toContain(`${ROYALE_EN_AZ_KOLTUK}'den az oyuncu`);
    expect(EN['arena.royale'].prototip).toContain(`no live price for ${KOPUS_VOID_MS / 1000} seconds`);
    expect(EN['arena.elimination'].nasil![2]).toContain(`${ARENA.royalePlayers}th in a full royale`);
  });

  it('odak seansı: süreler, coinler, kopuş', () => {
    expect(EN['lfa.focus'].nasil![0]).toContain(sure(FOCUS_DURATIONS_S.map((s) => s * 1000)));
    const coinler = /market: z\.enum\(\[([^\]]+)\]/.exec(kaynak('src/features/sk-lfk/lfk.controller.ts'))![1]
      .split(',').map((s) => s.trim().replace(/'/g, ''));
    expect(EN['lfa.focus'].nasil![0]).toContain(`Pick ${coinler.slice(0, -1).join(', ')} or ${coinler[coinler.length - 1]}`);
    expect(TR['lfa.focus'].nasil![0]).toContain(`${coinler.slice(0, -1).join(', ')} ya da ${coinler[coinler.length - 1]}`);
    expect(EN['lfa.focus'].prototip).toContain(`${FOCUS_OFFLINE_VOID_MS / 1000} seconds after the end`);
    expect(TR['lfa.focus'].prototip).toContain(`${FOCUS_OFFLINE_VOID_MS / 1000} saniye`);
  });

  it('arcade tahtası havuzu (sk.config rewards)', () => {
    const { arcadeH2OPool: h, arcadeGoldPool: g } = DEMO.rewards;
    expect(EN['arcade.board'].nasil![1]).toContain(`${h} H2O and ${g} gold a day`);
    expect(TR['arcade.board'].nasil![1]).toContain(`günde ${h} H2O ve ${g} gold`);
  });
});

// ── B3 ────────────────────────────────────────────────────────────────────
describe('B3 — kesim kaynağı ↔ ⓘ', () => {
  // sk-craft-kulvar: takma yalnız kesim.kaynak.ts'de değil; her `*.kaynak.ts` okunur (kör kalmasın).
  const bagli = ['kesim.kaynak.ts', 'kesim.craft.kaynak.ts'].flatMap((d) => [...kaynak(`src/features/sk-kesim/${d}`).matchAll(/^kaynakTak\((\w+)\)/gm)].map((m) => m[1])).sort();
  const craftKapili = /girisAcik: rankedAcikMi,/.test(kaynak('src/features/sk-kesim/kesim.craft.kaynak.ts'));

  it('kesime bağlı kaynaklar play + arcade + Craft (tradeAvg · account, girişi Ranked kapısına bağlı — kapalıyken ⓘ "Fun ve Arcade ödenir" doğru kalır; Ranked açılış dilimi ⓘ\'yi yeniden yazar)', () => {
    expect(bagli).toEqual(['ACCOUNT_KAYNAGI', 'ARCADE_KAYNAGI', 'PLAY_KAYNAGI', 'TRADE_AVG_KAYNAGI']);
    expect(craftKapili).toBe(true);
  });
  it('Fun + Arcade ödenir (craft.cutoff · arcade.* · boards.play)', () => {
    expect(EN['craft.cutoff'].nedir).toMatch(/the Fun and Arcade boards are paid/);
    expect(EN['craft.cutoff'].prototip).toMatch(/pays the Fun board and the Arcade board in H2O and gold/);
    expect(EN['arcade.page'].prototip).toMatch(/daily cutoff pays its top 100 in H2O and gold/);
    expect(EN['arcade.board'].prototip).toMatch(/daily cutoff pays them in H2O and gold/);
    expect(EN['boards.play'].nedir).toMatch(/pays two/);
    for (const k of ['craft.cutoff', 'arcade.page', 'arcade.board']) {
      expect(metin(EN[k])).not.toMatch(/pays nothing|No rewards are paid yet|rewards aren't in the game yet/);
      expect(metin(TR[k])).not.toMatch(/ödeme yapmaz|Henüz ödül ödenmez|ödül ödenmez/);
    }
  });
  it.each(['lfa.board', 'mf.board', 'arena.board'])('%s sıralar ama ödenmez', (k) => {
    expect(EN[k].prototip).toMatch(/^On the game server: real players ranked/);
    expect(EN[k].prototip).toMatch(/The daily cutoff doesn't pay this board yet\.$/);
    expect(TR[k].prototip).toMatch(/Günlük kesim bu tabloya henüz ödemez\.$/);
    expect(EN[k].nasil!.filter((s) => /H2O and gold for the top 100/.test(s)).every((s) => s.startsWith(EN_TASARIM))).toBe(true);
  });
  it('boards.play: dört tahta sıralar, ödenmez', () => {
    expect(EN['boards.play'].prototip).toMatch(/The manipulation mode, LFA, Merge Fall and PvP Arena boards rank today's players but aren't paid yet/);
  });
});

// ── B4 ────────────────────────────────────────────────────────────────────
describe('B4 — kurulmamış parça işaretli ve koda bağlı', () => {
  it('LFA + / reforge gerçek: gold önce, M2 zarı (LFK_PLUS ×1 · LFK_REFORGE ×2), adalet kaydı (S5-a′)', () => {
    const lfk = kaynak('src/features/sk-lfk/lfk.service.ts');
    expect(lfk).not.toMatch(/'FORGE_NOT_OPEN'/);
    expect(lfk).toMatch(/LFK_PLUS/);
    expect(lfk).toMatch(/LFK_REFORGE/);
    expect(lfk).toMatch(/skLfkForgeLog/);
    for (const k of ['lfa.reforge', 'lfa.plus']) {
      expect(EN[k].nedir.startsWith(EN_TASARIM)).toBe(false);
      expect(TR[k].nedir.startsWith(TR_TASARIM)).toBe(false);
      expect(metin(EN[k])).not.toMatch(/refuses/);
    }
    expect(EN['lfa.plus'].prototip).toMatch(/^On the game server: the gold is taken first, then one roll of Quantum Reforge's verifiable dice; a failed attempt keeps the item as it was/);
    expect(EN['lfa.reforge'].prototip).toMatch(/^On the game server: the gold is taken first, then two rolls of Quantum Reforge's verifiable dice; the item's reforge count goes up by one/);
    expect(TR['lfa.plus'].prototip).toMatch(/^Oyun sunucusunda: önce gold alınır, sonra Quantum Reforge'un doğrulanabilir zarı bir kez atılır/);
    expect(TR['lfa.reforge'].prototip).toMatch(/^Oyun sunucusunda: önce gold alınır, sonra Quantum Reforge'un doğrulanabilir zarı iki kez atılır/);
    // Sayfada yalnız NFT tasarım kalır; + / reforge ve seri no gerçek.
    expect(EN['lfa.page'].nasil![3].split(EN_TASARIM)[1]).toBe(' converting them to NFTs with H2O.');
    expect(EN['lfa.items'].nasil![4]).toMatch(/^A dropped item carries its season and a serial number/);
    expect(kaynak('src/features/sk-lfk/lfk.service.ts')).toMatch(/serialCounter/);
  });
  it('Merge Fall kozmetiği bitişte basılır (EARNED_DROP; katalog yoksa PENDING_M2 bekler)', () => {
    expect(kaynak('src/features/sk-merge-fall/merge-fall.service.ts')).toMatch(/kozmetikleriBas/);
    expect(kaynak('src/features/sk-arena/m4.kozmetik.ts')).toMatch(/EARNED_DROP/);
    expect(EN['mf.drops'].prototip).toMatch(/the cosmetic is added to your inventory when the game ends\. A void game drops nothing\.$/);
    expect(EN['mf.drops'].nasil![3]).toBe('The cosmetic lands in your inventory as an in-game item when the game ends. Design, not in the game yet: converting it to an NFT with H2O.');
    expect(TR['mf.drops'].nasil![3]).toMatch(/^Kozmetik oyun bitince envanterine oyun içi eşya olarak iner\./);
  });
  it('royale kürsüsü kozmetiği basılır: 1. epic, 2.–3. rare (EARNED_RANK)', () => {
    expect([1, 2, 3, 4].map(royaleCosmetic)).toEqual(['epic', 'rare', 'rare', null]);
    expect(kaynak('src/features/sk-arena/m4.kozmetik.ts')).toMatch(/EARNED_RANK/);
    expect(EN['arena.rewards'].nasil![1]).toBe('The winner gets an epic cosmetic, 2nd and 3rd a rare one, added to the inventory when the royale ends.');
    expect(EN['arena.rewards'].nedir).toMatch(/^Gold for every match and cosmetics for the Royale podium\./); // #421: #332 Royale özel ad (KARAR 121)
    expect(EN['arena.page'].nasil![4]).toMatch(/^Rewards today: gold for every match and cosmetics for the Royale podium\./);
    for (const k of ['arena.rewards', 'arena.page']) expect(metin(EN[k])).not.toMatch(/no cosmetic is given|Podium cosmetics .* aren't paid/);
  });
  it('düello piyasası: kuyrukta BTC/ETH/SOL seçimi ya da 10 dk rotasyon; rövanş (S5-c′)', () => {
    expect(kaynak('src/features/sk-arena/queue.ts')).toMatch(/DUELLO_PIYASALARI/);
    expect(EN['arena.duel'].nasil![0]).toMatch(/^Same market, same \$1,000 balance: pick BTC, ETH or SOL when you queue, or take the one turning every 10 minutes\./);
    expect(TR['arena.duel'].nasil![0]).toMatch(/kuyruğa girerken BTC, ETH ya da SOL seç/);
  });
  it('Blok 241: klavye kaldıracı tasarım değil — kuşanılı klavye bağı (SK_TERMINAL_KLAVYE_ENABLED) arkasında; kapalıyken 1x', () => {
    expect(kaynak('src/features/sk-lfk/lfk.klavye.ts')).toMatch(/KLAVYE_BAG_BAYRAGI = SK_TERMINAL_KLAVYE_BAYRAGI/);
    expect(kaynak('src/features/sk-arena/mac.klavye.ts')).toMatch(/SK_TERMINAL_KLAVYE_BAYRAGI/);
    for (const [k, i] of [['arena.duel', 0], ['lfa.focus', 1]] as const) {
      expect(EN[k].nasil![i]).not.toContain(EN_TASARIM);
      expect(EN[k].nasil![i]).toMatch(new RegExp(`switches keyboards on for you, (both|sessions) trade at ${FUN_KALDIRACI}x`));
      expect(TR[k].nasil![i]).toMatch(/klavyeleri senin için açmadıysa/);
    }
    for (const k of ['arena.page', 'lfa.focus'] as const) {
      expect(EN[k].dengeler![0]).toMatch(/^Once the game server switches keyboards on, leverage comes from keyboards/);
      expect(TR[k].dengeler![0]).toMatch(/^Oyun sunucusu klavyeleri açınca kaldıraç klavyeden gelir;/);
    }
  });
  it('Blok 241: arena.page maç kaldıracı kuşanılı klavyeden, deneme dahil; bağ kapalıyken 1x (mac.klavye)', () => {
    const src = kaynak('src/features/sk-arena/mac.klavye.ts');
    expect(src).toMatch(/SK_TERMINAL_KLAVYE_BAYRAGI/);
    expect(src).toMatch(/trialIsle/);
    expect(EN['arena.page'].nasil![1]).toMatch(/^Like every Fun module, a match takes the leverage of the keyboard you have equipped, trial keyboards included while they last\./);
    expect(TR['arena.page'].nasil![1]).toMatch(/deneme klavyeleri de sürdükleri sürece\./);
  });
  it('zincir yok: cüzdan adresi ve zincir kütüphanesi yok', () => {
    expect(kaynak('src/features/sk-cuzdan/cuzdan.service.ts')).toMatch(/SAHTE ADRES YOK/);
    expect(kaynak('package.json')).not.toMatch(/@solana\/web3\.js|@metaplex/);
    expect(EN['bar.wallet'].nasil![0].startsWith(EN_TASARIM)).toBe(true);
    expect(EN['bar.wallet'].prototip).toMatch(/There is no wallet address yet, and nothing is read or signed on-chain\./);
    expect(EN['bar.h2o'].prototip).toMatch(/The Solana token isn't in the game yet\./);
    expect(EN['craft.cutoff'].nasil![0]).toMatch(new RegExp(`${EN_TASARIM} KEYS and H2O landing in the winner's on-chain wallet`));
  });
  it('wallet.keys KEYS\'i anlatır (orkestra 2026-10-02): oyun içi key defteri, yalnız kesim basar, KEYS şeridi bağlı değil', () => {
    expect(KEY_PER_KEYS).toBe(100_000_000);
    expect(EN['wallet.keys'].baslik).toBe('KEYS · Satoshi\'s Keys');
    expect(TR['wallet.keys'].baslik).toBe('KEYS · Satoshi\'s Keys');
    expect(EN['wallet.keys'].nasil![0]).toContain(`1 KEYS = ${KEY_PER_KEYS.toLocaleString('en-US')} key`);
    const yasak = /KEYS_FORBIDDEN_SOURCES[^;]*new Set\(\[([^\]]+)\]/.exec(kaynak('src/features/memoryCore/economy.service.ts'))![1];
    for (const k of ['IAP', 'TOPUP', 'CARAVAN', 'AD_SSV']) expect(yasak).toContain(`'${k}'`);
    expect(EN['wallet.keys'].nedir).toMatch(/earned only from leaderboard rewards\.$/);
    expect(EN['wallet.keys'].nasil![1]).toMatch(/^No purchase, ad or shop can add KEYS, and no lane pays KEYS today\./);
    expect(EN['wallet.keys'].prototip).toMatch(/no KEYS lane is connected yet/);
    // S2-k: KEYS bugün harcanır — Paragon dönüşümünden itibaren reforge + paketler; geri alım KEYS'te.
    expect(STANDARD_STEPS).toBe(10);
    const [sc, co] = [PACK_BY_ID.scroll, PACK_BY_ID.cosmetic];
    // KARAR 79 (c): kesirli KEYS tutarı ⓘ'de tek biçimleyicinin 4 hanesiyle
    const keys = (k: number) => keysMetni(Math.round(k * KEY_PER_KEYS), 'en');
    expect(EN['wallet.keys'].nasil![2]).toBe(
      `Spent today on Quantum Reforge steps from the Paragon transformation on (Standard's ${STANDARD_STEPS} levels cost none) and on packs: ${keys(sc.price.keys)} for a ${sc.name}, ${keys(co.price.keys).replace(' KEYS', '')} for a ${co.name}, plus a ${keys(sc.chainFee.keys)} fee; spent KEYS leave your balance for good. Packs show the KEYS column only while a ranking that pays KEYS is open. Design, not in the game yet: spent KEYS joining the company's stock for sale.`,
    );
    // KARAR 55: "yalnız KEYS ödeyen sıralama açıkken" cümlesi koda bağlı — tek yüklem, katalog onu okur.
    expect(kaynak('src/features/sk-kesim/kesim.kaynak.ts')).toMatch(/export async function keysKazanilir\(\): Promise<boolean>/);
    expect(kaynak('src/features/sk-paket/paket.service.ts')).toMatch(/keysKazanilir\(\),\n  \]\);\n  return paketKatalogu\([^)]*, keysAcik\);/);
    expect(TR['wallet.keys'].nasil![2]).toContain('Paketler KEYS sütununu yalnız KEYS ödeyen bir sıralama açıkken gösterir.');
    expect(co.chainFee.keys).toBe(sc.chainFee.keys);
    expect(TR['wallet.keys'].nasil![2]).toMatch(/^Bugün Paragon dönüşümünden itibaren Quantum Reforge adımlarına/);
    expect(EN['wallet.keys'].prototip).toContain(`returns ${Math.round(BUYBACK_RATE * 100)}% in KEYS`);
    expect(kaynak('src/features/sk-paket/paket.service.ts')).toMatch(/deltaKeyUnits/);
    expect(EN['wallet.keys'].nasil![3].startsWith(EN_TASARIM)).toBe(true);
    expect(metin(EN['wallet.keys'])).not.toMatch(/H2O/);
  });
});

// ── B5 ────────────────────────────────────────────────────────────────────
describe('B5 — H2O: paketlerde harcanır, IAP ile satılır', () => {
  it('iki ondalık (para.rules H2O_UNIT_SCALE) · satılmaz · H2O ile geri alım (wallet.keys\'ten taşındı)', () => {
    expect(kaynak('src/features/sk-cekirdek/para.rules.ts')).toMatch(/H2O_UNIT_SCALE = 100/);
    expect(EN['bar.h2o'].prototip).toMatch(/kept in hundredths and shown with two decimals, like 1\.25 H2O/);
    expect(TR['bar.h2o'].prototip).toMatch(/iki ondalıkla gösterilen oyun içi bir bakiye, örneğin 1,25 H2O/);
    expect(EN['bar.h2o'].prototip).toMatch(/it can't be sold to other players or on the Item Terminal/);
    expect(EN['bar.h2o'].prototip).toMatch(/a pack opened with H2O sells back in H2O/);
  });
  it('harcama yeri koddan (paket ücreti H2O düşer)', () => {
    const paket = kaynak('src/features/sk-paket/paket.service.ts');
    expect(paket).toMatch(/PARA_ESYASI[^=]*= \{[^}]*h2o: 'H2O'/);
    expect(paket).toMatch(/consumeUserItemByCode\(tx, uid, PARA_ESYASI\[para\], miktar\)/);
    expect(EN['bar.h2o'].nasil![0]).toMatch(/^Spent today on scroll and cosmetic packs\./);
    expect(EN['bar.h2o'].prototip).toMatch(/scroll and cosmetic packs spend it/);
  });
  it('IAP teslimi ve tohum ürünleri koddan', () => {
    expect(kaynak('src/features/purchase/purchase.service.ts')).toMatch(/SK_H2O_TOPUP/);
    const h2o = (JSON.parse(kaynak('src/seed/topup.seed.json')) as { currency: string }[]).filter((t) => t.currency === 'H2O');
    expect(h2o.length).toBeGreaterThan(0);
    expect(EN['bar.h2o'].nasil![2]).toMatch(/App Store purchases/);
    expect(TR['bar.h2o'].nasil![2]).toMatch(/App Store satın almalarından/);
  });
  it('ödüllü reklam miktarı koddan (sk_h2o_daily)', () => {
    const m = /sk_h2o_daily: \{[^}]*rewardH2o: (\d+), dailyCap: (\d+)/.exec(kaynak('src/features/caravan/ad-reward/caravan.ad-reward.service.ts'))!;
    expect(EN['bar.h2o'].nasil![2]).toContain(`rewarded ads (${m[1]} H2O, up to ${m[2]} a day)`);
    expect(TR['bar.h2o'].nasil![2]).toContain(`ödüllü reklamdan (${m[1]} H2O, günde en çok ${m[2]})`);
  });
});

// ── B6 ────────────────────────────────────────────────────────────────────
describe('B6 — TR tasarım işareti EN ile aynı dizede', () => {
  it.each(Object.keys(EN))('%s', (k) => {
    const en = cizilen(EN[k]).map((s) => s.split(EN_TASARIM).length - 1);
    const tr = cizilen(TR[k]).map((s) => s.split(TR_TASARIM).length - 1);
    expect(tr).toEqual(en);
  });
});
