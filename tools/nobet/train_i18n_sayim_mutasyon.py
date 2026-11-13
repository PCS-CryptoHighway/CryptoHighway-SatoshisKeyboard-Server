#!/usr/bin/env python3
"""Train i18n sayım nöbeti (DB'siz, pre-push) mutasyonu — 2026-11-14. Her mutant İÇERİK dosyasında tek çapayı değiştirir
(train.json / manifest), nöbet izole koşar; ÖLDÜ yalnız «Tests: n failed» ile. Dosya her mutanttan sonra geri yazılır.
Hedef: tests/sk/train-i18n-sayim-nobeti.test.ts.
Kullanım: python3 tools/nobet/train_i18n_sayim_mutasyon.py <Server kökü> [ön ek ...]"""
import os, re, subprocess, sys, time

KOK = sys.argv[1]
SEC = sys.argv[2:]
EN = 'src/content/sk/i18n/en/train.json'
TR = 'src/content/sk/i18n/tr/train.json'
MF = 'src/content/sk/index.json'
TESTLER = ['tests/sk/train-i18n-sayim-nobeti.test.ts']
MUTANTLAR = [
    # Onaysız yeni anahtar (manifest güncellenmeden) → küme / sayım / tablo kırmızı
    ('m01-yalniz-TR-anahtar', TR, ' "p18.siradaki": "SIRADAKİ",', ' "p18.siradaki": "SIRADAKİ",\n "p18.mutantYeni": "YENİ",'),
    ('m02-yalniz-EN-anahtar', EN, ' "p18.siradaki": "NEXT",', ' "p18.siradaki": "NEXT",\n "p18.mutantYalniz": "ONLY EN",'),
    ('m03-anahtar-silinir-TR', TR, ' "p18.siradaki": "SIRADAKİ",\n', ''),
    # Manifest: tohum koşulup onaysız deftere düşen anahtar / grup sayımı kayması
    ('m04-onaysiz-defter-dolu', MF, '  "onaysiz": {\n   "tr": []', '  "onaysiz": {\n   "tr": ["train:p18.siradaki"]'),
    ('m05-bekleyen-defter-dolu', MF, '  "bekleyen": {\n   "tr": []', '  "bekleyen": {\n   "tr": ["train:p18.siradaki"]'),
    ('m06-grup-sayimi-kayar', MF, '   "train": 967', '   "train": 968'),
    # Onaylı bayt değişir → mühür kırmızı
    ('m07-onay243-bayti', TR, ' "p18.red.kartAcik": "Bir kart zaten açık.",', ' "p18.red.kartAcik": "Bir kart zaten acik.",'),
    ('m08-onay280-bayti', TR, ' "p18.siradaki": "SIRADAKİ",', ' "p18.siradaki": "SONRAKİ",'),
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
