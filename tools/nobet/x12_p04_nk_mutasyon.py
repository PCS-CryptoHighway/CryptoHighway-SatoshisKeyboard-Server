#!/usr/bin/env python3
"""X12 · P04 ATR penceresi (NK) — elle mutasyon (train_541_mutasyon.py kalıbı; sk-orkestra#340).
Kullanım: python3 tools/nobet/x12_p04_nk_mutasyon.py <Server kökü> [mutant-adı ...]
Hedef: tests/sk/sk-train-kalip-p04.test.ts (DB'siz; jest doğrudan, DATABASE_URL ortamdan).
Öldü = hedef test kırmızı. tsc derleme hatası 'DERLENMEDİ' (öldü sayılmaz → karne kırmızı).
Alt süreçler timeout + süreç grubu SIGKILL. Koşarken ağaç düzenlenmez (betik okuduğu hâli geri yazar).
Karne: tools/nobet/x12-p04-nk-mutasyon-karnesi.txt"""
import os, signal, subprocess, sys, time

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
B = 'src/features/sk-train/kalip/bolge.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
KA = 'src/features/sk-train/kalip.arayuz.ts'
T = ['tests/sk/sk-train-kalip-p04.test.ts']

MUTANTLAR = [
    ('a1-nk-eksi-bir', B, "NK: { deger: 120, kaynakIzi: 'EP02R34Y' }", "NK: { deger: 119, kaynakIzi: 'EP02R34Y' }", T),
    ('a2-nk-arti-bir', B, "NK: { deger: 120, kaynakIzi: 'EP02R34Y' }", "NK: { deger: 121, kaynakIzi: 'EP02R34Y' }", T),
    ('b-pencere-bir-fazla', B, "r.data.baglam.mumlar5m.slice(-s.NK)", "r.data.baglam.mumlar5m.slice(-(s.NK + 1))", T),
    ('c-kayit-istek-bir-fazla', KY, "metin(b.sabitler, 'IV'), s.NK);", "metin(b.sabitler, 'IV'), s.NK + 1);", T),
    ('d-kapanmis-suzgec-gevsek', KA, ".filter((m) => m.closeTime < simdi && (tur.sonIslenenMumMs === null",
     ".filter((m) => m.closeTime <= simdi + 300000 && (tur.sonIslenenMumMs === null", T),
]


def kos(komut, sure):
    p = subprocess.Popen(komut, cwd=KOK, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    try:
        return p.wait(timeout=sure)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        p.wait()
        return 124


satirlar = [f'# X12 P04 NK mutasyon karnesi — {time.strftime("%Y-%m-%d %H:%M:%S")}']
olen = toplam = 0
for ad, dosya, capa, mutant, hedef in MUTANTLAR:
    if SEC and ad not in SEC:
        continue
    toplam += 1
    yol = os.path.join(KOK, dosya)
    asil = open(yol, encoding='utf-8').read()
    if asil.count(capa) != 1:
        satirlar.append(f'{ad}: ÇAPA {asil.count(capa)}')
        continue
    try:
        open(yol, 'w', encoding='utf-8').write(asil.replace(capa, mutant))
        if kos(['node', './node_modules/typescript/bin/tsc', '--noEmit', '-p', '.'], 400) != 0:
            hk = 'DERLENMEDİ'
        else:
            hk = 'ÖLDÜ' if kos(['node', './node_modules/jest/bin/jest.js', '--verbose=false', *hedef], 400) != 0 else 'SAĞ KALDI'
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
    olen += hk == 'ÖLDÜ'
    satirlar.append(f'{ad}: {hk}')
    print(ad, hk, flush=True)

geri = kos(['node', './node_modules/jest/bin/jest.js', '--verbose=false', *T], 400) == 0
satirlar.append(f'karne: {olen}/{toplam} öldü · geri alınmış hâl: {"YEŞİL" if geri else "KIRMIZI"}')
open(os.path.join(KOK, 'tools/nobet/x12-p04-nk-mutasyon-karnesi.txt'), 'w', encoding='utf-8').write('\n'.join(satirlar) + '\n')
print('\n'.join(satirlar))
sys.exit(0 if olen == toplam and geri else 1)
