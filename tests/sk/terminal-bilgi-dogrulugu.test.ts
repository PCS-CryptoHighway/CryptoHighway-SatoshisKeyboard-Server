/**
 * Terminal ⓘ `terminal.feed` · `terminal.costs` KODA uyar (M1-D S1-c, 2026-09-27)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Terminal sunucuda kuruldu; ⓘ metni prototipin davranışını değil oyunun
 * davranışını söylemek zorunda (`tools/sk-icerik/dogruluk.mjs` başlığı,
 * Strategic Marketing S9 §6 "Yalan söylememek"). Prototipte fiyat düşünce
 * pozisyon "IN-GAME" fiyatla sürüyordu ve OFFLINE eşiği 15 s'ydi; 2.0'da
 * IN-GAME fiyat YOK ve eşik tek sayı, 5 s (not §4.5).
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  B1 — feed: IN-GAME / OYUN İÇİ fiyat iddiası ve 15 s eşiği YOK (EN + TR).
 *  B2 — feed: OFFLINE eşiği KODDAN (`TAZE_MS`) → "5 seconds" / "5 saniye";
 *       sunucunun yeniden bağlanma aralığı `binance.service` kaynağından.
 *  B3 — costs: ücret KODDAN (`SK_UCRET_BPS`) → "0.1%" / "%0,1"; 0,06 yok.
 *  B4 — costs: etki, kayma ve borç sayıları KODDAN (`MARKETS`).
 *
 * Saf test: veritabanı ve Redis yok.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { MARKET_BY_ID, SK_UCRET_BPS } from '../../src/features/sk-cekirdek/sk.config';
import { TAZE_MS } from '../../src/features/sk-terminal/terminal.fiyat';

type Sayfa = { baslik: string; nedir: string; nasil: string[]; prototip?: string; dengeler?: string[] };

const KOK = join(__dirname, '../../src/content/sk');
const oku = (yol: string): Record<string, Sayfa> =>
  (JSON.parse(readFileSync(join(KOK, yol), 'utf8')) as { sayfalar: Record<string, Sayfa> }).sayfalar;
const EN = oku('info/terminal.icerik.json');
const TR = oku('info-tr/terminal.icerik.tr.json');
const cizilen = (s: Sayfa) => [s.baslik, s.nedir, ...s.nasil, s.prototip ?? ''].join('\n');

describe('terminal ⓘ koda uyar', () => {
  it('B1 feed: IN-GAME fiyat iddiası ve 15 s eşiği yok (EN + TR)', () => {
    const en = cizilen(EN['terminal.feed']);
    const tr = cizilen(TR['terminal.feed']);
    expect(en).toMatch(/OFFLINE/); // vakum: doğru sayfa okundu
    // Rozet adı büyük harfle (IN-GAME) ve "oyun içi fiyatla sürer" iddiası yok;
    // "oyun içi yedek fiyat YOK" cümlesi bir inkârdır, iddia değil.
    expect(en).not.toMatch(/IN-GAME/);
    expect(en).not.toMatch(/run on the in-game price|15 seconds/i);
    expect(tr).not.toMatch(/OYUN İÇİ/);
    expect(tr).not.toMatch(/oyun içi fiyatla|15 saniye/i);
  });

  it('B2 feed: OFFLINE eşiği TAZE_MS, yeniden bağlanma binance.service', () => {
    const sn = TAZE_MS / 1000;
    expect(sn).toBe(5);
    expect(EN['terminal.feed'].nasil[2]).toContain(`more than ${sn} seconds old`);
    expect(TR['terminal.feed'].nasil[2]).toContain(`${sn} saniyeden eski`);
    expect(EN['terminal.feed'].nasil[3]).toMatch(/frozen/);
    expect(TR['terminal.feed'].nasil[3]).toMatch(/donar/);

    const kaynak = readFileSync(join(__dirname, '../../src/features/market/binance.service.ts'), 'utf8');
    const m = kaynak.match(/setTimeout\(startBinancePriceStream, (\d+)\)/);
    expect(m).not.toBeNull();
    const yeniden = Number(m![1]) / 1000;
    expect(EN['terminal.feed'].nasil[2]).toContain(`reconnects every ${yeniden} seconds`);
    expect(TR['terminal.feed'].nasil[2]).toContain(`${yeniden} saniyede bir yeniden bağlanır`);
  });

  it('B3 costs: ücret SK_UCRET_BPS → 0.1% / %0,1; 0,06 kalmadı', () => {
    const yuzde = SK_UCRET_BPS / 100;
    expect(yuzde).toBe(0.1);
    for (const alan of [EN['terminal.costs'].nasil[0], EN['terminal.costs'].prototip!]) {
      expect(alan).toContain(`${yuzde}%`);
      expect(alan).not.toContain('0.06');
    }
    for (const alan of [TR['terminal.costs'].nasil[0], TR['terminal.costs'].prototip!]) {
      expect(alan).toContain(`%${String(yuzde).replace('.', ',')}`);
      expect(alan).not.toContain('0,06');
    }
    expect(EN['terminal.costs'].nasil[0]).toMatch(/liquidation/i);
    expect(TR['terminal.costs'].nasil[0]).toMatch(/Likidasyon/);
  });

  it('B4 costs: etki, kayma, borç MARKETS tablosundan', () => {
    const [, etki, kayma, borc] = EN['terminal.costs'].nasil;
    const para = (n: number) => (n >= 1_000_000 ? `$${n / 1_000_000}M` : `$${n / 1_000}K`);
    const { BTC, ETH, SOL, JUP } = MARKET_BY_ID;
    expect(etki).toContain(`${para(BTC.impactUsdPerBps)} of size on BTC (${para(ETH.impactUsdPerBps)} on ETH, ${para(SOL.impactUsdPerBps)} on SOL, ${para(JUP.impactUsdPerBps)} on JUP)`);
    expect(BTC.slippageBps).toBe(ETH.slippageBps);
    expect(kayma).toContain(`${BTC.slippageBps} basis point on BTC and ETH, ${SOL.slippageBps} on SOL, ${JUP.slippageBps} on JUP`);
    expect(borc).toContain(`${BTC.borrowPctPerHour}% of size an hour on BTC, ${ETH.borrowPctPerHour}% on ETH, ${SOL.borrowPctPerHour}% on SOL, ${JUP.borrowPctPerHour}% on JUP`);
  });
});
