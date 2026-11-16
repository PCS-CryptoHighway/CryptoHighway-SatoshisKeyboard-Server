/**
 * KARAR 91 · forge engel cümleleri · Blok 332 (2026-10-15)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Kesme işareti EN ve TR'de tek karakter: düz ' (U+0027). `engel.rules.ts`
 * oyuncuya giden red cümlelerini (`engelMetni` · `keysKaynakSatiri`) kıvrık ’
 * ile yazıyordu; `.ts` olduğu için katalog süpürmesinin dışında kalmıştı. Web
 * (`w-paket-113` F2 · `w-info-101` F1) bu cümleyi bayt bayt karşılaştırır.
 * `paket.service.ts` KEYS paket reddi aynı cümleyi `keysKaynakSatiri` ile
 * birleştirir — tek cümlede iki işaret kalmasın diye o satır da düzeldi.
 *
 *   E1 engel cümlelerinin TAMAMI (her kod, EN + TR, iki KEYS kaynak satırı) ve
 *      paket reddi: U+2018 / U+2019 0; düz ' ile beklenen dört cümle birebir.
 *   E2 src/**\/*.ts yorum dışı satırlarda U+2018 / U+2019: dosya başına sayım
 *      BORÇ defterini aşamaz; defterde olmayan dosyada 0. Hukuki metin istisnası
 *      adıyla tutulur — bugün ölçüldü: 0 (liste boş).
 *      BORÇ = Blok 332 tabanında (7e0b755d) ölçülen, bu dilimin kapsamı dışındaki
 *      oyuncu dizeleri (17 dosya · 80 işaret). Kapanış: Server Blok 216
 *      (`sk-server-216` 6f7d7cb9, src süpürmesi) + sonraki dilim. Defter yalnız
 *      küçülür; sayı düşünce satır güncellenir.
 *   E3 vakum: ağaç gerçekten yürünür (> 500 dosya), engel cümlesi gerçekten okunur.
 *
 * Blok 337 (orkestra KARARI, KARAR 91 öneri 2): rakam/sembol sonrası ’ — `kunye.katalog.ts`
 * `$'ının` · `kavsak.katalog.ts` `season_2'nin` düz (E4). E2 deseni HER ’ (harf arası değil);
 * tek ad istisnası `gun-defteri` algılayıcısı (`YASAK_SAKINLESTIRME` 'don’t worry' / 'it’s okay',
 * iki biçimi bilerek arar). Defter küçüldü: gun-defteri 12 → 10 (algılayıcı istisnaya), künye 4 → 3,
 * kavşak 4 → 3. Ölçülüp ATLANAN (Server Blok 216 aynı/bitişik satırı değiştirir → çakışma):
 * `ilerleme.metin.tr.ts:36` `+1’i` · `:37` `%85’ten` · `kanit-raflari.katalog.ts:493` `25’i`;
 * `kunye.katalog.ts:259` `+0’da` Server Blok 241'in (dokunulmadı).
 *
 * Mutasyon karnesi: `tools/nobet/kesme_engel_332_mutasyon.py`.
 */
import fs from 'fs';
import path from 'path';
import { engelMetni, keysKaynakSatiri } from '../../src/features/sk-forge/engel.rules';

const KIVRIK = /[\u2018\u2019]/g;
const KIVRIK_VAR = /[\u2018\u2019]/;

/** Hukuki metin istisnası: `dosya → işaret sayısı`. Bugün ölçüldü: boş. */
const HUKUKI_ISTISNA: Record<string, number> = {};

/**
 * Algılayıcı ad istisnası (Blok 337): bu satırlar oyuncu metni değil, yasak söz listesidir ve
 * iki biçimi bilerek arar. Satır birebir eşleşir; satır yoksa istisna ölü sayılır (E2b).
 */
const ALGILAYICI: Record<string, string[]> = {
  'src/content/gun-defteri/gun-defteri.icerik.ts': ["  'don\u2019t worry',", "  'it\u2019s okay',"],
};

/** KARAR 91 borcu (Blok 332 tabanı ölçümü, Blok 337 küçültmesi; yalnız küçülür). */
const BORC: Record<string, number> = {
  'src/content/agirlik-kapisi/agirlik-kapisi.icerik.ts': 1,
  'src/content/av-defteri/av-defteri.icerik.ts': 7,
  'src/content/gun-defteri/gun-defteri.icerik.ts': 10,
  'src/content/koken-muhru/koken-muhru.icerik.ts': 2,
  'src/features/app/landing.route.ts': 1,
  'src/features/app/site.route.ts': 5,
  'src/features/items/kunye/kunye.katalog.ts': 3,
  'src/features/keep/keep.katalogu.ts': 10,
  'src/features/season/kavsak.katalog.ts': 3,
  'src/features/sefer/sefer.icerik.ts': 2,
  'src/features/sk-efsane/efsane.service.ts': 3,
  'src/features/sk-ilerleme/deneme.service.ts': 1,
  'src/features/sk-ilerleme/growth.rules.ts': 1,
  'src/features/sk-ilerleme/ilerleme.metin.tr.ts': 12,
  'src/features/sk-ilerleme/trial.rules.ts': 2,
  'src/features/sk-train/ilerleme.service.ts': 1,
  'src/features/user/item/kanit-raflari.katalog.ts': 12,
};

