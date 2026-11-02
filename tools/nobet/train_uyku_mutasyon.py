#!/usr/bin/env python3
"""4a S-TRAIN-UYKU · uykudaki tur hatta işlenmez, uyanışta imleç tek adımda atlar — elle mutasyon:
her mutant tek tek uygulanır, hedef test koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/train_uyku_mutasyon.py <Server kökü> [mutant-adı ...]
Öldü = hedef test kırmızı (tsc derleme hatası ayrıca sayılır: 'DERLENMEDİ', öldü sayılmaz)."""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
MS = 'src/features/sk-train/mum.service.ts'
TS = 'src/features/sk-train/tur.service.ts'
RJ = 'src/features/sk-train/kalip/rejim.ts'
BG = 'src/features/sk-train/kalip/bolge.ts'
T = ['tests/sk/sk-train-uyku.test.ts']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler)
    ('h01-hat-atlamaz', MS, "      if (tur.uykuda) continue; // 4a", "      // 4a", T),
    ('h02-bayrak-yok', TS, "          ...(this.uyuyorMu(t, m) ? { uykuda: true as const } : {}),\n", '', T),
    ('h03-imlec-geri-gidebilir', MS, '  return imlec === null ? null : Math.max(imlec, sonHazirMumMs(aralik, simdiMs));', '  return imlec === null ? null : sonHazirMumMs(aralik, simdiMs);', T),
    ('h04-imlecsiz-atlar', MS, '  return imlec === null ? null : Math.max(', '  return imlec === null ? sonHazirMumMs(aralik, simdiMs) : Math.max(', T),
    ('u01-karar-atlamasiz', TS, '      const m = this.uyanik(t, motorOku(t.sonucJson), simdi);\n      const b = birikimBaslat(t, m);', '      const m = motorOku(t.sonucJson);\n      const b = birikimBaslat(t, m);', T),
    ('u02-karar-oncesi-yurur', TS, '    const m = this.uyanik(t0, motorOku(t0.sonucJson), simdi); // 4a', '    const m = motorOku(t0.sonucJson); // 4a', T),
    ('u03-siradaki-bayat', TS, '        const m = this.uyanik(t, motorOku(t.sonucJson), simdi);\n        const siradaki', '        const m = motorOku(t.sonucJson);\n        const siradaki', T),
    ('k01-rejim-acik-okumada-uyur', RJ, '  uykuda: (_s, d) => d.okumalar.length > 0 && !d.okumalar.some(rejimAcikMi),', '  uykuda: (_s, d) => d.okumalar.length > 0,', T),
    ('k02-rejim-bos-tur-uyur', RJ, '  uykuda: (_s, d) => d.okumalar.length > 0 && !d.okumalar.some(rejimAcikMi),', '  uykuda: (_s, d) => !d.okumalar.some(rejimAcikMi),', T),
    ('k03-bolge-degen-uyur', BG, '  uykuda: (_s, d) => d.bolgeler.length > 0 && !d.bolgeler.some(aktifMi),', "  uykuda: (_s, d) => d.bolgeler.length > 0 && !d.bolgeler.some((z) => z.st === 'wait'),", T),
    ('k04-bolge-bos-tur-uyur', BG, '  uykuda: (_s, d) => d.bolgeler.length > 0 && !d.bolgeler.some(aktifMi),', '  uykuda: (_s, d) => !d.bolgeler.some(aktifMi),', T),
    # d1 (DENETIM-INIS-4a): Z1 görünür durum uyanık imleç (savunma; bugünkü iki kalıpta görünür çıktı imleçten bağımsız → eşdeğer beklenir)
    ('z1-gorunur-ham-imlec', TS, '      const m = this.uyanik(t, motorOku(t.sonucJson), this.o.saat()); // 4a d1 Z1', '      const m = motorOku(t.sonucJson); // 4a d1 Z1', T),
]


def kos(testler):
    r = subprocess.run(['bash', 'scripts/test-izole.sh'] + testler, cwd=KOK, capture_output=True, text=True)
    return r.returncode, (r.stdout + r.stderr)[-1500:]


sonuc = []
for ad, dosya, capa, mutant, hedef in MUTANTLAR:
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
            rc, cikti = kos(hedef)
            hk = 'ÖLDÜ' if rc != 0 else 'SAĞ KALDI'
            print(ad, hk, flush=True)
            if rc == 0:
                print(cikti, flush=True)
        sonuc.append((ad, hk))
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
