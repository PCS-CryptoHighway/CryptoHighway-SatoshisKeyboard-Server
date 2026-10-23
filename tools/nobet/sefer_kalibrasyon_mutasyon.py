"""KARAR 128 (Blok 421) mutasyon nöbeti — ters kural.

Her mutant derlenir ve izole DB'de `tests/sefer/sefer-kalibrasyon-421.test.ts`
koşar; mutant ÖLMELİ (süit kırmızı). Derlenmeyen mutant geçersiz sayılır.
Kullanım (Server kökünden):  python3 tools/nobet/sefer_kalibrasyon_mutasyon.py [koşucu]
`koşucu` verilmezse `bash scripts/test-izole.sh`.
"""
import os
import subprocess
import sys

W = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
KOSUCU = sys.argv[1:] or ['bash', 'scripts/test-izole.sh']
TEST = 'tests/sefer/sefer-kalibrasyon-421.test.ts'
K = 'src/features/sefer/sefer.kalibrasyon.ts'
S = 'src/features/sefer/sefer.service.ts'
MUT = [
    ('M1 sayaç yanlış dönem (DAILY)', K, "periodType: 'ALL_TIME', periodStart: getStartsOfAllTime()", "periodType: 'DAILY', periodStart: getStartsOfAllTime()"),
    ('M2 bayrak yok sayılır', K, "  skModulAcikMi(userId, SEFER_KALIBRASYON_BAYRAGI);", "  Promise.resolve(true || skModulAcikMi(userId, SEFER_KALIBRASYON_BAYRAGI));"),
    ('M3 açık pencere kontrolü yok', K, "      where: { userId, basamak: once.basamak, hedefBasamak: null },", "      where: { userId },"),
    ('M4 sıra atlanır', K, "  const hedefBasamak = once.basamak + 1;", "  const hedefBasamak = Math.min(3, once.basamak + 2);"),
    ('M5 erken mühür', K, "  if (!kalibrasyonTamamMi(atilan, hedefBasamak)) {", "  if (!kalibrasyonTamamMi(atilan + 1, hedefBasamak)) {"),
    ('M6 taban yazılmaz', K, "      data: { hedefBasamak, taban, yatirildiAt: new Date() },", "      data: { hedefBasamak, taban: 0, yatirildiAt: new Date() },"),
    ('M7 kapalıyken alan sızar', S, "    ...((await kalibrasyonAcikMi(userId)) ? { kalibrasyon: await kalibrasyonOku(userId) } : {}),", "    ...{ kalibrasyon: await kalibrasyonOku(userId) },"),
    ('M8 kapalıyken basamak okunur', S, "    kalibrasyonBasamagi: (await kalibrasyonAcikMi(userId)) ? (await kalibrasyonOku(userId)).basamak : 0,", "    kalibrasyonBasamagi: (await kalibrasyonOku(userId)).basamak,"),
]

out = []
for i, (ad, f, a, b) in enumerate(MUT):
    p = os.path.join(W, f)
    s = open(p, encoding='utf8').read()
    assert s.count(a) == 1, (ad, s.count(a))
    open(p, 'w', encoding='utf8').write(s.replace(a, b))
    try:
        tsc = subprocess.run(['npx', 'tsc', '--noEmit', '-p', '.'], cwd=W, capture_output=True, text=True)
        if tsc.returncode != 0:
            out.append(f'{ad}: DERLENMEDİ (geçersiz mutant)\n  {tsc.stdout[:300]}')
            continue
        args = KOSUCU + ([f'm{i}'] if KOSUCU[0].endswith('kos.sh') else []) + [TEST]
        r = subprocess.run(args, cwd=W, capture_output=True, text=True)
        sat = [l.strip() for l in (r.stdout + r.stderr).splitlines() if '✕' in l or 'Tests:' in l]
        out.append(f"{ad}: {'ÖLDÜ' if r.returncode != 0 else 'YAŞADI'}\n  " + '\n  '.join(sat))
    finally:
        open(p, 'w', encoding='utf8').write(s)

karne = os.path.join(W, 'tools/nobet/sefer-kalibrasyon-mutasyon-karnesi.txt')
open(karne, 'w', encoding='utf8').write('\n'.join(out) + '\n')
print('\n'.join(out))
