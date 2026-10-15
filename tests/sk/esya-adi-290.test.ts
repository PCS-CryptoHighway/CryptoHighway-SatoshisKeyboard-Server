/**
 * EŞYA ADI — TEK KAYNAK Server kataloğu · KARAR 105 (DERSLER satır 290) · Blok 290 (L1)
 *
 * Denetim 287 (`DENETIM-ESYA-AD-2026-10-15.md` §B/§C/§E) ölçtü:
 *   · Pack kataloğu `itemsJson` satırında yalnız `{itemCode, quantity}` gidiyordu;
 *     ad yoktu → iOS ve RN adı koddan ÜRETİYORDU ("Itm 001", "Refinement Boost Scroll").
 *   · Seed adları iki biçim: "Refinement Boost Scroll" (oyuncu yüzeyi 200+ satır
 *     "Boost Scroll") ve Master ailesinde bitişik ("FireMaster", "RefineMaster",
 *     "AttackMaster") ↔ boşluklu ("APS Master", "Omegatsu Master").
 *   · `badge.service.ts` rozet adını koddan kuruyordu: "OMEGATSU_MASTER Badge".
 *
 * Bu süit DB'siz kaynak nöbetidir (seed metni + kaynak deseni). Davranış
 * (gerçek DB'de katalog/rozet yanıtı) `tests/purchase/paket-esya-adi-290.test.ts`.
 *   S1 seed'lerde "Refinement Boost Scroll" / "Refinement Copy Scroll" 0
 *   S2 seed'lerde bitişik "<X>Master" 0 (kod adları `*_MASTER` KALIR)
 *   S3 seed'lerdeki her ad KARAR 105 tablosuyla birebir (Master boşluklu tek biçim)
 *   S4 rozet adı koddan kurulmaz (`${…selectedPassive} Badge` deseni 0)
 *   S5 katalog `select` bloğu AYNEN (RN mağaza aynası `sunucu-aynasi/uret.mjs` okur)
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const oku = (rel: string) => fs.readFileSync(path.join(KOK, rel), 'utf8');

/** Eşya adı taşıyan bütün seed kaynakları (Denetim 287 §0 + §E sayımı). */
const SEED_DOSYALARI = [
  'src/seed/start.ts',
  'src/seed/master-items.seed.ts',
  'src/seed/item.seed.json',
  'src/seed/grant-multiplier.seed.ts',
  'src/scripts/migrate-items.ts',
];

/** KARAR 105 (d) + (e): katalog adı — kod KALIR, ad tek biçim. */
const KANON: Record<string, string> = {
  APS_MASTER: 'APS Master',
  ATACK_MASTER: 'Attack Master',
  FIRE_MASTER: 'Fire Master',
  OMEGATSU_MASTER: 'Omegatsu Master',
  REFINE_MASTER: 'Refine Master',
  ULTIMATE_MASTER: 'Ultimate Master',
  REFINEMENT_BOOST_SCROLL: 'Boost Scroll',
  REFINEMENT_COPY_SCROLL: 'Copy Scroll',
};

/** `{ itemCode: 'X', name: 'Y' }` (TS) ya da `"name": "Y", … "itemCode": "X"` (JSON) çiftleri. */
function kodAdCiftleri(rel: string): Array<[string, string]> {
  const metin = oku(rel);
  if (rel.endsWith('.json')) {
    const dizi = JSON.parse(metin) as Array<{ itemCode?: string; name?: string }>;
    return dizi
      .filter(s => typeof s.itemCode === 'string' && typeof s.name === 'string')
      .map(s => [s.itemCode as string, s.name as string]);
  }
  const out: Array<[string, string]> = [];
  const desen = /itemCode:\s*'([A-Z0-9_]+)',\s*name:\s*'([^']*)'/g;
  let m: RegExpExecArray | null;
  while ((m = desen.exec(metin))) out.push([m[1], m[2]]);
  return out;
}

