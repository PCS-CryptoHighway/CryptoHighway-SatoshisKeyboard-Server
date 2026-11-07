#!/usr/bin/env python3
"""X56-S elle mutasyon: P01 · P11 tur olay cümlesi (tpSlKapanisCumlesi · kapanisOlayi · gorunurDurum.olay · tek zil · i18n baytı).
Her mutant tek tek uygulanır; .ts mutantında önce tsc, sonra `scripts/test-izole.sh tests/sk/x56-tpsl-olay.test.ts`; dosya geri yazılır.
DB ister (D1/D2) → tam süit kilidi altında koş (~/sk-data/log/server-tam-suit.lock). Kullanım: python3 tools/nobet/x56_mutasyon.py <Server kökü>"""
import subprocess, sys, os, re
KOK = sys.argv[1]
TS = 'src/features/sk-train/kalip/tp-sl-tur.ts'
TV = 'src/features/sk-train/tur.service.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
EN = 'src/content/sk/i18n/en/train.json'
TR = 'src/content/sk/i18n/tr/train.json'
TEST = ['tests/sk/x56-tpsl-olay.test.ts']
MUT = [
 ('m00 taban', TS, "const OLAY_CUMLESI_DERSLERI", "const OLAY_CUMLESI_DERSLERI"),
 ('m01 P11 eksi dalı kalktı', TS, "if (ders === 'P11' && tur.netP1x < 0", "if (false && tur.netP1x < 0"),
 ('m02 eksi eşiği <= 0', TS, "if (ders === 'P11' && tur.netP1x < 0", "if (ders === 'P11' && tur.netP1x <= 0"),
 ('m03 SL tpVurdu anahtarı', TS, "return { anahtar: `${on}.slVurdu`", "return { anahtar: `${on}.tpVurdu`"),
 ('m04 VOID cümlesi null', TS, "if (tur.durum === 'VOID') return { anahtar: `${on}.void`, degerler: { p1 } }", "if (tur.durum === 'VOID') return null"),
 ('m05 P05 de olay dersi', TS, "new Set(['P01', 'P11'])", "new Set(['P01', 'P11', 'P05'])"),
 ('m06 kapanış zili eklenmez', TV, "b.terminal ? [...this.olaylar(t, b), ...this.kapanisOlaylari(tur)] : this.olaylar(t, b)", "this.olaylar(t, b)"),
 ('m07 görünür durum doldurulmaz', TV, "if (g && kalip.kapanisOlayi && 'olay' in g) return", "if (false) return"),
 ('m08 tek zil bayrağı kalktı', KY, "  kapanisOlayi: (_s, tur) => tpSlKapanisCumlesi(tur),\n  olayTurZiliniKarsilar: true,", "  kapanisOlayi: (_s, tur) => tpSlKapanisCumlesi(tur),"),
 ('m09 net sayi türü', TS, "const p2 = { tur: 'para' as const", "const p2 = { tur: 'sayi' as const"),
 ('m10 brüt yerine net', TS, "p3: { tur: 'para', deger: brut, ondalik: 2 }", "p3: { tur: 'para', deger: tur.netP1x, ondalik: 2 }"),
 ('m11 kanca kayıttan kalktı', KY, "  kapanisOlayi: (_s, tur) => tpSlKapanisCumlesi(tur),\n", ""),
 ('m12 EN tpVurdu baytı', EN, '"p01.olay.tpVurdu": "Round {{p1}}: TP hit · net {{p2}}"', '"p01.olay.tpVurdu": "Round {{p1}}: TP reached · net {{p2}}"'),
 ('m13 TR void baytı', TR, '"p11.olay.void": "Tur {{p1}} geçersiz (VOID): kaçan işlemler okunamadı."', '"p11.olay.void": "Tur {{p1}} geçersiz: kaçan işlemler okunamadı."'),
 ('m14 önek büyük harf', TS, "const on = `train:${ders.toLowerCase()}.olay`", "const on = `train:${ders}.olay`"),
 ('m15 olay kimliği sabit', TV, "olay: `kapanis:${tur.durum}`", "olay: `kapanis`"),
]
sonuc = []
for ad, f, capa, mutant in MUT:
    p = os.path.join(KOK, f); asil = open(p, encoding='utf8').read()
    n = asil.count(capa)
    if n != 1: sonuc.append((ad, f'ÇAPA {n}')); continue
    open(p, 'w', encoding='utf8').write(asil.replace(capa, mutant))
    try:
        if f.endswith('.ts'):
            t = subprocess.run(['npx', 'tsc', '--noEmit', '-p', 'tsconfig.json'], cwd=KOK, capture_output=True, text=True)
            if t.returncode: sonuc.append((ad, 'ÖLDÜ (tsc)')); continue
        r = subprocess.run(['bash', 'scripts/test-izole.sh', *TEST], cwd=KOK, capture_output=True, text=True)
        o = r.stdout + r.stderr
        m = re.search(r'^Tests:.*$', o, re.M); k = re.findall(r'✕ ([A-Z]\d)', o)
        sonuc.append((ad, f"{'ÖLDÜ' if r.returncode else 'SAĞ KALDI'} · {m.group(0) if m else '?'} · {','.join(k)}"))
    finally:
        open(p, 'w', encoding='utf8').write(asil)
for a, s in sonuc: print(f'{a}: {s}')
