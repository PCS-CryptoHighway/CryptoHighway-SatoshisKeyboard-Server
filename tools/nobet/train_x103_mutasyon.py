#!/usr/bin/env python3
"""X103 elle mutasyon: fark okuması tiki tutmaz. Kullanım: train_x103_mutasyon.py <Server kökü> [mutant ...]
ÖLDÜ yalnız gerçek kırmızı test sayısıyla; test-izole.sh ile koşar."""
import os, re, subprocess, sys

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
MS = 'src/features/sk-train/mum.service.ts'
KK = 'src/features/sk-train/kalip.kayit.ts'
TS = 'src/features/sk-train/tur.service.ts'
T = ['tests/sk/sk-train-p18-db.test.ts']
MUTANTLAR = [
    ('a01-bekleme-tiki-tutar', MS, 'export const BEKLEYEN_FARK_BEKLEME_MS = 250;', 'export const BEKLEYEN_FARK_BEKLEME_MS = 3_000;'),
    ('a02-suruyor-deneme-yazar', KK, "if (okunan === 'suruyor') return null;", "if (okunan === 'suruyor') olcu = null; else"),
    ('a03-suruyor-null-sayilir', KK, "(e instanceof FarkOkumasiSuruyor ? 'suruyor' : null)", "(e instanceof FarkOkumasiSuruyor && false ? 'suruyor' : null)"),
    ('a04-her-tik-yeni-okuma', MS, '      surenler.set(anahtar, yeni);\n', ''),
    ('a05-teslim-silinmez', MS, "    if (!o.bitti) throw new FarkOkumasiSuruyor();\n    surenler.delete(anahtar);\n", "    if (!o.bitti) throw new FarkOkumasiSuruyor();\n"),
    ('a06-tavan-yok', MS, 'if (!o.bitti && simdiMs - o.t0 > tavanMs) {', 'if (!o.bitti && simdiMs - o.t0 > tavanMs && false) {'),
    ('a07-tavan-erken', MS, 'if (!o.bitti && simdiMs - o.t0 > tavanMs) {', 'if (!o.bitti && simdiMs - o.t0 >= tavanMs) {'),
    ('a08-kardes-tavan-kacar', MS, 'if (simdiMs - v.t0 > 2 * tavanMs) surenler.delete(k);', 'if (simdiMs - v.t0 > tavanMs) surenler.delete(k);'),
    ('a09-sahipsiz-atilmaz', MS, 'if (simdiMs - v.t0 > 2 * tavanMs) surenler.delete(k);', 'if (simdiMs - v.t0 > 2 * tavanMs && false) surenler.delete(k);'),
    ('a10-red-yutulmaz', MS, 'oku(sembol, aralik, basMs, n, simdiMs).catch(() => null).then(', 'oku(sembol, aralik, basMs, n, simdiMs).then('),
    ('a11-eski-zaman-asimi', TS, 'farkMumlari: (s, a, bas, n) => this.tikFarki()(s, a, bas, n, simdi) });', 'farkMumlari: (s, a, bas, n) => zamanAsimli(this.fark().oku(s, a, bas, n, simdi), BEKLEYEN_ZAMAN_ASIMI_MS) });'),
]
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
            print(ad, hk, tsc.stdout[-500:], flush=True)
        else:
            r = subprocess.run(['bash', 'scripts/test-izole.sh'] + T, cwd=KOK, capture_output=True, text=True)
            c = r.stdout + r.stderr
            hk = 'SAĞ KALDI' if r.returncode == 0 else ('ÖLDÜ' if re.search(r'^Tests:\s+\d+ failed', c, re.M) else 'KOŞU HATASI')
            print(ad, hk, flush=True)
            if hk != 'ÖLDÜ':
                print(c[-800:], flush=True)
        sonuc.append((ad, hk))
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
