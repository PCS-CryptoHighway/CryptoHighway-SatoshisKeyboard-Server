#!/usr/bin/env python3
"""X59 elle mutasyon: P17 karnesinin süre tavanı sebep satırı (`tur.sureSatiri`, P04 · P09 · P10 emsali). Her mutant tek tek
uygulanır, `tsc` ile derlenir (derlenmeyen ÖLDÜ sayılmaz), hedef testler (`-t X59`) koşar, dosya geri yazılır.
Kullanım: python3 x59_sure_mutasyon.py <Server kökü (.env.test olan)> [mutant-adı ...]"""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
KK = 'src/features/sk-train/kalip.kayit.ts'
TEST = ['tests/sk/sk-train-kalip-p17.test.ts', 'tests/sk/sk-train-p17-db.test.ts', '-t', 'X59']

MUTANTLAR = [
    ('s01-sebep-satiri-yok', [(KK, "    const sure = g.durum === 'SURESI_DOLDU' ? kabulRetSureSabitleri(s) : null;", "    const sure = (g.durum as string) === '-' ? kabulRetSureSabitleri(s) : null;")]),
    ('s02-her-seferde-satir', [(KK, "    const sure = g.durum === 'SURESI_DOLDU' ? kabulRetSureSabitleri(s) : null;", "    const sure = g.durum !== 'BITTI' ? kabulRetSureSabitleri(s) : null;")]),
    ('s03-tur-bitmedi-sozu-kalir', [(KK, "cumle: kapandi || sureSatiri ? null : p17TurBitmedi(", "cumle: kapandi ? null : p17TurBitmedi(")]),
    ('s04-bolge-sayisi-yanlis', [(KK, "anahtar: 'train:p17.sure.kapandi', degerler: { p1: sayi(tur.okunan),", "anahtar: 'train:p17.sure.kapandi', degerler: { p1: sayi(tur.okunan + 1),")]),
    ('s05-gun-yanlis', [(KK, "degerler: { p1: sayi(tur.okunan), p2: sayi(GUN_SAY(sure.IDLE_CLOSE_MS)) } } : null;", "degerler: { p1: sayi(tur.okunan), p2: sayi(GUN_SAY(sure.IDLE_BELL_MS)) } } : null;")]),
    ('s06-baska-dersin-anahtari', [(KK, "anahtar: 'train:p17.sure.kapandi', degerler: { p1: sayi(tur.okunan),", "anahtar: 'train:p04.sure.kapandi', degerler: { p1: sayi(tur.okunan),")]),
]


def kos():
    r = subprocess.run(['bash', 'scripts/test-izole.sh'] + TEST, cwd=KOK, capture_output=True, text=True, env=dict(os.environ))
    return r.returncode, (r.stdout + r.stderr)[-1500:]


sonuc = []
for ad, duzenlemeler in MUTANTLAR:
    if SEC and ad not in SEC:
        continue
    asillar = {}
    for dosya, _c, _m in duzenlemeler:
        if dosya not in asillar:
            asillar[dosya] = open(os.path.join(KOK, dosya), encoding='utf-8').read()
    yeni = dict(asillar)
    capa_hata = None
    for dosya, capa, mutant in duzenlemeler:
        if yeni[dosya].count(capa) != 1:
            capa_hata = f'ÇAPA {yeni[dosya].count(capa)}'
            break
        yeni[dosya] = yeni[dosya].replace(capa, mutant)
    if capa_hata:
        sonuc.append((ad, capa_hata))
        print(ad, capa_hata, flush=True)
        continue
    try:
        for dosya, metin in yeni.items():
            open(os.path.join(KOK, dosya), 'w', encoding='utf-8').write(metin)
        tsc = subprocess.run(['npx', 'tsc', '--noEmit', '-p', '.'], cwd=KOK, capture_output=True, text=True)
        if tsc.returncode != 0:
            hk = 'DERLENMEDİ'
            print(ad, hk, tsc.stdout[-600:], flush=True)
        else:
            rc, cikti = kos()
            hk = 'ÖLDÜ' if rc != 0 else 'SAĞ KALDI'
            print(ad, hk, flush=True)
        sonuc.append((ad, hk))
    finally:
        for dosya, metin in asillar.items():
            open(os.path.join(KOK, dosya), 'w', encoding='utf-8').write(metin)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
