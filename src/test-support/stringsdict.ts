/**
 * iOS `.stringsdict` OKUYUCUSU — ayna nöbetleri için (S-P08 d2, 2026-11-02).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * iOS E8 çoğul triyajı (44439c9a) sayı taşıyan satırları `.strings`ten
 * `.stringsdict`e taşıdı (`lfa.rank.above.line` · `lfa.rank.above.you` ·
 * `harita.more` …). Yalnız `.strings` okuyan Server ayna nöbetleri
 * (`paralel-kulvar` YASA-14 · `envanter-haritasi` YASA-13) anahtarı «yok»
 * saydı — cümle yerindeydi, ölçü eskiydi. iOS tarafı aynı satırı stringsdict
 * `other` biçiminden okur (`paralel_kulvar` Y7 · `rol_sozu` R1).
 *
 * ═══ KURAL ═══════════════════════════════════════════════════════════════
 * Üst düzey her anahtarın metni = `NSStringLocalizedFormatKey` içindeki her
 * `%[n$]#@değişken@` yerine o değişkenin **`other`** biçimi (çoğul kuralının
 * genel hâli; dondurulmuş cümle hep çoğul biçimdir). Nöbet gevşemez: anahtar
 * İKİ dosyada da yoksa yine «yok»; `other`ı olmayan değişken = bozuk kayıt
 * (hata, sessiz boş değil).
 */
import fs from 'fs';

/** `.stringsdict` (plist XML) kaynağı → anahtar → `other` biçimiyle açılmış metin. */
export function stringsdictDigerleri(kaynak: string): Map<string, string> {
  const tablo = new Map<string, string>();
  const src = kaynak.replace(/<!--[\s\S]*?-->/g, '');
  const kok = /<plist[^>]*>\s*<dict>([\s\S]*)<\/dict>\s*<\/plist>/.exec(src);
  if (!kok) throw new Error('STRINGSDICT_COZULEMEDI: kök <dict> yok');
  const govde = kok[1]!;
  // Üst düzey `<key>…</key><dict>…</dict>` çiftleri: iç içe <dict> derinliği sayılarak kesilir.
  let i = 0;
  while (i < govde.length) {
    const k = /<key>([^<]+)<\/key>\s*<dict>/g;
    k.lastIndex = i;
    const e = k.exec(govde);
    if (!e) break;
    let derinlik = 1;
    let j = e.index + e[0].length;
    const bas = j;
    while (derinlik > 0 && j < govde.length) {
      const ac = govde.indexOf('<dict>', j);
      const kapa = govde.indexOf('</dict>', j);
      if (kapa < 0) throw new Error(`STRINGSDICT_COZULEMEDI: ${e[1]} kapanmıyor`);
      if (ac >= 0 && ac < kapa) {
        derinlik += 1;
        j = ac + 6;
      } else {
        derinlik -= 1;
        j = kapa + 7;
      }
    }
    tablo.set(e[1]!, acilmis(e[1]!, govde.slice(bas, j - 7)));
    i = j;
  }
  return tablo;
}

function deger(govde: string, anahtar: string): string | null {
  const e = new RegExp(`<key>${anahtar}</key>\\s*<string>((?:[^<]|<(?!/string>))*)</string>`).exec(govde);
  return e ? xmlCoz(e[1]!) : null;
}

const xmlCoz = (s: string): string => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** Biçim anahtarındaki her değişkeni o değişkenin `other` biçimiyle açar. */
function acilmis(anahtar: string, govde: string): string {
  const bicim = deger(govde, 'NSStringLocalizedFormatKey');
  if (bicim === null) throw new Error(`STRINGSDICT_COZULEMEDI: ${anahtar} NSStringLocalizedFormatKey yok`);
  return bicim.replace(/%(?:\d+\$)?#@(\w+)@/g, (_m, degisken: string) => {
    const blok = new RegExp(`<key>${degisken}</key>\\s*<dict>([\\s\\S]*?)</dict>`).exec(govde);
    const other = blok ? deger(blok[1]!, 'other') : null;
    if (other === null) throw new Error(`STRINGSDICT_COZULEMEDI: ${anahtar}.${degisken} other biçimi yok`);
    return other;
  });
}

/** `.strings` yolunun kardeş `.stringsdict`i varsa okunmuş tablosu; yoksa boş (dosyanın kendisi isteğe bağlıdır). */
export function kardesStringsdict(stringsYolu: string): Map<string, string> {
  const yol = stringsYolu.replace(/\.strings$/, '.stringsdict');
  return fs.existsSync(yol) ? stringsdictDigerleri(fs.readFileSync(yol, 'utf8')) : new Map();
}

/** Tek konumlu yer tutucu biçimi (`%1$@` → `%@`): stringsdict konumlu yazmak zorundadır; tek değişkenli cümlede sıra yoktur. */
export const konumsuz = (s: string): string => s.replace(/%\d+\$([@d])/g, '%$1');
