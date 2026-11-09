#!/usr/bin/env python3
"""Y1-a (Y1-AKIS-ISCISI-NOTU-2026-11-10 §6) elle mutasyon: P18 nöbetinin oluşan dakika noktası.
Her mutant tek tek uygulanır, `tsc` ile derlenir (derlenmeyen ÖLDÜ sayılmaz), hedef test koşar, dosya geri yazılır.
Hedef test DB'siz (`sk-train-p18-olusan`); ortam dosyası çalışma klasörüne kopyalanmaz, yerinde okunur (ENV_DOSYASI).
Kullanım: ENV_DOSYASI=<.env.test yolu> python3 train_p18_olusan_mutasyon.py <Server kökü> [mutant-adı ...]"""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
ENV = os.environ.get('ENV_DOSYASI', '.env.test')
MS = 'src/features/sk-train/mum.service.ts'
OK = 'src/features/sk-train/p18.okuma.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
TEST = ['tests/sk/sk-train-p18-olusan.test.ts']

MUTANTLAR = [
    # o1: kart ölçüsü oluşan mumu okur (oluşan ölçüye karışır) → O3
    ('o1-kart-olusani-okur', KY, "p = akisKartOlcusu(c, b.farkMumlari, k)",
     "p = (o.olusan ? o.olusan(k.sym, '1m', b.simdiMs) : Promise.resolve(null)).then(() => akisKartOlcusu(c, b.farkMumlari, k))"),
    # o2: önbellek dilimi zamansız (bayat kısmi değer) → O1
    ('o2-onbellek-zamansiz', MS, "const dilim = `${acilis}|${Math.floor(simdiMs / omurMs)}`;", "const dilim = `${acilis}`;"),
    # o3: delikte eksik toplamla nokta → O2
    ('o3-delikte-nokta', OK, "    const m = bul.get(t)\n    if (!m) return null\n", "    const m = bul.get(t)\n    if (!m) continue\n"),
    # o4: bütçe kapısı atlanır → O5
    ('o4-kapi-yok', MS, "export function olusanKaynagi(butce: MumButcesi | null = spotMumButcesi(P18_SPOT_TAVANI, 'p18-olusan')): FarkKaynagi {",
     "export function olusanKaynagi(butce: MumButcesi | null = null): FarkKaynagi {"),
    # o5: pencere başında sıfırlama yok (önceki pencereden toplar) → O2
    ('o5-pencere-sifirlanmaz', OK, "  const W = olusan.acilisMs - (olusan.acilisMs % c.winMs)\n", "  const W = olusan.acilisMs - (olusan.acilisMs % c.winMs) - c.winMs\n"),
    # o6: borsanın başka açılışlı satırı oluşan sayılır → O1
    ('o6-acilis-sinanmaz', MS, ".then((g) => g?.find((m) => m.acilisMs === acilis) ?? null)", ".then((g) => g?.[0] ?? null)"),
    # o7: nöbet her sembole ilk sembolün oluşanını okur → O4
    ('o7-sembol-kayik', KY, "o.olusan ? o.olusan(sym, '1m', b.simdiMs)", "o.olusan ? o.olusan(c.semboller[0]!, '1m', b.simdiMs)"),
]


def kos():
    r = subprocess.run(['npx', 'dotenv', '-e', ENV, '--', 'node', './node_modules/jest/bin/jest.js', '--runInBand'] + TEST,
                       cwd=KOK, capture_output=True, text=True, env=dict(os.environ))
    return r.returncode, (r.stdout + r.stderr)[-1500:]


sonuc = []
for ad, dosya, capa, mutant in MUTANTLAR:
    if SEC and ad not in SEC:
        continue
    yol = os.path.join(KOK, dosya)
    asil = open(yol, encoding='utf-8').read()
    if asil.count(capa) != 1:
        sonuc.append((ad, f'ÇAPA {asil.count(capa)}'))
        print(ad, 'ÇAPA', asil.count(capa), flush=True)
        continue
    try:
        open(yol, 'w', encoding='utf-8').write(asil.replace(capa, mutant))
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
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
