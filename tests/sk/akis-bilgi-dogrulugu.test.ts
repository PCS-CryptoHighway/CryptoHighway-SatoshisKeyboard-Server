/**
 * ⓘ `perps.flow` · `transparency.*` KODA uyar (M3 · S4-D, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Akış ve şeffaflık sunucuda kuruldu; ⓘ metni prototipin davranışını değil
 * oyunun davranışını söyler (`tools/sk-icerik/dogruluk.mjs` başlığı). Prototip
 * akışı üretilmiş cüzdanlarla dolduruyordu (`perps-flow`, `demoAddress`) ve
 * şeffaflık sayfası tohumlu rakamlar çiziyordu; 2.0'da ikisi de yok.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  B1 — perps.flow: eşik KODDAN (`AKIS_ESIK_USD`) → "$1,000" / "$1.000";
 *       eski 100.000 $ ve "üretilmiş pozisyon/cüzdan" iddiası yok (EN + TR).
 *  B2 — Faz 3 sayfaları (buyback · rezerv · stok · hazineler · yönlendirme ·
 *       kilitli · emisyon · adresler): `nedir` tasarım işaretiyle başlar;
 *       "IN THIS GAME" satırı tohumlu/oyun içi rakam iddia etmez.
 *  B3 — transparency.page/history: gün sayısı KODDAN (`SEFFAFLIK_GUN_SAYISI`),
 *       UTC gün sınırı, zincir alanı off-chain; tohum iddiası yok.
 *  B4 — kaynak izi `EPMAMFDP`: READER_KARARI, karar satırı dolu, balon ve
 *       olgu koddaki eşiği söyler.
 *
 * Saf test: veritabanı ve Redis yok.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { AKIS_ESIK_KODU, AKIS_ESIK_USD, AKIS_PENCERE_MS } from '../../src/features/sk-akis/akis.rules';
import { SEFFAFLIK_GUN_SAYISI } from '../../src/features/sk-seffaflik/seffaflik.rules';

type Sayfa = { baslik: string; zincir?: string; nedir: string; nasil: string[]; prototip?: string; dengeler?: string[] };

const KOK = join(__dirname, '../../src/content/sk');
const oku = (yol: string): Record<string, Sayfa> =>
  (JSON.parse(readFileSync(join(KOK, yol), 'utf8')) as { sayfalar: Record<string, Sayfa> }).sayfalar;
const EN = { ...oku('info/perps.icerik.json'), ...oku('info/transparency.icerik.json') };
const TR = { ...oku('info-tr/perps.icerik.tr.json'), ...oku('info-tr/transparency.icerik.tr.json') };
const cizilen = (s: Sayfa) => [s.baslik, s.nedir, ...s.nasil, s.prototip ?? ''].join('\n');

const TASARIM_EN = 'Design, not in the game yet:';
const TASARIM_TR = 'Tasarım, henüz oyunda değil:';
const FAZ3 = [
  'transparency.buyback', 'transparency.reserve', 'transparency.stock', 'transparency.treasuries',
  'transparency.referral', 'transparency.locked', 'transparency.emission', 'transparency.addresses',
];

describe('perps.flow + transparency ⓘ koda uyar', () => {
  it('B1 perps.flow: eşik koddan; 100.000 $ ve üretilmiş pozisyon iddiası yok (EN + TR)', () => {
    const en = cizilen(EN['perps.flow']);
    const tr = cizilen(TR['perps.flow']);
    expect(AKIS_ESIK_USD).toBe(1_000);
    expect(en).toContain(`$${AKIS_ESIK_USD.toLocaleString('en-US')} or more`);
    expect(tr).toContain(`$${AKIS_ESIK_USD.toLocaleString('de-DE')} ve üzeri`);
    expect(en).toContain(`${AKIS_PENCERE_MS / 60_000} minutes`);
    expect(tr).toContain(`${AKIS_PENCERE_MS / 60_000} dakikada`);
    for (const s of [en, tr]) {
      expect(s).not.toMatch(/100[.,]000/);
      expect(s).not.toMatch(/IN-GAME DATA|OYUN İÇİ VERİ/);
    }
    expect(en).not.toMatch(/addresses are generated|positions .* are generated/i);
    expect(tr).not.toMatch(/adresleri üretilir/);
    expect(EN['perps.flow'].baslik).not.toMatch(/Jupiter/);
    // Zincir üstü akış tasarım olarak kalır (eksiltme yok), işaretli; ürün adı rol adına döndü (KARAR 22).
    expect(EN['perps.flow'].nedir).toContain(`${TASARIM_EN} the same flow read from an on-chain perps exchange`);
    expect(EN['perps.flow'].nedir).not.toMatch(/Jupiter/);
    expect(TR['perps.flow'].nedir).toContain(TASARIM_TR);
    expect(EN['perps.flow'].nasil).toHaveLength(TR['perps.flow'].nasil.length);
  });

  it('B2 Faz 3 sayfaları: nedir tasarım işaretiyle başlar; IN THIS GAME satırı rakam iddia etmez', () => {
    for (const k of FAZ3) {
      expect({ k, en: EN[k].nedir.startsWith(TASARIM_EN) }).toEqual({ k, en: true });
      expect({ k, tr: TR[k].nedir.startsWith(TASARIM_TR) }).toEqual({ k, tr: true });
      if (k === 'transparency.emission') continue; // "tasarım belgesinin rakamları" zaten doğru
      expect({ k, en: EN[k].prototip }).not.toEqual({ k, en: expect.stringMatching(/In-game figure|seeded|in-game addresses/i) });
      expect({ k, tr: TR[k].prototip }).not.toEqual({ k, tr: expect.stringMatching(/Oyun içi rakam|[Tt]ohumlu|oyun içi adres/) });
      expect(EN[k].prototip).toMatch(/^Not in this game yet:/);
      expect(TR[k].prototip).toMatch(/^Bu oyunda henüz yok:/);
    }
  });

  it('B3 page/history: gün sayısı koddan, UTC sınırı, off-chain; tohum yok', () => {
    expect(SEFFAFLIK_GUN_SAYISI).toBe(30);
    expect(EN['transparency.page'].nasil[0]).toContain(`last ${SEFFAFLIK_GUN_SAYISI} days`);
    expect(TR['transparency.page'].nasil[0]).toContain(`son ${SEFFAFLIK_GUN_SAYISI} gün`);
    expect(EN['transparency.history'].prototip).toContain(`${SEFFAFLIK_GUN_SAYISI} at most`);
    expect(TR['transparency.history'].prototip).toContain(`en çok ${SEFFAFLIK_GUN_SAYISI}`);
    for (const k of ['transparency.page', 'transparency.history']) {
      expect(EN[k].zincir).toBe('off-chain');
      expect(cizilen(EN[k])).toMatch(/00:00( to 00:00)? UTC/);
      expect(cizilen(EN[k])).not.toMatch(/[Ss]eeded (model|in-game|fill)/);
      expect(cizilen(TR[k])).not.toMatch(/[Tt]ohumlu (bir|oyun)/);
      expect(EN[k].nasil).toHaveLength(TR[k].nasil.length);
    }
    // Tasarım hâlâ sayfada (eksiltme yok), işaretli.
    expect(EN['transparency.page'].nedir).toContain(`${TASARIM_EN} a public page`);
  });

  it('B4 kaynak izi EPMAMFDP: READER_KARARI, karar satırı dolu, balon koddaki eşiği söyler', () => {
    const kayit = JSON.parse(readFileSync(join(KOK, 'kaynak-izi/kayit.json'), 'utf8')) as {
      kayitlar: { kod: string; durum: string; olgu: string; kaynak: { karar_satiri: string | null }; balon: { kisa: { en: string; tr: string } } }[];
    };
    const r = kayit.kayitlar.find((k) => k.kod === AKIS_ESIK_KODU)!;
    expect(r.durum).toBe('READER_KARARI');
    expect(r.kaynak.karar_satiri).toMatch(/DURUM\.md.*S4-D.*L011.*L033/);
    expect(r.olgu).toContain(`≥ ${AKIS_ESIK_USD.toLocaleString('de-DE')} $`);
    expect(r.balon.kisa.en).toContain(`$${AKIS_ESIK_USD.toLocaleString('en-US')} and up`);
    expect(r.balon.kisa.tr).toContain(`$${AKIS_ESIK_USD.toLocaleString('de-DE')} ve üstü`);
  });
});
