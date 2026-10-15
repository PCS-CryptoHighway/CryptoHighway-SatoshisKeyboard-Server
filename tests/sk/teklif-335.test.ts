/**
 * TEKLİF · Server Blok 335 (KARAR 104 b; web Blok 325 açığı, `w-crowd-325` `web-overrides.json` baytı)
 *
 *   Eşyaya verilen teklif «teklif», emir defteri tarafı «alış»: Server ⓘ `ch.item.offers` iki rolü
 *   «alış teklifi» diye kaynaştırıyordu. Web 325 override'ı TR `what` · `how.1`i ayırdı; Server aynı baytı yazar.
 *
 *   B1 nöbet `tools/nobet/sk_tr_islem_sozu_guard.py` T13: TR'de «alış teklif-» 0 (Python re, UTF-8)
 *   B2 ⓘ TR `ch.item.offers` nedir · nasil[1] bayt bayt (web 325 override ile aynı)
 *   B3 EN ve öteki TR satırları değişmez
 *   B4 yeni 2 TR alanı onaysız defterde, mühür = değer (KARAR 81: yazan onaylamaz)
 */
import { spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const SK = path.join(KOK, 'src/content/sk');
const json = (p: string) => JSON.parse(fs.readFileSync(path.join(SK, p), 'utf8'));
const offers = (dizin: 'info' | 'info-tr') =>
  json(`${dizin}/ch.icerik${dizin === 'info-tr' ? '.tr' : ''}.json`).sayfalar['ch.item.offers'] as {
    nedir: string;
    nasil: string[];
  };
const muhur = (s: string) => crypto.createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);

const NEDIR = 'İlanlar, teklifler, takas ve oyunun kendi dükkânı bir arada.';
const NASIL_1 =
  'Teklif, defterde senin fiyatında bir alış emridir; kendi ilanına teklif veremezsin. Tasarım, henüz oyunda değil: bir ilan üzerinden sana gönderilen teklifler.';

describe('Blok 335 · teklif ≠ alış (KARAR 104 b)', () => {
  test('B1 nöbet temiz: TR «alış teklif-» 0', () => {
    const r = spawnSync('python3', [path.join(KOK, 'tools/nobet/sk_tr_islem_sozu_guard.py')], { encoding: 'utf8' });
    expect(r.stdout + r.stderr).not.toMatch(/T13/);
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
    expect(t.nasil[0]).toBe('İşlemler: satıştaki her eşya, en ucuz satış fiyatı ve kaç tane listelendiğiyle.');
    expect(t.nasil[3]).toContain('anlaşmak için 30 dakika');
  });

  test('B4 yeni 2 TR alanı onaysız defterde (tam bu 2), mühür = değer', () => {
    const d = json('info-tr-onay.json') as { onaysiz: { tr: string[] }; muhur: { tr: Record<string, string> } };
    expect(d.onaysiz.tr).toEqual(['ch:ch.item.offers.nasil[1]', 'ch:ch.item.offers.nedir']);
    expect(d.muhur.tr['ch:ch.item.offers.nedir']).toBe(muhur(NEDIR));
    expect(d.muhur.tr['ch:ch.item.offers.nasil[1]']).toBe(muhur(NASIL_1));
  });
});