describe('KARAR 105 · seed eşya adları', () => {
  it('S1 seed\'lerde "Refinement Boost Scroll" / "Refinement Copy Scroll" yok', () => {
    const bulunan = SEED_DOSYALARI.flatMap(rel =>
      oku(rel)
        .split('\n')
        .map((satir, i) => ({ yer: `${rel}:${i + 1}`, satir }))
        .filter(({ satir }) => /Refinement (Boost|Copy) Scroll/.test(satir))
        .map(({ yer }) => yer),
    );
    expect(bulunan).toEqual([]);
  });

  it('S2 seed\'lerde bitişik "<X>Master" yok (oyuncu adı boşluklu; kod `*_MASTER` kalır)', () => {
    // Değer satırları ölçülür; yorum satırı (tarihçe: "'AtackMaster' → 'Attack Master'") sayılmaz.
    const bitisik = /\b(APS|Aps|Atack|Attack|Fire|Refine|Omegatsu|Ultimate)Master\b/;
    const yorum = /^\s*(\/\/|\*|\/\*)/;
    const bulunan = SEED_DOSYALARI.flatMap(rel =>
      oku(rel)
        .split('\n')
        .map((satir, i) => ({ yer: `${rel}:${i + 1}`, satir }))
        .filter(({ satir }) => !yorum.test(satir) && bitisik.test(satir))
        .map(({ yer, satir }) => `${yer} ${satir.trim()}`),
    );
    expect(bulunan).toEqual([]);
  });

  it('S3 seed\'lerdeki her Master/scroll adı KARAR 105 tablosuyla birebir', () => {
    const sapma: string[] = [];
    let olculen = 0;
    for (const rel of SEED_DOSYALARI) {
      for (const [kod, ad] of kodAdCiftleri(rel)) {
        if (!(kod in KANON)) continue;
        olculen++;
        if (ad !== KANON[kod]) sapma.push(`${rel} ${kod} "${ad}" ≠ "${KANON[kod]}"`);
      }
    }
    expect(sapma).toEqual([]);
    // Vakum kapısı: start.ts 6 + master-items 6 + item.seed.json 2 + migrate-items 7 = 21.
    expect(olculen).toBeGreaterThanOrEqual(21);
  });

  it('S4 rozet adı koddan kurulmaz (`${…selectedPassive} Badge` yok, ad katalogdan)', () => {
    const kaynak = oku('src/features/lfa/badge/badge.service.ts');
    expect(kaynak).not.toMatch(/\$\{\s*slot\.selectedPassive\s*\}\s*Badge/);
    expect(kaynak).toMatch(/esyaAdlari\(/);
  });

  it('S5 katalog `select` bloğu aynen (RN aynası okur), ad ayrı sorgudan', () => {
    const kontrolcu = oku('src/features/purchase/purchase.controller.ts');
    const select = /getPackCatalogHandler[\s\S]*?select:\s*\{([\s\S]*?)\}/.exec(kontrolcu)?.[1] ?? '';
    const anahtarlar = select
      .split(/[,\n]/)
      .map(p => /^\s*([A-Za-z_]+)\s*:/.exec(p)?.[1])
      .filter(Boolean);
    expect(anahtarlar).toEqual([
      'key', 'appleProductId', 'googleProductId', 'name', 'description',
      'gold', 'itemsJson', 'founderWindowHours',
    ]);
    // RN aynasının yanıt eki deseni: `visible.map(p => ({ ...p, … }))` — `owned` yerinde.
    const ek = /getPackCatalogHandler[\s\S]*?visible\.map\(p => \(\{ \.\.\.p, ([\s\S]*?)\}\)\)/.exec(kontrolcu)?.[1] ?? '';
    expect(ek).toMatch(/^owned:/);
    expect(kontrolcu).toMatch(/paketSatirlarinaAd\(/);
  });
});
