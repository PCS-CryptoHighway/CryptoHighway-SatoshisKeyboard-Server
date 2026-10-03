/**
 * TR ⓘ kataloğu — onay durumu ve dil anahtarı (plan §0.6 ⏸ M1-B4 · 1, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * 34 TR dosyası 2026-09-21'den beri `durum: pending` idi: kapsam %100, onay
 * yok. Orkestra 09-25 (KARAR 13) onayı Reader'dan aldı: her sayfa ölçülür,
 * onaylanır ya da düzeltilir. Denetim `DURUM.md` › 2026-09-28'de.
 *
 * DİL ANAHTARI: `src/content/sk/info/index.json` › `tr` — hangi grubun TR'si
 * onaylı, hangisi bekliyor. Onu `cikar.mjs` TR dosyalarının kendi `durum`
 * alanından ÜRETİR (elle yazılmaz); iOS aynası birleşimde yalnız `onayli`
 * grupları TR'de açar, bekleyen grup EN kalır (sayfa hiçbir dilde kaybolmaz).
 *
 *  D1 — her TR dosyasının durumu `onayli` ya da `pending` (üçüncü hâl yok).
 *  D2 — `onayli` dosya kendi EN grubunun BÜTÜN sayfalarını taşır.
 *  D3 — `index.json` › `tr` dosyalardan türeyenle birebir.
 *  D4 — bekleyen yalnız `btcfall` + `train`. `terminal` 2026-09-29 (`sk-tr-terminal`) ayrı
 *       denetim turuyla onaylandı (`tools/sk-icerik/tr-denetim.mjs` + EN–TR okuma,
 *       ölçütler DURUM'da). `btcfall` (M4 · S5-d, 2026-09-29) prototipte olmayan,
 *       sunucunun kendi yazdığı 5 sayfadır — TR'yi yazan onaylamaz (kendi işini
 *       puanlayan olmasın), TR denetiminde onaylanınca buradan çıkar. Başka bir
 *       grup sessizce `pending`e dönerse ya da `btcfall` sessizce onaylanırsa
 *       kırmızı; yeni grup `pending` doğarsa bu liste bilerek genişletilir.
 *       S5-ⓘ (2026-10-02): `lfa · mf · arena · arcade · craft · boards · bar` EN'i
 *       bugünün uçlarına yazıldı (dogruluk.mjs, test m4-bilgi-dogrulugu); TR'yi
 *       yazan onaylamaz → `pending`, onay M5 S6-b' TR denetiminde. Yeni el yazısı
 *       `overlay` grubu (36 tören sayfası) da `pending` doğar; `ch` 12 yeni CH ekran
 *       sayfası alınca `pending`e döndü; `wallet` da (`wallet.keys` yeniden KEYS, orkestra W5-ekonomi).
 *       `train` (TS-4, 2026-10-02): Train ⓘ el yazısı grubu (15 sayfa) `pending` doğdu;
 *       TR onayı M5 S6-b' (yazan onaylamaz).
 *       KARAR 55 (2026-10-02, `sk-keys-paket`): `packs.currency` + `wallet.keys`
 *       "KEYS sütunu yalnız KEYS ödeyen sıralama açıkken" cümlesini aldı → `packs`
 *       ve `wallet` `pending`e döndü; onay KARAR 23 bağımsız TR denetiminde.
 *
 * Saf test: veritabanı ve Redis yok.
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const KOK = join(__dirname, '../../src/content/sk');
type Dosya = { grup: string; durum?: string; sayfalar: Record<string, unknown> };
const oku = (yol: string): Dosya => JSON.parse(readFileSync(join(KOK, yol), 'utf8')) as Dosya;

const TR = readdirSync(join(KOK, 'info-tr'))
  .filter((f) => f.endsWith('.icerik.tr.json'))
  .map((f) => oku(`info-tr/${f}`));
const EN = new Map(
  readdirSync(join(KOK, 'info'))
    .filter((f) => f.endsWith('.icerik.json'))
    .map((f) => oku(`info/${f}`))
    .map((d) => [d.grup, d] as const),
);

describe('TR dil anahtarı', () => {
  // 34 prototip grubu + 4 el yazısı grup: `ch` (M1-E §9 D3 — 2026-09-28) · `btcfall` (M4 · S5-d, 2026-09-29)
  // · `overlay` (S5-ⓘ, 2026-10-02: 36 tören/overlay sayfası) · `train` (TS-4, 2026-10-02).
  it('38 grup (34 prototip + ch + btcfall + overlay + train), EN ile aynı küme', () => {
    expect(TR.map((d) => d.grup).sort()).toEqual([...EN.keys()].sort());
    expect(TR).toHaveLength(38);
  });

  it('D1 — durum yalnız onayli | pending', () => {
    expect(TR.filter((d) => !['onayli', 'pending'].includes(d.durum ?? '')).map((d) => `${d.grup}:${d.durum}`)).toEqual([]);
  });

  it('D2 — onaylı grup tam kapsam', () => {
    const eksik = TR.filter((d) => d.durum === 'onayli').flatMap((d) =>
      Object.keys(EN.get(d.grup)!.sayfalar)
        .filter((k) => !(k in d.sayfalar))
        .map((k) => `${d.grup}/${k}`),
    );
    expect(eksik).toEqual([]);
  });

  it('D3 — index.json › tr dosyalardan türer', () => {
    const onayli = TR.filter((d) => d.durum === 'onayli').map((d) => d.grup).sort();
    const bekleyen = TR.filter((d) => d.durum !== 'onayli').map((d) => d.grup).sort();
    const durum = bekleyen.length === 0 ? 'onayli' : onayli.length === 0 ? 'pending' : 'kismi';
    const index = JSON.parse(readFileSync(join(KOK, 'info/index.json'), 'utf8')) as { tr: unknown };
    expect(index.tr).toEqual({ durum, onayli, bekleyen });
  });

  it('D4 — bekleyen yalnız packs + train + wallet (dokuz S5-ⓘ grubu `sk-tr-onay`, overlay + btcfall `sk-tr-onay2` ayrı turunda onaylandı, 2026-10-02; train TS-4 TR onayı M5 S6-b\' bekliyor; packs/wallet KARAR 55 cümlesiyle döndü)', () => {
    expect(TR.filter((d) => d.durum !== 'onayli').map((d) => d.grup).sort()).toEqual(
      ['packs', 'train', 'wallet'],
    );
  });
});
