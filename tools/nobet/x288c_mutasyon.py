#!/usr/bin/env python3
"""X288c · Onay 286 Server sözleri — mutasyon (X263 deseni; ÖLDÜ yalnız «Tests: n failed»).
Hedef: i18n-tohum-ayna (A1–A7) + üç yeni anahtarın bayt / sayım nöbeti.
Kullanım: python3 tools/nobet/x288c_mutasyon.py <Server kökü> [ön ek ...]
Alt süreç kendi oturumunda koşar; süre aşılırsa YALNIZ o süreç grubu kapatılır (pkill yok)."""
import os, re, signal, subprocess, sys, time

KOK = sys.argv[1]
SEC = sys.argv[2:]
EN_T = 'src/content/sk/i18n/en/terminal.json'
TR_T = 'src/content/sk/i18n/tr/terminal.json'
TR_R = 'src/content/sk/i18n/tr/rozet.json'
MAN = 'src/content/sk/index.json'
TESTLER = ['tests/sk/i18n-tohum-ayna.test.ts', 'tests/sk/x288c-soz.test.ts', '--runInBand']
SURE_S = 900
MUTANTLAR = [
    ('m01-tr-teminat-sil', TR_T, ' "hata.teminat": "Önce teminat gir",\n', ''),
    ('m02-sayim-terminal-eski', MAN, '   "terminal": 133,\n', '   "terminal": 132,\n'),
    ('m03-yer-tutucu-bicimi', EN_T, 'cost about {{p1}} to open', 'cost about {{cost}} to open'),
    ('m04-rozet-bayt', TR_R, ' "cevrimdisiSayisi": "{{p1}} ÇEVRİMDIŞI",\n', ' "cevrimdisiSayisi": "{{p1}} CEVRIMDISI",\n'),
    ('m05-teminat-nokta', EN_T, ' "hata.teminat": "Enter a margin first",\n', ' "hata.teminat": "Enter a margin first.",\n'),
]


def kos():
    p = subprocess.Popen(['bash', 'scripts/test-izole.sh'] + TESTLER, cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                         text=True, env=dict(os.environ), start_new_session=True)
    try:
        cikti, _ = p.communicate(timeout=SURE_S)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)  # yalnız bu koşunun kendi süreç grubu
        cikti, _ = p.communicate()
        return None, 'SÜRE AŞIMI\n' + (cikti or '')[-1500:]
    if p.returncode != 0 and not re.search(r'^Tests:\s+\d+ failed', cikti, re.M):
        return None, cikti
    return p.returncode, cikti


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
        kirmizi = sorted(set(re.findall(r'^\s+● (.+?) ›', cikti, re.M)))
        print(ad, hk, f'{time.time() - bas:.0f}s', '|', '; '.join(kirmizi)[:300], flush=True)
        if rc is None:
            print(cikti[-1500:], flush=True)
        sonuc.append((ad, hk))
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
