#!/usr/bin/env python3
"""X219 · API ortak kapanışı (HTTP + WS) mutasyonu. Her mutant tek çapa; ÖLDÜ yalnız «Tests: n failed» ile (derlenmeyen
mutant KOŞU HATASI). Hedef: tests/workers/x219-api-kapanisi.test.ts (gerçek yerel sunucu, port 0).
Kullanım: python3 tools/nobet/x219_mutasyon.py <Server kökü> [ön ek ...]"""
import os, re, subprocess, sys, time

KOK = sys.argv[1]
SEC = sys.argv[2:]
AK = 'src/core/process/api-kapanisi.ts'
SV = 'src/server.ts'
TESTLER = ['tests/workers/x219-api-kapanisi.test.ts']
MUTANTLAR = [
    ('h01-bosa-duseni-kapatmaz', AK, "setInterval(() => server.closeIdleConnections(), BOSTA_KAPAT_MS)", "setInterval(() => undefined, BOSTA_KAPAT_MS)"),
    ('h02-yeni-baglanti-alir', AK, "          server.close(() => {\n            clearInterval(bosalt);\n            bitti();\n          });", "          clearInterval(bosalt);\n          bitti();"),
    ('w01-1001-yollamaz', AK, "          for (const c of wss.clients) c.close(1001, 'server shutdown');\n", ""),
    ('w02-kesmez', AK, "const kes = setTimeout(() => wss.clients.forEach((c) => c.terminate()), kesmeMs);", "const kes = setTimeout(() => undefined, kesmeMs);"),
    ('s01-sunucu-kurmaz', SV, "    ...apiKapanisIscileri(server, wss),\n", ""),
    ('s02-prisma-kapanmaz', SV, "      { ad: 'prisma', dur: () => prisma.$disconnect() },\n", ""),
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
