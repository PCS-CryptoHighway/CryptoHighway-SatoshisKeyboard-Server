/**
 * İŞLEM SÖZÜ · Server Blok 241 eki 3 (L3) — KARAR 103 (KARAR 95 ek 2; Denetim 274 `DENETIM-KARAR95-SAYIM-2026-10-15.md` §A S1–S8)
 *
 *   K1 nöbet `tools/nobet/sk_tr_islem_sozu_guard.py` (Python re, UTF-8): TR oyuncu metninde
 *      trade/trading/trader 0 · alım-satım 0 · barter dışı takas 0 (istisnalar adıyla, nöbetin başında)
 *   K2 yeni TR bayt bayt: i18n S1 S2 · ⓘ S3–S6 · seed S7 S8 · kaynak izi FKWJ4FXX (defter dışı bulgu)
 *   K3 EN ve kod adı değişmez (KARAR 103: yalnız TR)
 *   K4 yeni TR satırları onaylandı: onay 25 (`DENETIM-TR-ONAY-25-SERVER-2026-10-15.md`) 10/10 ONAY →
 *      i18n `onaysiz.tr` 3 ve ⓘ defter 4 listeden çıktı; ⓘ mührü K2 baytlarıyla aynı (onaydan sonra değişen 🔴).
 *      ajan satırı 251'in bayt bayt aynı metni; onay 20 §B #11 o baytları ONAY'ladı → defterde yok
 *   K5 orkestra eki (iOS 266 aynası bekliyor): ajan «Gerçek swap» Blok 251 (1d9f6d22) ile bayt bayt ·
 *      KARAR 104 (c) realize = kapat: `pro:tus.realizeAll` «Tümünü Kapat»; i18n TR'de "Gerçekleştir"/"Realize Et" 0
 */
import { spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const SK = path.join(KOK, 'src/content/sk');
const json = (p: string) => JSON.parse(fs.readFileSync(path.join(SK, p), 'utf8'));
const sayfa = (dizin: string, g: string, k: string) =>
  json(`${dizin}/${g}.icerik${dizin === 'info-tr' ? '.tr' : ''}.json`).sayfalar[k] as Record<string, string | string[]>;
const seed = () => fs.readFileSync(path.join(KOK, 'src/seed/content-translation.seed.ts'), 'utf8');

describe('Blok 241 eki 3 · TR işlem sözü (KARAR 103)', () => {
  test('K1 nöbet temiz: trade/trading/trader 0 · alım-satım 0 · barter dışı takas 0', () => {
    const r = spawnSync('python3', [path.join(KOK, 'tools/nobet/sk_tr_islem_sozu_guard.py')], { encoding: 'utf8' });
    expect(r.stdout + r.stderr).toMatch(/ihlal 0/);
    expect(r.status).toBe(0);
  });

  test('K2 yeni TR bayt bayt (S1–S8 + kaynak izi)', () => {
    expect(json('i18n/tr/cekmece.json').trade).toBe('İŞLEM');
    expect(json('i18n/tr/bolum.json')['market.trade']).toBe('PİYASA · İŞLEM');
    expect(sayfa('info-tr', 'ch', 'ch.activity.market').baslik).toBe('Pro İşlem · Blockchain');
    expect((sayfa('info-tr', 'ch', 'ch.item.offers').nasil as string[])[0]).toBe(
      'İşlemler: satıştaki her eşya, en ucuz satış fiyatı ve kaç tane listelendiğiyle.',
    );
    expect((sayfa('info-tr', 'mf', 'mf.speed').dengeler as string[])[0]).toBe(
      'Çöküşte kutu en hızlı dolar, tam da oyuncuların en yoğun olduğu anda.',
    );
    expect((sayfa('info-tr', 'terminal', 'terminal.costs').nasil as string[])[4]).toBe(
      'Yeni oyuncuları batıran yön tahmini değil; hiç görmedikleri maliyetlerdir.',
    );
    expect(seed()).toContain(
      "'İşlem yapmak için 3. yuvaya kuşan. Her geliştirme seviyesi kaldıraca 1x ekler: Standard +0 = 1x, Paragon +0 = 11x, Ancient +0 = 1.011x, Primal Ancient = 11.011x (tavan).'",
    );
    expect(seed()).toContain("FIGHTARENA: 'Arenada dur. Darbe al, darbe ver.'");
    const fk = json('kaynak-izi/kayit.json').kayitlar.find((k: { kod: string }) => k.kod === 'FKWJ4FXX');
    expect(fk.kaynak.canli_olcum.sonuc_dil.tr).toBe("5 sn'de işlem mesajı: BTCUSDT 6, ETHUSDT 48, SOLUSDT 1");
    // araştırma kaydı (`sonuc`) dokunulmaz; oyuncuya yalnız sonuc_dil gider
    expect(fk.kaynak.canli_olcum.sonuc).toBe("5 sn'de BTCUSDT 6, ETHUSDT 48, SOLUSDT 1 trade mesajı");
  });

  test('K3 EN ve kod adı değişmez', () => {
    expect(json('i18n/en/cekmece.json').trade).toBe('TRADE');
    expect(json('i18n/en/bolum.json')['market.trade']).toBe('MARKET · TRADE');
    expect(sayfa('info', 'ch', 'ch.activity.market').baslik).toBe('Pro Trading · Blockchain');
    expect((sayfa('info', 'mf', 'mf.speed').dengeler as string[])[0]).toBe(
      'During a crash the box fills fastest, exactly when traders are busiest.',
    );
    expect(seed()).toMatch(/^\s+KEYBOARD:\s*$/m);
  });

  test('K4 onay 25: yeni TR satırları okundu (10/10 ONAY), defterlerden çıktı, ⓘ mührü onaylı bayt', () => {
    const i18n: string[] = json('index.json').i18n.onaysiz.tr;
    for (const y of ['bolum:market.trade', 'cekmece:trade', 'pro:tus.realizeAll', 'ajan:oyunMuGercekMi']) {
      expect(i18n).not.toContain(y);
    }
    const defter = json('info-tr-onay.json') as { onaysiz: { tr: string[] }; muhur: { tr: Record<string, string> } };
    const muhur = (s: string) => crypto.createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);
    for (const [y, v] of [
      ['ch:ch.activity.market.baslik', sayfa('info-tr', 'ch', 'ch.activity.market').baslik as string],
      ['ch:ch.item.offers.nasil[0]', (sayfa('info-tr', 'ch', 'ch.item.offers').nasil as string[])[0]!],
      ['mf:mf.speed.dengeler[0]', (sayfa('info-tr', 'mf', 'mf.speed').dengeler as string[])[0]!],
      ['terminal:terminal.costs.nasil[4]', (sayfa('info-tr', 'terminal', 'terminal.costs').nasil as string[])[4]!],
    ] as const) {
      expect(defter.onaysiz.tr).not.toContain(y);
      expect(defter.muhur.tr[y]).toBe(muhur(v));
    }
  });

  test('K5 ajan swap (251 bayt bayt) · realize = kapat (KARAR 104 c)', () => {
    expect(json('i18n/tr/ajan.json').oyunMuGercekMi).toBe(
      'Oyun mu gerçek mi? Oyunda gold bataryayı doldurur ve paket açar. Gerçek swap bu uygulamanın parçası değil.',
    );
    expect(json('i18n/tr/pro.json')['tus.realizeAll']).toBe('Tümünü Kapat');
    expect(json('i18n/en/pro.json')['tus.realizeAll']).toBe('Realize All');
    const dir = path.join(SK, 'i18n/tr');
    const ihlal = fs.readdirSync(dir).flatMap((f) =>
      Object.entries(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as Record<string, string>)
        .filter(([, v]) => /Gerçekleştir|Realize Et/i.test(v))
        .map(([k]) => `${f}:${k}`),
    );
    expect(ihlal).toEqual([]);
  });
});
