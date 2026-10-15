# Blok 216 mutasyon karnesi: iOS kökünün APFS klonunda (sahne) koşar, canlı ağaca dokunmaz.
# Kullanım: CHW_IOS_KAYNAK=<ana IOS kökü> python3 karne/216/mutasyon-216.py <sahne dizini> <Server kökü>
# Yalnız doğrudan koşulur; import edilirse mutasyon koşmadan hata verir.
import os, re, shutil, subprocess, sys
if __name__ != "__main__":
    raise ImportError("mutasyon-216 import edilmez; doğrudan koş")
S = sys.argv[1]; SRV = sys.argv[2]
KAYNAK = os.path.join(os.environ['CHW_IOS_KAYNAK'], 'CryptoHighway')  # ana IOS/ kökü
SAHNE = os.path.join(S, 'ios216')
L = 'CryptoHighway/Localization'
def sahne():
    if os.path.exists(SAHNE): shutil.rmtree(SAHNE)
    os.makedirs(SAHNE)
    subprocess.run(['cp', '-c', '-R', KAYNAK, os.path.join(SAHNE, 'CryptoHighway')], check=True)
def degis(rel, a, b, n=1):
    p = os.path.join(SAHNE, rel); s = open(p, encoding='utf8').read()
    assert s.count(a) >= 1, (rel, a); s = s.replace(a, b, n); open(p, 'w', encoding='utf8').write(s)
def sil_blok(rel, anahtar):
    p = os.path.join(SAHNE, rel); s = open(p, encoding='utf8').read()
    m = re.search(r'\t<key>' + re.escape(anahtar) + r'</key>\n\t<dict>.*?\n\t</dict>\n', s, re.S)
    assert m, anahtar; open(p, 'w', encoding='utf8').write(s[:m.start()] + s[m.end():])
def blok_degis(rel, anahtar, a, b):
    p = os.path.join(SAHNE, rel); s = open(p, encoding='utf8').read()
    m = re.search(r'\t<key>' + re.escape(anahtar) + r'</key>\n\t<dict>.*?\n\t</dict>\n', s, re.S)
    assert m and a in m.group(0), anahtar
    open(p, 'w', encoding='utf8').write(s[:m.start()] + m.group(0).replace(a, b, 1) + s[m.end():])
MUT = [
  ('P5', 'TR stringsdict road.break.longest yok', lambda: sil_blok(f'{L}/tr.lproj/Localizable.stringsdict', 'road.break.longest')),
  ('P5', 'TR road.break.days deger tipi d->@', lambda: blok_degis(f'{L}/tr.lproj/Localizable.stringsdict', 'road.break.days', '<key>NSStringFormatValueTypeKey</key>\n\t\t\t<string>d</string>', '<key>NSStringFormatValueTypeKey</key>\n\t\t\t<string>@</string>')),
  ('P5', 'EN iki road.break cogul satiri yok', lambda: (sil_blok(f'{L}/en.lproj/Localizable.stringsdict', 'road.break.days'), sil_blok(f'{L}/en.lproj/Localizable.stringsdict', 'road.break.longest'))),
  ('P5', 'road.break.days hem strings hem stringsdict', lambda: degis(f'{L}/en.lproj/Localizable.strings', '\n', '\n"road.break.days" = "%d days.";\n')),
  ('P5', 'TR stringsdict fazla road anahtari', lambda: degis(f'{L}/tr.lproj/Localizable.stringsdict', '\t<key>road.break.days</key>', '\t<key>road.break.extra</key>\n\t<dict>\n\t\t<key>NSStringLocalizedFormatKey</key>\n\t\t<string>%#@d@</string>\n\t</dict>\n\t<key>road.break.days</key>')),
  ('Y0', 'sabitAyrinti anahtari tabloda yok', lambda: degis('CryptoHighway/Components/Inventory/KokenKapisi.swift', 'AppLocale.t("koken.band.first10k")', 'AppLocale.t("koken.band.first10kX")')),
  ('Y0', 'EN tabloda first10k satiri yok', lambda: degis(f'{L}/en.lproj/Localizable.strings', '"koken.band.first10k" = "FIRST 10,000";', '')),
  ('Y0', 'sabitAyrinti olay case nil', lambda: degis('CryptoHighway/Components/Inventory/KokenKapisi.swift', 'case .olay:          return AppLocale.t("koken.band.first10k")', 'case .olay:          return nil')),
]
env = dict(os.environ, CHW_IOS_DIR=SAHNE, CHW_IOS_KOK=SAHNE)
sonuc = []
for kod, ad, f in MUT:
    sahne(); f()
    test = 'tests/mission/streak-merdiveni-parite.test.ts' if kod == 'P5' else 'tests/user/koken-sicili-sozlesmesi.test.ts'
    r = subprocess.run(['node', './node_modules/jest/bin/jest.js', test], cwd=SRV, env=env, capture_output=True, text=True)
    m = re.search(r'Tests:.*', r.stderr + r.stdout)
    sonuc.append((kod, ad, 'KIRMIZI' if r.returncode != 0 else 'YESIL!', m.group(0) if m else '?'))
    print(sonuc[-1], flush=True)
shutil.rmtree(SAHNE)
olduren = sum(1 for s in sonuc if s[2] == 'KIRMIZI')
print(f'mutasyon {olduren}/{len(sonuc)}')
