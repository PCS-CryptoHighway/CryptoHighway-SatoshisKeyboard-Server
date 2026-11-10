#!/usr/bin/env python3
"""X51 N3 · kesin delik önbelleği mutasyonu (X13/X80 koşucusu: izole DB, ÖLDÜ yalnız «Tests: n failed»; kilit mutant başına).
Kullanım: python3 tools/nobet/x51_n3_mutasyon.py <Server kökü>"""
import os, re, subprocess, sys, time

KOK = sys.argv[1]
KILIT = os.path.expanduser('~/sk-data/log/server-tam-suit.lock')
MS = 'src/features/sk-train/mum.service.ts'
HEDEF = ['tests/sk/sk-train-fark-okuyucu.test.ts', 'tests/sk/sk-train-p18-db.test.ts']
MUTANTLAR = [
    ('n01-her-delik-tutulur', 'sirali.length === n || delikKesin(tekil', 'sirali.length === n || true || delikKesin(tekil'),
    ('n02-delik-hic-tutulmaz', 'sirali.length === n || delikKesin(tekil', 'sirali.length === n || false && delikKesin(tekil'),
    ('n03-sinir-kati', 'return t + ms + FARK_DELIK_KESIN_MS <= simdiMs', 'return t + ms + FARK_DELIK_KESIN_MS < simdiMs'),
    ('n04-acik-aralik-tutulur', '  if (son !== basMs + (n - 1) * ms) return false;\n', ''),
    ('n05-en-eski-delik-belirler', 'for (let t = son; t >= basMs; t -= ms) if (!var_.has(t))', 'for (let t = basMs; t <= son; t += ms) if (!var_.has(t))'),
    ('n06-mum-sayisi-n', '        mum += sirali.length;', '        mum += n;'),
    ('n07-sinir-kart-icinde', 'export const FARK_DELIK_KESIN_MS = 30 * 60_000;', 'export const FARK_DELIK_KESIN_MS = 15 * 60_000;'),
]


def kilitli(fn):
    while True:
        try:
            os.mkdir(KILIT)
            break
        except FileExistsError:
            time.sleep(20)
    try:
        with open(KILIT + '/sahip', 'w') as f:
            f.write(f'536 x51 mutasyon {time.strftime("%H:%M")}\n')
        return fn()
    finally:
        try:
            os.remove(KILIT + '/sahip')
        finally:
            os.rmdir(KILIT)


def kos():
    r = subprocess.run(['bash', 'scripts/test-izole.sh'] + HEDEF, cwd=KOK, capture_output=True, text=True, env=dict(os.environ))
    cikti = r.stdout + r.stderr
    if r.returncode != 0 and not re.search(r'^Tests:\s+\d+ failed', cikti, re.M):
        return None, cikti[-1500:]
    return r.returncode, cikti[-1500:]


sonuc = []
yol = os.path.join(KOK, MS)
for ad, capa, mutant in MUTANTLAR:
    asil = open(yol, encoding='utf-8').read()
    if asil.count(capa) != 1:
        sonuc.append((ad, f'ÇAPA {asil.count(capa)}'))
        continue
    try:
        open(yol, 'w', encoding='utf-8').write(asil.replace(capa, mutant))
        rc, cikti = kilitli(kos)
        hk = 'KOŞU HATASI' if rc is None else ('ÖLDÜ' if rc != 0 else 'SAĞ KALDI')
        print(ad, hk, flush=True)
        if rc is None:
            print(cikti, flush=True)
        sonuc.append((ad, hk))
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
