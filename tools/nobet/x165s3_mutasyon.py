#!/usr/bin/env python3
"""X165-S3 · KARAR 153 Ek 2 (i) — gözcü kalp atışı mutasyonu. X80 deseni: her mutant tek çapayı değiştirir, hedef testler
izole DB'de koşar; ÖLDÜ yalnız «Tests: n failed» ile (derlenmeyen mutant KOŞU HATASI).
Hedef: tests/sk/sk-x165-s3-kalp.test.ts + tests/sk/sk-x165-canli-pnl.test.ts (saf; tam süit değil → kilit alınmaz).
Kullanım: python3 tools/nobet/x165s3_mutasyon.py <Server kökü> [ön ek ...]"""
import os, re, subprocess, sys, time

KOK = sys.argv[1]
SEC = sys.argv[2:]
GZ = 'src/features/sk-terminal/terminal.gozcu.ts'
EP = 'src/features/leverage/activeMission/equity.projected.ts'
TESTLER = ['tests/sk/sk-x165-s3-kalp.test.ts', 'tests/sk/sk-x165-canli-pnl.test.ts']
MUTANTLAR = [
    # ── pcs:update kalbi ──
    ('k01-kalp-yok', GZ, '    if (pcs === iz.sonPcs && gecen < KALP_MS) return;\n', '    if (pcs === iz.sonPcs) return;\n'),
    ('k02-kalp-her-sn', GZ, '    if (pcs === iz.sonPcs && gecen < KALP_MS) return;\n', ''),
    ('k03-kalp-esik-ustu', GZ, 'export const KALP_MS = TAZE_MS - TIK_BOSLUGU_PAYI_MS;', 'export const KALP_MS = TAZE_MS + 1_000;'),  # S3c: çapa yeni satır
    ('k04-kalp-sik', GZ, 'export const KALP_MS = TAZE_MS - TIK_BOSLUGU_PAYI_MS;', 'export const KALP_MS = TAZE_MS - 4_000;'),  # S3c: 2 sn → 1 sn
    ('k05-alt-aralik-yok', GZ, '    if (gecen < PNL_YAYIN_ARALIGI_MS) return;\n', ''),
    ('k06-kalp-degisimde-sifirlanmaz', GZ, '    iz.sonPnlYayini = now;\n', '    if (pcs !== iz.sonPcs) iz.sonPnlYayini = now;\n'),
    # ── equity kalbi ──
    ('e01-gozcu-kalp-vermez', GZ, '        kalp: { sonAn: this.sonProjectedAni, ms: KALP_MS, simdi: now },\n', ''),
    ('e02-kalp-dalinda-don', EP, '    if (!kalp || sonAn === undefined || kalp.simdi - sonAn < kalp.ms) return null;', '    return null;'),
    ('e03-kalp-araliksiz', EP, '    if (!kalp || sonAn === undefined || kalp.simdi - sonAn < kalp.ms) return null;', '    if (!kalp || sonAn === undefined) return null;'),
    ('e04-kalp-ani-yazilmaz', EP, '  kalp?.sonAn.set(userId, kalp.simdi);\n', ''),
    ('e05-worker-da-kalp', EP, '    if (!kalp || sonAn === undefined || kalp.simdi - sonAn < kalp.ms) return null;', '    if (kalp && sonAn !== undefined && kalp.simdi - sonAn < kalp.ms) return null;'),
    ('e06-equity-alt-aralik-yok', GZ, '    if (!kalpDenemesi && now - sonDeneme < EQUITY_YAYIN_ARALIGI_MS) return;\n', ''),  # S3b: çapa yeni kapı satırı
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
