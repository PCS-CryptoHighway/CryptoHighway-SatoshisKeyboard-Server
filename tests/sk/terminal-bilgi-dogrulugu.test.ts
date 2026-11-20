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
 * 2026-09-29 (`sk-tr-terminal`): kalan 10 "IN THIS GAME" satırı + aynı
 * sayfalardaki koda uymayan cümleler 2.0 sunucusuna yazıldı (`dogruluk.mjs`).
 *  B5 — kaldıraç/yön/pil: `FUN_KALDIRACI` ve `funBataryasi` KODDAN; Ranked kapalı.
 *  B6 — piyasalar: `TERMINAL_PAZARLARI` KODDAN; yedek (IN-GAME) fiyat iddiası yok.
 *  B7 — imza: `IMZA_SURUMU` Ed25519; HMAC / seans sırrı / tarayıcı yok (bütün grup).
 *  B8 — tahta: `TAHTA_SATIR` ve kesim havuzu (`DEMO.rewards` play) KODDAN;
 *       payda teminat, bakiye değil (S3-A kesimi aynı ölçüyle öder).
 *  B9 — kurulmamış olan tasarım işaretli (SK·AI nabzı, NFT ödülü, deneme, kesim yayını).
 *
 * Saf test: veritabanı ve Redis yok.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { DEMO, MARKET_BY_ID, SK_UCRET_BPS } from '../../src/features/sk-cekirdek/sk.config';
