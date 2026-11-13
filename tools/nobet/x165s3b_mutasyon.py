#!/usr/bin/env python3
"""X165-S3b · KARAR 153 Ek 2 (i) — equity kalbi gerçek tik ızgarasında. X80 deseni: her mutant tek çapayı değiştirir, hedef
testler izole DB'de koşar; ÖLDÜ yalnız «Tests: n failed» ile (derlenmeyen mutant KOŞU HATASI).
Hedef: tests/sk/sk-x165-s3b-kalp-izgara.test.ts + sk-x165-s3-kalp + sk-x165-canli-pnl (saf; tam süit değil).
S3 mutantları (`x165s3_mutasyon.py`) aynı hedeflerle ayrıca koşar (gerileme).
Kullanım: python3 tools/nobet/x165s3b_mutasyon.py <Server kökü> [ön ek ...]"""
import os, re, subprocess, sys, time

KOK = sys.argv[1]
SEC = sys.argv[2:]
GZ = 'src/features/sk-terminal/terminal.gozcu.ts'
TESTLER = ['tests/sk/sk-x165-s3b-kalp-izgara.test.ts', 'tests/sk/sk-x165-s3-kalp.test.ts', 'tests/sk/sk-x165-canli-pnl.test.ts']
MUTANTLAR = [
    ('g01-kalp-kapiyi-bekler', GZ, "    if (!kalpDenemesi && now - sonDeneme < EQUITY_YAYIN_ARALIGI_MS) return;", "    if (now - sonDeneme < EQUITY_YAYIN_ARALIGI_MS) return;"),
    ('g02-sel-bekcisi-yok', GZ, " && now - sonYayin >= KALP_MS && sonDeneme < sonYayin + KALP_MS;", " && now - sonYayin >= KALP_MS;"),
    ('g03-kalp-gec', GZ, "const kalpDenemesi = sonYayin !== undefined && now - sonYayin >= KALP_MS &&", "const kalpDenemesi = sonYayin !== undefined && now - sonYayin >= KALP_MS + 1_000 &&"),
    ('g04-kapi-hic-yok', GZ, "    if (!kalpDenemesi && now - sonDeneme < EQUITY_YAYIN_ARALIGI_MS) return;", "    if (!kalpDenemesi && now - sonDeneme < 0) return;"),
    ('g05-kalp-erken', GZ, "const kalpDenemesi = sonYayin !== undefined && now - sonYayin >= KALP_MS &&", "const kalpDenemesi = sonYayin !== undefined && now - sonYayin >= 0 &&"),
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
