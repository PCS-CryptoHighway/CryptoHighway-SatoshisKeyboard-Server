/**
 * `src/test-support/stringsdict.ts` — ayna nöbetlerinin `.stringsdict` okuyucusu (S-P08 d2, 2026-11-02).
 * Kural: anahtar = biçim anahtarı, her `%[n$]#@değişken@` o değişkenin `other` biçimiyle açılır. Gevşeme yok:
 * dosyada olmayan anahtar haritada da yok (ayna nöbeti «CANLIDA_YOK»/eksik der); `other`ı olmayan kayıt hata.
 * Girdiler SENTETİK plist parçalarıdır (gerçek iOS dosyası ayna nöbetlerinde okunur).
 */
import { konumsuz, stringsdictDigerleri } from '../../src/test-support/stringsdict';

const plist = (govde: string) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
${govde}
</dict>
</plist>`;

const kayit = (anahtar: string, bicim: string, one: string, other: string | null) => `	<key>${anahtar}</key>
	<dict>
		<key>NSStringLocalizedFormatKey</key>
		<string>${bicim}</string>
		<key>n</key>
		<dict>
			<key>NSStringFormatSpecTypeKey</key>
			<string>NSStringPluralRuleType</string>
			<key>NSStringFormatValueTypeKey</key>
			<string>d</string>
			<key>one</key>
			<string>${one}</string>${other === null ? '' : `
			<key>other</key>
			<string>${other}</string>`}
		</dict>
	</dict>`;

describe('stringsdict okuyucusu', () => {
  it('`other` biçimi seçilir (one değil); biçim anahtarının çevresi korunur; XML kaçışları çözülür', () => {
    const t = stringsdictDigerleri(
      plist(
        [
          kayit('lfa.rank.above.line', '%2$#@n@', 'ABOVE YOU · %1$@ · %2$d TAP AHEAD', 'ABOVE YOU · %1$@ · %2$d TAPS AHEAD'),
          kayit('x.cevre', 'Önce · %#@n@ · sonra', '%d yol', '%d yollar &amp; &lt;b&gt;'),
        ].join('\n'),
      ),
    );
    expect([...t.keys()]).toEqual(['lfa.rank.above.line', 'x.cevre']);
    expect(t.get('lfa.rank.above.line')).toBe('ABOVE YOU · %1$@ · %2$d TAPS AHEAD');
    expect(t.get('x.cevre')).toBe('Önce · %d yollar & <b> · sonra');
  });

  it('gevşeme yok: dosyada olmayan anahtar yok sayılmaz, haritada da YOK; `other`ı olmayan kayıt hata; kök yoksa hata', () => {
    const t = stringsdictDigerleri(plist(kayit('harita.more', '%2$#@n@', '+%1$@ MORE ROAD', '+%1$@ MORE ROADS')));
    expect(t.has('lfa.rank.above.you')).toBe(false);
    expect(() => stringsdictDigerleri(plist(kayit('k', '%#@n@', 'tek', null)))).toThrow(/other biçimi yok/);
    expect(() => stringsdictDigerleri('<dict></dict>')).toThrow(/kök <dict> yok/);
  });

  it('konumsuz: tek yer tutuculu cümlede `%1$@` → `%@` (stringsdict konumlu yazmak zorunda); öteki metne dokunmaz', () => {
    expect(konumsuz('+%1$@ MORE ROADS')).toBe('+%@ MORE ROADS');
    expect(konumsuz('%2$d of %1$@')).toBe('%d of %@');
    expect(konumsuz('100% sure')).toBe('100% sure');
  });
});
