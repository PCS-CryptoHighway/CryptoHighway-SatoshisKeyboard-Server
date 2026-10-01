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
 *  B4 — kurulmamış parça işaretli ve koda bağlı: LFA + / reforge (409),
 *       MF kozmetiği (PENDING_M2), royale kozmetiği, klavye kaldıracı, zincir.
 *  B5 — H2O: paketlerde harcanır, IAP ile satılır, reklam miktarı koddan.
 *  B6 — TR: her "Design, not in the game yet:" TR'de "Tasarım, henüz oyunda
 *       değil:" olarak aynı dizede durur.
 *
 * Saf test: veritabanı ve Redis yok. DB'ye bağlanan modüllerin gerçeği kaynak
 * metninden okunur.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { ARENA } from '../../src/features/sk-arena/arena.rules';
import { FOCUS_DURATIONS_S, FOCUS_OFFLINE_VOID_MS, FOCUS_STAKE_USD } from '../../src/features/sk-lfk/focus.rules';
import {
  KOPUS_VOID_MS,
  KUYRUK_SURESI_MS,
  MAC_BANKROLU_P1X,
  MAC_BATARYASI_GOLD,
  ROYALE_EN_AZ_KOLTUK,
} from '../../src/features/sk-arena/mac.rules';
import { DEMO, KEY_PER_KEYS } from '../../src/features/sk-cekirdek/sk.config';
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
    expect(EN['arena.page'].nasil![1]).toMatch(new RegExp(`^Every match trades at ${FUN_KALDIRACI}x today\\.`));
    expect(EN['arena.page'].nasil![2]).toContain(`so ${MAC_BATARYASI_GOLD} gold today`);
    expect(TR['arena.page'].nasil![2]).toContain(`bugün ${MAC_BATARYASI_GOLD} gold`);
    expect(EN['lfa.focus'].nasil![1]).toContain(`trade at ${FUN_KALDIRACI}x today, so it costs ${MAC_BATARYASI_GOLD} gold`);
  });

  it('düello: süreler, beraberlik bandı, kuyruk ve kopuş', () => {
    expect(EN['arena.duel'].nedir).toContain(sure([...ARENA.duelDurationsMs]));
    expect(TR['arena.duel'].nedir).toContain(trSure([...ARENA.duelDurationsMs]));
    expect(metin(EN['arena.duel'])).toContain(`within ${ARENA.drawBandPct} percentage points`);
    expect(EN['arena.duel'].prototip).toContain(`lapses after ${KUYRUK_SURESI_MS / 60_000} minutes`);
    expect(EN['arena.duel'].prototip).toContain(`no live price for ${KOPUS_VOID_MS / 1000} seconds`);
    expect(TR['arena.duel'].prototip).toContain(`${KUYRUK_SURESI_MS / 60_000} dakikada düşer`);
    expect(TR['arena.duel'].prototip).toContain(`${KOPUS_VOID_MS / 1000} saniye canlı fiyat yoksa`);
    // piyasa dönüşü royale ile aynı saat (duel.ts duelloPiyasasi = royaleMarket)
    expect(EN['arena.duel'].nasil![0]).toContain(`${ARENA.royaleMarkets.join(', ').replace(/, (\w+)$/, ' or $1')}, turning every ${ARENA.royaleEveryMs / 60_000} minutes`);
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
  const bagli = [...kaynak('src/features/sk-kesim/kesim.kaynak.ts').matchAll(/^kaynakTak\((\w+)\)/gm)].map((m) => m[1]).sort();

  it('kesime bağlı kaynaklar yalnız play + arcade (değişirse ⓘ yeniden yazılır)', () => {
    expect(bagli).toEqual(['ARCADE_KAYNAGI', 'PLAY_KAYNAGI']);
  });
  it('Fun + Arcade ödenir (craft.cutoff · arcade.* · boards.play)', () => {
    expect(EN['craft.cutoff'].nedir).toMatch(/the Fun and Arcade boards are paid/);
    expect(EN['craft.cutoff'].prototip).toMatch(/pays the Fun board and the Arcade board in H2O and gold/);
    expect(EN['arcade.page'].prototip).toMatch(/daily cutoff pays its top 100 in H2O and gold/);
    expect(EN['arcade.board'].prototip).toMatch(/daily cutoff pays them in H2O and gold/);
    expect(EN['boards.play'].nedir).toMatch(/pays two/);
    for (const k of ['craft.cutoff', 'arcade.page', 'arcade.board']) {
      expect(metin(EN[k])).not.toMatch(/pays nothing|No rewards are paid yet|rewards aren’t in the game yet/);
      expect(metin(TR[k])).not.toMatch(/ödeme yapmaz|Henüz ödül ödenmez|ödül ödenmez/);
    }
  });
  it.each(['lfa.board', 'mf.board', 'arena.board'])('%s sıralar ama ödenmez', (k) => {
    expect(EN[k].prototip).toMatch(/^On the game server: real players ranked/);
    expect(EN[k].prototip).toMatch(/The daily cutoff doesn’t pay this board yet\.$/);
    expect(TR[k].prototip).toMatch(/Günlük kesim bu tabloya henüz ödemez\.$/);
    expect(EN[k].nasil!.filter((s) => /H2O and gold for the top 100/.test(s)).every((s) => s.startsWith(EN_TASARIM))).toBe(true);
  });
  it('boards.play: dört tahta sıralar, ödenmez', () => {
    expect(EN['boards.play'].prototip).toMatch(/The manipulation mode, LFA, Merge Fall and PvP Arena boards rank today’s players but aren’t paid yet/);
  });
});

