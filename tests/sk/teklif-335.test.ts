/**
 * TEKLİF · Server Blok 335 (KARAR 104 b; web Blok 325 açığı, `w-crowd-325` `web-overrides.json` baytı)
 *
 *   Eşyaya verilen teklif «teklif», emir defteri tarafı «alış»: Server ⓘ `ch.item.offers` iki rolü
 *   «alış teklifi» diye kaynaştırıyordu. Web 325 override'ı TR `what` · `how.1`i ayırdı; Server aynı baytı yazar.
 *
 *   B1 nöbet `tools/nobet/sk_tr_islem_sozu_guard.py` T13: TR'de «alış teklif-» 0 (Python re, UTF-8)
 *   B2 ⓘ TR `ch.item.offers` nedir · nasil[1] bayt bayt (web 325 override ile aynı)
 *   B3 EN ve öteki TR satırları değişmez
 *   B4 yeni TR alanları onaysız defterdeydi (KARAR 81: yazan onaylamaz); onay 48
 *      (`DENETIM-TR-ONAY-48-SERVER-RN-2026-10-15.md`, başka göz) 5/5 ONAY → listede yok, defter boş, mühür = değer;
 *      Blok 352'nin 10 alanı onay 57 (`DENETIM-TR-ONAY-57-2026-10-16.md` §A.1) 10/10 ONAY → defter yine boş
 *   B5 onay 45 D-5: şirketin günlük KEYS geri alımı defterdeki alış emri (EN `urun` "KEYS/USDC order book";
 *      web `transparency:today.queue` «şirketin alış emrini») → `transparency.buyback` nedir · nasil[1] +
 *      aynı rol `wallet.keys` nasil[3] «alış emri»; nöbet T14 (TR'de USDC'li satırda «teklif» 0)
 */
import { spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { SOZ_374_INFO_ONAYSIZ } from './soz-374.defter';

const KOK = path.resolve(__dirname, '../..');
const SK = path.join(KOK, 'src/content/sk');
const json = (p: string) => JSON.parse(fs.readFileSync(path.join(SK, p), 'utf8'));
const offers = (dizin: 'info' | 'info-tr') =>
  json(`${dizin}/ch.icerik${dizin === 'info-tr' ? '.tr' : ''}.json`).sayfalar['ch.item.offers'] as {
    nedir: string;
    nasil: string[];
  };
const LISTE_335 = [
  'ch:ch.item.offers.nasil[1]',
  'ch:ch.item.offers.nedir',
  'transparency:transparency.buyback.nasil[1]',
  'transparency:transparency.buyback.nedir',
  'wallet:wallet.keys.nasil[3]',
];
const sayfa = (dizin: 'info' | 'info-tr', g: string, k: string) =>
  json(`${dizin}/${g}.icerik${dizin === 'info-tr' ? '.tr' : ''}.json`).sayfalar[k] as {
    nedir: string;
    nasil: string[];
  };
const muhur = (s: string) =>
  crypto.createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);

const NEDIR = 'İlanlar, teklifler, takas ve oyunun kendi dükkânı bir arada.';
const NASIL_1 =
  'Teklif, defterde senin fiyatında bir alış emridir; kendi ilanına teklif veremezsin. Tasarım, henüz oyunda değil: bir ilan üzerinden sana gönderilen teklifler.';

