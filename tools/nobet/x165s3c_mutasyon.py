#!/usr/bin/env python3
"""X165-S3c · kalp fiyat karesi boşluğuna dayanıklı (KARAR 153 Ek 2 (i)) — mutasyon. X80 deseni: her mutant tek çapayı
değiştirir, hedef testler izole DB'de koşar; ÖLDÜ yalnız «Tests: n failed» ile (derlenmeyen mutant KOŞU HATASI).
Çapa (kabul 1): KALP_MS 4000'e dönerse (c01) kırmızı.
Hedef: S3c + S3 + S3b + canlı PnL testleri (saf; tam süit değil → kilit alınmaz).
Kullanım: python3 tools/nobet/x165s3c_mutasyon.py <Server kökü> [ön ek ...]"""
import os, re, subprocess, sys, time

KOK = sys.argv[1]
SEC = sys.argv[2:]
GZ = 'src/features/sk-terminal/terminal.gozcu.ts'
TESTLER = [
    'tests/sk/sk-x165-s3c-tik-boslugu.test.ts',
    'tests/sk/sk-x165-s3-kalp.test.ts',
    'tests/sk/sk-x165-s3b-kalp-izgara.test.ts',
    'tests/sk/sk-x165-canli-pnl.test.ts',
]
KALP = 'export const KALP_MS = TAZE_MS - TIK_BOSLUGU_PAYI_MS;'
PAY = 'export const TIK_BOSLUGU_PAYI_MS = 3_000;'
MUTANTLAR = [
    ('c01-kalp-4sn', GZ, KALP, 'export const KALP_MS = TAZE_MS - 1_000;'),
    ('c02-pay-2sn', GZ, PAY, 'export const TIK_BOSLUGU_PAYI_MS = 2_000;'),
    ('c03-pay-4sn', GZ, PAY, 'export const TIK_BOSLUGU_PAYI_MS = 4_000;'),
    ('c04-pcs-kalp-4sn', GZ, '    if (pcs === iz.sonPcs && gecen < KALP_MS) return;\n', '    if (pcs === iz.sonPcs && gecen < 4_000) return;\n'),
    ('c05-equity-kalp-4sn', GZ, '        kalp: { sonAn: this.sonProjectedAni, ms: KALP_MS, simdi: now },\n', '        kalp: { sonAn: this.sonProjectedAni, ms: 4_000, simdi: now },\n'),
    ('c06-bayat-tikte-kalp', GZ, '    if (!TerminalGozcusu.canliMi(metaTs, now)) {\n', '    if (metaTs == null) {\n'),
    ('c07-asOf-uydurulur', GZ, '    const asOf = new Date(metaTs as number).toISOString();\n', '    const asOf = new Date(now).toISOString();\n'),
]


def kos():
    r = subprocess.run(['bash', 'scripts/test-izole.sh'] + TESTLER, cwd=KOK, capture_output=True, text=True, env=dict(os.environ))
    cikti = r.stdout + r.stderr
    if r.returncode != 0 and not re.search(r'^Tests:\s+\d+ failed', cikti, re.M):
        return None, cikti[-1500:]
    return r.returncode, cikti[-1500:]


sonuc = []
for ad, dosya, capa, mutant in MUTANTLAR:
    if SEC and not any(ad.startswith(x) for x in SEC):
        continue
    yol = os.path.join(KOK, dosya)
    asil = open(yol, encoding='utf-8').read()
    if asil.count(capa) != 1:
        sonuc.append((ad, f'ÇAPA {asil.count(capa)}'))
        print(ad, 'ÇAPA', asil.count(capa), flush=True)
        continue
    bas = time.time()
    try:
        open(yol, 'w', encoding='utf-8').write(asil.replace(capa, mutant))
        rc, cikti = kos()
        hk = 'KOŞU HATASI' if rc is None else ('ÖLDÜ' if rc != 0 else 'SAĞ KALDI')
        print(ad, hk, f'{time.time() - bas:.0f}s', flush=True)
        if rc is None:
            print(cikti, flush=True)
        sonuc.append((ad, hk))
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