// ── B4 ────────────────────────────────────────────────────────────────────
describe('B4 — kurulmamış parça işaretli ve koda bağlı', () => {
  it('LFA + / reforge örsü kapalı (409 FORGE_NOT_OPEN)', () => {
    expect(kaynak('src/features/sk-lfk/lfk.service.ts')).toMatch(/'FORGE_NOT_OPEN'/);
    for (const k of ['lfa.reforge', 'lfa.plus']) {
      expect(EN[k].nedir.startsWith(EN_TASARIM)).toBe(true);
      expect(TR[k].nedir.startsWith(TR_TASARIM)).toBe(true);
      expect(EN[k].prototip).toMatch(/(isn’t|aren’t) in the game yet: the game server refuses (it|them), and nothing is charged or rolled\./);
    }
  });
  it('Merge Fall kozmetiği basılmıyor (PENDING_M2)', () => {
    expect(kaynak('src/features/sk-merge-fall/merge-fall.service.ts')).toMatch(/PENDING_M2/);
    expect(EN['mf.drops'].prototip).toMatch(/The cosmetic isn’t given to your inventory yet\.$/);
    expect(EN['mf.drops'].nasil![3].startsWith(EN_TASARIM)).toBe(true);
  });
  it('royale kozmetiği yalnız kayıt (sk-arena SK_COSMETIC basmaz)', () => {
    for (const f of ['royale.ts', 'mac.service.ts', 'duel.ts']) {
      expect(kaynak(`src/features/sk-arena/${f}`)).not.toMatch(/SK_COSMETIC/);
    }
    expect(EN['arena.rewards'].nasil![1].startsWith(EN_TASARIM)).toBe(true);
    expect(EN['arena.rewards'].nasil![1]).toMatch(/no cosmetic is given/);
  });
  it('klavye kaldıracı tasarım (FUN_KALDIRACI sabit)', () => {
    for (const [k, i] of [['arena.page', 1], ['arena.duel', 0], ['lfa.focus', 1]] as const) {
      expect(EN[k].nasil![i]).toMatch(new RegExp(`${EN_TASARIM} .*keyboard`));
    }
  });
  it('zincir yok: cüzdan adresi ve zincir kütüphanesi yok', () => {
    expect(kaynak('src/features/sk-cuzdan/cuzdan.service.ts')).toMatch(/SAHTE ADRES YOK/);
    expect(kaynak('package.json')).not.toMatch(/@solana\/web3\.js|@metaplex/);
    expect(EN['bar.wallet'].nasil![0].startsWith(EN_TASARIM)).toBe(true);
    expect(EN['bar.wallet'].prototip).toMatch(/There is no wallet address yet, and nothing is read or signed on-chain\./);
    expect(EN['bar.h2o'].prototip).toMatch(/The Solana token isn’t in the game yet\./);
    expect(EN['craft.cutoff'].nasil![0]).toMatch(new RegExp(`${EN_TASARIM} KEYS and H2O landing in the winner’s on-chain wallet`));
  });
  it('wallet.keys KEYS’i anlatır (orkestra 2026-10-02): oyun içi key defteri, yalnız kesim basar, KEYS şeridi bağlı değil', () => {
    expect(KEY_PER_KEYS).toBe(100_000_000);
    expect(EN['wallet.keys'].baslik).toBe('KEYS · Satoshi’s Keys');
    expect(TR['wallet.keys'].baslik).toBe('KEYS · Satoshi’s Keys');
    expect(EN['wallet.keys'].nasil![0]).toContain(`1 KEYS = ${KEY_PER_KEYS.toLocaleString('en-US')} key`);
    const yasak = /KEYS_FORBIDDEN_SOURCES[^;]*new Set\(\[([^\]]+)\]/.exec(kaynak('src/features/memoryCore/economy.service.ts'))![1];
    for (const k of ['IAP', 'TOPUP', 'CARAVAN', 'AD_SSV']) expect(yasak).toContain(`'${k}'`);
    expect(EN['wallet.keys'].nedir).toMatch(/earned only from leaderboard rewards\.$/);
    expect(EN['wallet.keys'].nasil![1]).toMatch(/^No purchase, ad or shop can add KEYS, and no lane pays KEYS today\./);
    expect(EN['wallet.keys'].prototip).toMatch(/no KEYS lane is connected yet/);
    for (const i of [2, 3]) expect(EN['wallet.keys'].nasil![i].startsWith(EN_TASARIM)).toBe(true);
    expect(metin(EN['wallet.keys'])).not.toMatch(/H2O/);
  });
});

// ── B5 ────────────────────────────────────────────────────────────────────
describe('B5 — H2O: paketlerde harcanır, IAP ile satılır', () => {
  it('iki ondalık (para.rules H2O_UNIT_SCALE) · satılmaz · H2O ile geri alım (wallet.keys’ten taşındı)', () => {
    expect(kaynak('src/features/sk-cekirdek/para.rules.ts')).toMatch(/H2O_UNIT_SCALE = 100/);
    expect(EN['bar.h2o'].prototip).toMatch(/kept in hundredths and shown with two decimals, like 1\.25 H2O/);
    expect(TR['bar.h2o'].prototip).toMatch(/iki ondalıkla gösterilen oyun içi bir bakiye, örneğin 1,25 H2O/);
    expect(EN['bar.h2o'].prototip).toMatch(/it can’t be sold to other players or on the Item Terminal/);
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