import { kaldiracMetni } from '../../src/features/sk-cekirdek/sayi.rules';
import { TAZE_MS } from '../../src/features/sk-terminal/terminal.fiyat';
import { RETRY_AFTER_TAVAN_MS, YENIDEN_JITTER, binanceYenidenBaglanmaMs, yenidenBaglanmaGecikmesi } from '../../src/features/market/binance.service';
import { IMZA_SURUMU } from '../../src/features/sk-terminal/terminal.imza';
import { FUN_KALDIRACI, TERMINAL_PAZARLARI, funBataryasi } from '../../src/features/sk-terminal/terminal.rules';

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

    // #389 · X418 sonrası yeniden bağlanma sabit aralık değil, artan bekleme: tek zamanlayıcı
    // `yenidenBaglanmayiPlanla` gecikmeyi `yenidenBaglanmaGecikmesi(deneme, sonHata, …)`den alır
    // (#182: jitter + 418/429); onun TABANI `binanceYenidenBaglanmaMs` — söz o diziyi anlatır.
    const kaynak = readFileSync(join(__dirname, '../../src/features/market/binance.service.ts'), 'utf8');
    const plan = kaynak.match(/function yenidenBaglanmayiPlanla\([^)]*\)\s*\{([\s\S]*?)\n\}/);
    expect(plan).not.toBeNull();
    expect(plan![1]).toMatch(/const gecikme = yenidenBaglanmaGecikmesi\(yenidenDeneme, sonHata, /);
    const hesap = kaynak.match(/export function yenidenBaglanmaGecikmesi\([^)]*\)[^{]*\{([\s\S]*?)\n\}/);
    expect(hesap).not.toBeNull();
    expect(hesap![1]).toMatch(/const taban = binanceYenidenBaglanmaMs\(deneme\);/);
    expect(plan![1]).toMatch(/setTimeout\([\s\S]*startBinancePriceStream\(\)[\s\S]*, gecikme\)/);
    expect(kaynak).not.toMatch(/setTimeout\(startBinancePriceStream, \d+\)/);
    const dizi = Array.from({ length: 8 }, (_, n) => binanceYenidenBaglanmaMs(n) / 1000);
    const ilk = dizi[0];
    const tavan = Math.max(...dizi);
    // söz «her denemede iki katı, tavanda durur» der: dizi bunu yapmalı
    for (let n = 1; n < dizi.length; n++) expect(dizi[n]).toBe(Math.min(dizi[n - 1] * 2, tavan));
    expect(dizi[dizi.length - 1]).toBe(tavan);
    expect(dizi.filter(x => x === tavan).length).toBeGreaterThan(1);
    const en2 = EN['terminal.feed'].nasil[2];
    const tr2 = TR['terminal.feed'].nasil[2];
    // #415 · #182 jitter (±YENIDEN_JITTER) «yaklaşık / aşağı yukarı» der; 418/429 bekleyişi
    // max(Retry-After, tavan) en çok RETRY_AFTER_TAVAN_MS. Sayılar koddan; jitter 0 olursa «about» yalan.
    expect(YENIDEN_JITTER).toBeGreaterThan(0);
    expect([yenidenBaglanmaGecikmesi(0, null, 0), yenidenBaglanmaGecikmesi(0, null, 0.999999)]).toEqual([ilk * 1000 * (1 - YENIDEN_JITTER), ilk * 1000 * (1 + YENIDEN_JITTER)]);
    const saat = RETRY_AFTER_TAVAN_MS / 3_600_000;
    expect(yenidenBaglanmaGecikmesi(0, { status: 429, retryAfterMs: 1 }, 0.5)).toBe(tavan * 1000); // en az tavan
    expect(yenidenBaglanmaGecikmesi(0, { status: 418, retryAfterMs: 9e15 }, 0.5)).toBe(RETRY_AFTER_TAVAN_MS); // en çok 24 sa
    expect(en2).toContain(`the server reconnects after about ${ilk} seconds, and each failed try roughly doubles the wait, up to ${tavan} seconds.`);
    expect(en2).toContain(`If Binance temporarily blocks the connection, the server waits at least ${tavan} seconds, longer if Binance asks, up to ${saat} hours.`);
    expect(tr2).toContain(`sunucu yaklaşık ${ilk} saniye sonra yeniden bağlanır, her başarısız denemede bekleme aşağı yukarı iki katına çıkar ve en çok ${tavan} saniye olur.`);
    expect(tr2).toContain(`Binance bağlantıyı geçici olarak engellerse sunucu en az ${tavan} saniye bekler; Binance daha uzun isterse o kadar, en çok ${saat} saat.`);
    expect(en2).not.toMatch(/reconnects every/);
    expect(tr2).not.toMatch(/saniyede bir yeniden/);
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

  it('B5 kaldıraç, yön, pil: FUN_KALDIRACI ve funBataryasi koddan; Ranked kapalı', () => {
    // KARAR 62 a: kaldıraç tek biçimleyiciden, oyuncunun dilinde (TR ondalık virgül).
    const x = { en: kaldiracMetni(FUN_KALDIRACI, 'en'), tr: kaldiracMetni(FUN_KALDIRACI, 'tr') };
    expect(x).toEqual({ en: '1.0x', tr: '1,0x' });
    for (const k of ['terminal.leverage', 'terminal.side', 'terminal.battery']) {
      expect(EN[k].prototip).toContain(x.en);
      expect(TR[k].prototip).toContain(x.tr);
    }
    const gold = funBataryasi(FUN_KALDIRACI).gold;
    expect(EN['terminal.battery'].prototip).toContain(`a Fun battery is ${gold} gold`);
    expect(TR['terminal.battery'].prototip).toContain(`Fun bataryası ${gold} gold`); // KARAR 59 a
    for (const k of ['terminal.side', 'terminal.battery']) {
      expect(EN[k].prototip).toContain('Ranked isn\'t open yet');
      expect(TR[k].prototip).toContain('Ranked henüz açık değil');
    }
  });

  it('B6 piyasalar: TERMINAL_PAZARLARI koddan; yedek fiyat iddiası yok', () => {
    const [a, b, c, d] = TERMINAL_PAZARLARI;
    expect(TERMINAL_PAZARLARI).toHaveLength(4);
    expect(EN['terminal.markets'].prototip).toContain(`${a}, ${b}, ${c} and ${d}`);
    expect(TR['terminal.markets'].prototip).toContain(`${a}, ${b}, ${c} ve ${d}`);
    expect(EN['terminal.markets'].prototip).not.toMatch(/IN-GAME|in-game price is used/);
    expect(TR['terminal.markets'].prototip).not.toMatch(/OYUN İÇİ|oyun içi fiyat kullanıl/);
    expect(EN['terminal.chart'].nasil[0]).not.toMatch(/kline/i);
    expect(TR['terminal.chart'].nasil[0]).not.toMatch(/kline/i);
    // Onay 282 (KARAR 159): geçmiş Binance'in 1 dk mumu, sunucu okur ve uygulamaya yollar; canlı mumu taze fiyat günceller.
    expect(EN['terminal.chart'].nasil[0]).toBe('The game server reads the history from Binance and sends it to the app; each fresh price then updates the live candle.');
    expect(TR['terminal.chart'].nasil[0]).toBe("Oyun sunucusu geçmişi Binance'ten okur ve uygulamaya yollar; sonra her taze fiyat canlı mumu günceller.");
    expect(EN['terminal.chart'].prototip).toContain("Binance's one-minute history and live trade stream, both as the game server reads them");
    expect(TR['terminal.chart'].prototip).toContain("Binance'in bir dakikalık geçmişi ve canlı işlem akışı, ikisi de oyun sunucusunun okuduğu hâliyle");
    expect(EN['terminal.chart'].nasil[0]).not.toMatch(/each new trade|own record/);
    expect(TR['terminal.chart'].nasil[0]).not.toMatch(/her yeni işlem|kendi kaydı/);
  });

  it('B7 imza: Ed25519 (IMZA_SURUMU); HMAC, seans sırrı, tarayıcı yok', () => {
    expect(IMZA_SURUMU).toMatch(/ed25519/);
    expect(EN['terminal.history'].prototip).toContain('Ed25519');
    expect(TR['terminal.history'].prototip).toContain('Ed25519');
    const en = Object.values(EN).map((s) => [cizilen(s), ...(s.dengeler ?? [])].join('\n')).join('\n');
    const tr = Object.values(TR).map((s) => [cizilen(s), ...(s.dengeler ?? [])].join('\n')).join('\n');
    expect(en).not.toMatch(/HMAC|session secret|session key|this browser|Web Worker|CSS/);
    expect(tr).not.toMatch(/HMAC|seans sırr|seans anahtar|tarayıcı|Web Worker|CSS/);
  });

  it('B8 tahta: TAHTA_SATIR koddan; payda teminat', () => {
    // Servis prisma/redis çeker; saf kalmak için sabit kaynak metinden okunur.
    const servis = readFileSync(join(__dirname, '../../src/features/sk-terminal/terminal.service.ts'), 'utf8');
    const m = servis.match(/export const TAHTA_SATIR = (\d+)/);
    expect(m).not.toBeNull();
    const TAHTA_SATIR = Number(m![1]);
    expect(EN['terminal.leaderboard'].prototip).toContain(`top ${TAHTA_SATIR} show`);
    expect(TR['terminal.leaderboard'].prototip).toContain(`ilk ${TAHTA_SATIR} kullanıcı`);
    expect(EN['terminal.leaderboard'].nedir).toContain('÷ the margin');
    expect(TR['terminal.leaderboard'].nedir).toContain('÷ o işlemlere koyduğun teminat');
    expect(EN['terminal.leaderboard'].nedir).not.toMatch(/balance/);
    expect(TR['terminal.leaderboard'].nedir).not.toMatch(/bakiye/);
    // S3-A kesimi play kulvarını öder (kesim.kaynak PLAY_KAYNAGI = tahtayla aynı ölçü).
    const { playH2OPool: h2o, playGoldPool: gold } = DEMO.rewards;
    const binlik = (n: number, ayrac: string) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ayrac);
    expect(EN['terminal.leaderboard'].prototip).toContain(`${binlik(h2o, ',')} H2O and ${binlik(gold, ',')} gold`);
    expect(TR['terminal.leaderboard'].prototip).toContain(`${binlik(h2o, '.')} H2O ve ${binlik(gold, '.')} gold`);
    expect(EN['terminal.leaderboard'].prototip).toContain('top 100');
    expect(TR['terminal.leaderboard'].prototip).toContain('ilk 100');
  });

  it('B9 kurulmamış olan tasarım işaretli (EN + TR aynı yerde)', () => {
    const yerler: Array<[string, number]> = [
      ['terminal.close', 3],
      ['terminal.history', 1],
    ];
    for (const [k, i] of yerler) {
      expect(EN[k].nasil[i].startsWith('Design, not in the game yet:')).toBe(true);
      expect(TR[k].nasil[i].startsWith('Tasarım, henüz oyunda değil:')).toBe(true);
    }
    // Blok 241: deneme klavyesiyle açılan Fun pozisyonu tahtada sayılır — play kulvarı klavyeye bakmaz.
    expect(readFileSync(join(__dirname, '../../src/features/sk-kesim/kesim.kaynak.ts'), 'utf8')).not.toMatch(/trialEndsAt/);
    expect(EN['terminal.leaderboard'].nasil[1]).toBe('Positions opened with a trial keyboard count here, in Fun.');
    expect(TR['terminal.leaderboard'].nasil[1]).toBe("Deneme klavyesiyle açılan pozisyonlar da burada, Fun'da sayılır.");
    // Ödül H2O + gold kesimde ödenir; NFT'ler tasarım.
    expect(EN['terminal.leaderboard'].nasil[0]).toContain('Design, not in the game yet: cosmetic and prestige NFTs');
    expect(TR['terminal.leaderboard'].nasil[0]).toContain('Tasarım, henüz oyunda değil: kozmetik ve prestij NFT');
  });
});