describe('Blok 335 · teklif ≠ alış (KARAR 104 b)', () => {
  test('B1 nöbet temiz: TR «alış teklif-» 0', () => {
    const r = spawnSync('python3', [path.join(KOK, 'tools/nobet/sk_tr_islem_sozu_guard.py')], {
      encoding: 'utf8',
    });
    expect(r.stdout + r.stderr).not.toMatch(/T13|T14/);
    expect(r.stdout).toMatch(/ihlal 0/);
    expect(r.status).toBe(0);
  });

  test('B2 ⓘ TR ch.item.offers nedir · nasil[1] bayt bayt', () => {
    const t = offers('info-tr');
    expect(t.nedir).toBe(NEDIR);
    expect(t.nasil[1]).toBe(NASIL_1);
  });

  test('B3 EN ve öteki TR satırları değişmez', () => {
    const e = offers('info');
    expect(e.nedir).toBe("Where listings, bids, barter and the game's own shop meet.");
    expect(e.nasil[1]).toBe(
      "A bid is a buy order on the book at your price; you can't bid on your own listing. Design, not in the game yet: offers sent to you on a listing.",
    );
    const t = offers('info-tr');
    expect(t.nasil[0]).toBe(
      'İşlemler: satıştaki her eşya, en ucuz satış fiyatı ve kaç tane listelendiğiyle.',
    );
    expect(t.nasil[3]).toContain('anlaşmak için 30 dakika');
  });

  test('B4 onay 48: 5 alan ONAY → listede yok, defter boş, mühür = değer', () => {
    const d = json('info-tr-onay.json') as {
      onaysiz: { tr: string[] };
      muhur: { tr: Record<string, string> };
    };
    for (const y of LISTE_335) expect(d.onaysiz.tr).not.toContain(y);
    // Blok 352 (KARAR 114) LASER adı 4 + eki 6 TR alanı yazdı; onay 57 (`DENETIM-TR-ONAY-57-2026-10-16.md` §A.1,
    // başka göz, KARAR 81 c) 10/10 ONAY → defter boş (mühürler `info-tr-onay-defteri` N10); onay 57 D-4 (KARAR 52 g + 58)
    // `bar.usd.baslik` «Sanal $» yazdı; onay 58 (başka göz) 1/1 ONAY → defter yine boş (boş liste çivili; bayt `sanal-baslik-57` D1 · D4)
    // Blok 361 (KARAR 115 S1) ⓘ `wallet.activity` nedir + nasil[0] TR yazdı; onay 61 2 DÜZELT, onay 62 (`DENETIM-TR-ONAY-62-SERVER-2026-10-16.md`,
    // başka göz) 2/2 ONAY → defter yine boş (onaylı bayt `cuzdan-gecmisi-361` G3)
    expect(d.onaysiz.tr).not.toContain('wallet:wallet.activity.nedir');
    // Blok 366 (KARAR 59 g) ⓘ `overlay.throne` nedir + nasil[0] TR «Keeper» → «koruyucu» yazdı; onay 66 (başka göz) `nedir` ONAY,
    // `nasil[0]` §B-1 DÜZELT (virgül); onay 68 (`DENETIM-TR-ONAY-68-SERVER-2026-10-16.md`, başka göz) §B-1 baytı ONAY → defter yine boş
    // (onaylı bayt `rol-366` P1 + mühür P4; ters kural: satır deftere geri yazılırsa kırmızı)
    expect(d.onaysiz.tr).not.toContain('overlay:overlay.throne.nasil[0]');
    // Blok 372 (KARAR 58 b + 57) ⓘ `wallet.activity` nasil[0] «reforge bedelleri» → «Quantum Reforge vuruşları» yazdı;
    // yazan onaylamaz (KARAR 81 c); onay 72 (`DENETIM-TR-ONAY-72-SERVER-2026-10-16.md` §A #1, başka göz) ONAY → defter yine boş
    // (onaylı bayt + mühür `soz-372` W1 · W3; ters kural: satır deftere geri yazılırsa kırmızı)
    expect(d.onaysiz.tr).not.toContain('wallet:wallet.activity.nasil[0]');
    // Blok 372 (KARAR 116 f) ⓘ `ch.activity.lfa.nasil[4]` «Doktrin relikleri» → «Doktrin hattından relic» yazdı;
    // yazan onaylamaz (KARAR 81 c); onay 73 (`DENETIM-TR-ONAY-73-SERVER-2026-10-22.md` §A #1, başka göz) ONAY → defter yine boş
    // (onaylı bayt `soz-372` R5; ters kural: satır deftere geri yazılırsa kırmızı)
    expect(d.onaysiz.tr).not.toContain('ch:ch.activity.lfa.nasil[4]');
    // Blok 374 (KARAR 118 a · d + onay 73 §D-1) 20 ⓘ alanı yazdı; onay 76 (başka göz) 21/21 ONAY → defterde değil
    // (ters kural `soz-374` L1 + mutasyon M16). Blok 374 devamı (KARAR 118 d kalanı) 6 ⓘ alanı yazdı; onay 77 5 ONAY +
    // 1 DÜZELT; KARAR 59 e 12 ⓘ + 2 i18n yazdı; onay 79 13 ONAY + 2 DÜZELT (bayt == belge) → ortak liste `soz-374.defter.ts` boş
    expect(d.onaysiz.tr).toEqual(SOZ_374_INFO_ONAYSIZ);
    expect(d.muhur.tr['ch:ch.item.offers.nedir']).toBe(muhur(NEDIR));
    expect(d.muhur.tr['ch:ch.item.offers.nasil[1]']).toBe(muhur(NASIL_1));
    const b = sayfa('info-tr', 'transparency', 'transparency.buyback');
    expect(d.muhur.tr['transparency:transparency.buyback.nedir']).toBe(muhur(b.nedir));
    expect(d.muhur.tr['transparency:transparency.buyback.nasil[1]']).toBe(muhur(b.nasil[1]!));
    expect(d.muhur.tr['wallet:wallet.keys.nasil[3]']).toBe(
      muhur(sayfa('info-tr', 'wallet', 'wallet.keys').nasil[3]!),
    );
  });

  test('B5 onay 45 D-5: şirketin geri alımı «alış emri» (defter tarafı), EN değişmez', () => {
    const b = sayfa('info-tr', 'transparency', 'transparency.buyback');
    expect(b.nedir).toBe(
      "Tasarım, henüz oyunda değil: Şirket her gün, o günün açıklanan bütçesine kadar, dağıtılan KEYS sayısı kadarı için 1 USDC'den alış emri verir.",
    );
    expect(b.nasil[0]).toBe('Alış tarafı şirketin KEYS piyasasındaki 1 USDC emridir.');
    expect(b.nasil[1]).toBe(
      'Satıcılar alış emrini, emirlerini verdikleri sırayla doldurur; aynı fiyatta kimse sıra atlamaz, şirket dahil.',
    );
    expect(sayfa('info-tr', 'wallet', 'wallet.keys').nasil[3]).toBe(
      "Tasarım, henüz oyunda değil: şirketin her gün, dağıtılan kadar KEYS için o günün açıklanan bütçesine kadar 1 USDC'den alış emri vermesi.",
    );
    const e = json('info/transparency.icerik.json').sayfalar['transparency.buyback'] as {
      urun: string;
      nasil: string[];
    };
    expect(e.urun).toBe('The KEYS/USDC order book on OpenBook v2.');
    expect(e.nasil[1]).toBe(
      'Sellers fill the bid in the order they placed; at the same price nobody jumps the queue, the company included.',
    );
  });
});
