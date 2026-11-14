#!/usr/bin/env python3
"""X204 · seed'de üçüncü taraf / yer tutucu görsel adresi yok — mutasyon (X80 deseni; ÖLDÜ yalnız «Tests: n failed»).
Hedef: tests/seed/x204-uzak-gorsel (saf). Kullanım: python3 tools/nobet/x204_mutasyon.py <Server kökü> [ön ek ...]"""
import os, re, subprocess, sys, time

KOK = sys.argv[1]
SEC = sys.argv[2:]
ST = 'src/seed/start.ts'
UG = 'src/seed/uzak-gorsel.ts'
TESTLER = ['tests/seed/x204-uzak-gorsel.test.ts']
MUTANTLAR = [
    ('s01-flaticon-geri', ST, "      description: 'Each APS adds +100% to a strike\\'s combo. The APS ceiling equals item level.',\n      imageUrl: '',\n", "      description: 'Each APS adds +100% to a strike\\'s combo. The APS ceiling equals item level.',\n      imageUrl: 'https://cdn-icons-png.flaticon.com/512/10433/10433055.png',\n"),
    ('s02-placehold-geri-json', 'src/seed/game.seed.json', '"icon": "",\n    "gameCode": "MINERIFT",', '"icon": "https://placehold.co/100x100?text=G",\n    "gameCode": "MINERIFT",'),
    ('s03-betik-placehold', 'src/scripts/grant-test-items.ts', "imageUrl: ''", "imageUrl: 'https://placehold.co/200x200?text=Scroll'"),
    ('s04-desen-placehold-yok', UG, '|placehold\\.co|', '|'),
    ('s05-hep-yanlis', UG, "typeof deger === 'string' && UZAK_GORSEL_DESENI.test(deger)", 'false'),
    ('s06-plan-suzmez', UG, '  return satirlar.filter((s) => uzakGorselMi(s.deger)).map(', '  return satirlar.map('),
    ('s07-gercek-adres-de', UG, "export const uzakGorselMi = (deger: string | null | undefined): boolean => typeof deger === 'string' && UZAK_GORSEL_DESENI.test(deger);", "export const uzakGorselMi = (deger: string | null | undefined): boolean => typeof deger === 'string' && /^https?:\\/\\//.test(deger);"),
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