const ENGEL_KODLARI = [
  { kod: 'TRIAL' },
  { kod: 'MAX' },
  { kod: 'MASTER_MISSING' },
  { kod: 'LEGEND_LOST' },
  { kod: 'MATERIAL_REQUIRED' },
  { kod: 'MATERIAL_NOT_IDENTICAL' },
  { kod: 'MATERIAL_IN_USE' },
  { kod: 'MASTER_LEVEL', seviye: 7 },
  { kod: 'MASTER_TIER', kademe: 'paragon' },
] as const;

const KOK = path.resolve(__dirname, '../..');

function kivrikSayimi(): { dosya: number; sayim: Record<string, number> } {
  const sayim: Record<string, number> = {};
  let dosya = 0;
  const yuru = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) yuru(p);
      else if (e.name.endsWith('.ts')) {
        dosya++;
        const rel = path.relative(KOK, p).split(path.sep).join('/');
        for (const satir of fs.readFileSync(p, 'utf8').split('\n')) {
          if (/^\s*(\*|\/\/|\/\*)/.test(satir)) continue;
          if (ALGILAYICI[rel]?.includes(satir)) continue;
          const n = (satir.match(KIVRIK) ?? []).length;
          if (n) sayim[rel] = (sayim[rel] ?? 0) + n;
        }
      }
    }
  };
  yuru(path.join(KOK, 'src'));
  return { dosya, sayim };
}

describe('Blok 332 · KARAR 91 — forge engel cümlelerinde kesme tek karakter', () => {
  it('E1 engel cümleleri + KEYS kaynak satırları + paket reddi: kıvrık 0, düz cümle birebir', () => {
    const cumleler: Array<[string, string]> = [];
    for (const e of ENGEL_KODLARI) {
      const m = engelMetni(e as never);
      cumleler.push([`${e.kod}.en`, m.en], [`${e.kod}.tr`, m.tr]);
    }
    for (const acik of [true, false]) {
      const k = keysKaynakSatiri(acik);
      cumleler.push([`keys.${acik}.en`, k.en], [`keys.${acik}.tr`, k.tr]);
    }
    expect(cumleler.length).toBe(22); // E3 vakum
    expect(cumleler.filter(([, s]) => KIVRIK_VAR.test(s)).map(([ad]) => ad)).toEqual([]);

    expect(engelMetni({ kod: 'MATERIAL_NOT_IDENTICAL' } as never).en).toBe("That item isn't an identical copy.");
    expect(engelMetni({ kod: 'MASTER_LEVEL', seviye: 7 } as never).tr).toBe(
      "Master'ın seviyesi 7. Önce Master'ı reforge et: hiçbir eşya onun seviyesini geçemez; önce Master'a vur, sonra eşyaya.",
    );
    // Onay 290 (3b): mod adı Craft → Ranked (plan § 0.3 «Canlı dil»); cümlenin geri kalanı aynı.
    expect(keysKaynakSatiri(true).en).toBe("KEYS are earned only from Ranked ranking at the daily cutoff; they can't be bought.");
    expect(keysKaynakSatiri(false).en).toBe("Ranked ranking doesn't pay KEYS yet; KEYS can't be bought.");

    // paket reddi birleşik cümlesi (kaynak satırı engel.rules'tan gelir)
    const paket = fs.readFileSync(path.join(KOK, 'src/features/sk-paket/paket.service.ts'), 'utf8');
    expect(paket).toContain("en: `KEYS can't open packs yet. ${kaynak.en}`");
  });

  it('E2 src/**/*.ts yorum dışı U+2018/2019: borç defterini aşmaz, defter dışı dosyada 0', () => {
    const { dosya, sayim } = kivrikSayimi();
    expect(dosya).toBeGreaterThan(500); // E3 vakum
    const izin = { ...BORC, ...HUKUKI_ISTISNA };
    const asim = Object.entries(sayim)
      .filter(([f, n]) => n > (izin[f] ?? 0))
      .map(([f, n]) => `${f}: ${n} > ${izin[f] ?? 0}`);
    expect(asim).toEqual([]);
    expect(sayim['src/features/sk-forge/engel.rules.ts'] ?? 0).toBe(0);
    expect(sayim['src/features/sk-paket/paket.service.ts'] ?? 0).toBe(0);
  });

  it('E2b defter yalnız borç: engel.rules ve paket.service defterde değil, hukuki istisna bugün boş', () => {
    expect(Object.keys(BORC)).not.toContain('src/features/sk-forge/engel.rules.ts');
    expect(Object.keys(BORC)).not.toContain('src/features/sk-paket/paket.service.ts');
    expect(HUKUKI_ISTISNA).toEqual({});
    // algılayıcı istisnası canlı: her satır dosyasında birebir duruyor (ölü istisna kalmaz)
    for (const [f, satirlar] of Object.entries(ALGILAYICI)) {
      const s = fs.readFileSync(path.join(KOK, f), 'utf8').split('\n');
      for (const x of satirlar) expect({ f, x, var: s.includes(x) }).toEqual({ f, x, var: true });
    }
  });

  it('E4 Blok 337 — rakam/sembol sonrası kesme düz: künye Ultimate şablonu · kavşak gerekçesi', () => {
    const kunye = fs.readFileSync(path.join(KOK, 'src/features/items/kunye/kunye.katalog.ts'), 'utf8');
    const kavsak = fs.readFileSync(path.join(KOK, 'src/features/season/kavsak.katalog.ts'), 'utf8');
    expect(kunye).toContain("sablonTR: \"Ultimate, Sanal $'ının üstüne +%{n} Gold öder · günde en çok 1.000 Gold.\",");
    expect(kavsak).toContain("\"Aktif sezonun ekonomisi CANLI BİR SÖZLEŞMEDİR: season_2'nin ödemeli \" +");
  });
});
