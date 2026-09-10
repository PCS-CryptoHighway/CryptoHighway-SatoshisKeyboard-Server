/**
 * ŞİRKET UNVANI — HUKUK METNİNDE TEK KANONİK YAZIM (PK-compliance-14, 2026-09-10)
 *
 * ═══ KUSUR NEYDİ ═══════════════════════════════════════════════════════
 * Gizlilik Politikası'nın EN ve TR açılış paragrafı veri sorumlusunu
 * `COMPANY_DISPLAY_NAME` = "PCS Yazılım Organizasyon Limited Şirketi"
 * (okunur biçim) diye anıyor, aynı belgenin "Company / Şirket Ünvanı"
 * satırı `COMPANY_LEGAL_NAME` = tescilli unvanı basıyordu: TEK hukuki metin
 * içinde İKİ yazım. Şartlar 2026-08-22'de aynı kusurdan temizlenmişti;
 * Gizlilik'te kalmıştı. GEREK-0060 (tek kanonik yazım) + GEREK-0071 (hukuk
 * metinleri aynı commit'te hizalanır).
 *
 * ═══ YASALAR ═══════════════════════════════════════════════════════════
 *  U1 legal.route.ts'te (yorumsuz) ikinci sabit YOK: `COMPANY_DISPLAY_NAME`
 *     tanımlanmaz — ikinci yazımı yapısal olarak mümkün kılan şey oydu.
 *  U2 Dört bölüm dizisinin (PRIVACY_EN/TR · TERMS_EN/TR) metninde şirket
 *     adı her geçtiğinde TAM KANONİK biçimdir; başlık-harfli/karışık biçim 0.
 *  U3 docs/privacy-policy.md aynı kuralda.
 *  VAKUM: kanonik unvan dört dizide toplam < 6 kez geçiyorsa test KIRMIZI
 *     (metin kaybolmuş ya da çapa çürümüş demektir; "0 ihlal" boş kümeden gelemez).
 *  ⚠ Kapsam dürüstçe: marka kısaltması ("Pcs Yazılım oyunu") site kabuğu ve
 *    landing'de yaşar — hukuk metni değildir, bu test ona bakmaz.
 */
import fs from 'fs';
import path from 'path';
import { PRIVACY_EN, PRIVACY_TR, TERMS_EN, TERMS_TR } from '../../src/features/app/legal.route';

const KANON = 'PCS YAZILIM ORGANIZASYON LİMİTED ŞİRKETİ';
const LEGAL = path.resolve(process.cwd(), 'src/features/app/legal.route.ts');
const MD = path.resolve(process.cwd(), 'docs/privacy-policy.md');

/**
 * Şirket adının HER yazımını yakalar (büyük/küçük, i/ı, boşluk farkı).
 * ⚠ `İ` (U+0130) `/i` bayrağıyla `[iı]`ya EŞLEŞMEZ (Unicode basit katlama yok):
 * ilk yazım kanonik unvanı "…ORGANIZASYON"da kesip 8 sahte ihlal üretti.
 * Türkçe i-ailesi AÇIKÇA yazılır: `[iıİI]`.
 */
const AD = /p\s*c\s*s\s+yaz[ıiİI]l[ıiİI]m(?:\s+organ[iıİI]zasyon)?(?:\s+l[iıİI]m[iıİI]ted)?(?:\s+ş[iıİI]rket[iıİI])?/giu;

function yorumsuz(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function kanonDisi(metin: string): string[] {
  return (metin.match(AD) ?? []).filter(m => m !== KANON);
}

describe('Şirket unvanı — hukuk metninde tek kanonik yazım', () => {
  const bolumler = { PRIVACY_EN, PRIVACY_TR, TERMS_EN, TERMS_TR };
  const tumMetin = Object.values(bolumler)
    .flat()
    .map(b => JSON.stringify(b))
    .join('\n');

  it('VAKUM: kanonik unvan dört bölümde en az 6 kez geçer (metin gerçekten yüklendi)', () => {
    const n = (tumMetin.match(new RegExp(KANON, 'g')) ?? []).length;
    expect(n).toBeGreaterThanOrEqual(6);
  });

  it('U1 ikinci sabit (COMPANY_DISPLAY_NAME) legal.route.ts kodunda YOK', () => {
    const kod = yorumsuz(fs.readFileSync(LEGAL, 'utf8'));
    expect(kod).not.toMatch(/COMPANY_DISPLAY_NAME/);
  });

  it('U2 dört bölümde şirket adı yalnız kanonik biçimde geçer', () => {
    expect(kanonDisi(tumMetin)).toEqual([]);
  });

  it('U3 docs/privacy-policy.md aynı kuralda', () => {
    const md = fs.readFileSync(MD, 'utf8');
    expect((md.match(new RegExp(KANON, 'g')) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(kanonDisi(md)).toEqual([]);
  });
});
