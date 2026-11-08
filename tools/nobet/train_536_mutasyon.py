#!/usr/bin/env python3
"""Blok 536 · KARAR 140 elle mutasyon: her mutant tek tek uygulanır, hedef test koşar, dosya geri yazılır.
Kullanım: python3 mut536.py <Server-536 kökü> [mutant-adı ...]
Öldü = hedef test kırmızı (tsc derleme hatası ayrıca sayılır: 'DERLENMEDİ', öldü sayılmaz)."""
import re, subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
B = 'src/features/sk-train/kalip/bolge.ts'
TS = 'src/features/sk-train/tur.service.ts'
KA = 'src/features/sk-train/kalip.arayuz.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
SC = 'src/features/sk-train/train.schema.ts'
P04 = ['tests/sk/sk-train-kalip-p04.test.ts']
K = ['tests/sk/sk-train-k.test.ts']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler)
    ('m01-bellek-kanca-yok', KA, 'if (k) {\n      if (k.sonIslenenMumMs !== null) {', 'if (k && k.sonIslenenMumMs === -1) {\n      if (k.sonIslenenMumMs !== null) {', P04),
    ('m02-db-kanca-yok', TS, 'if (k) adimEkle(b, k.adim, k.sonIslenenMumMs ?? undefined);', 'if (k && k.sonIslenenMumMs === -1) adimEkle(b, k.adim, k.sonIslenenMumMs ?? undefined);', K),
    ('m03-sure-sinir-gte', B, 'ilk - z.lockT > s.EXPIRE', 'ilk - z.lockT >= s.EXPIRE', P04),
    ('m04-expired-dali-yok', B, "if (z.st === 'wait' && ilk - z.lockT > s.EXPIRE)", "if (z.st === 'wait' && ilk - z.lockT > s.EXPIRE && z.lockT < 0)", P04),
    ('m05-sonuclanmisa-dokun', B, "    if (!aktifMi(z)) continue\n    const ilk", "    if (!aktifMi(z) && false) continue\n    const ilk", P04),
    ('m06-kilit-siniri-gte', B, '.find((tm) => tm > z.lockT)', '.find((tm) => tm >= z.lockT)', P04),
    ('m07-imlec-ilerlemez', B, "return { adim: { durum: tur.durum, dolumlar: [], durumVerisi: d }, sonIslenenMumMs: g }", "return { adim: { durum: tur.durum, dolumlar: [], durumVerisi: d }, sonIslenenMumMs: g - ms }", P04),
    ('m08-hepsi-void-some', B, "d.bolgeler.every((z) => z.st === 'void')", "d.bolgeler.some((z) => z.st === 'void')", P04),
    ('m09-tur-void-dali-yok', B, "if (d.bolgeler.every((z) => z.st === 'void')) {", "if (d.bolgeler.every((z) => z.st === 'void') && d.bolgeler.length > 3) {", P04),
    ('m10-imlec-uyusmazligi-gecer', B, 'if (g !== tur.sonIslenenMumMs + ms) return null', 'if (g !== tur.sonIslenenMumMs + ms && false) return null', P04),
    ('m11-ilk-mum-siniri-gecer', B, 'if (g > Math.floor(enErken / ms) * ms) return null', 'if (g > Math.floor(enErken / ms) * ms && false) return null', P04),
    ('m12-void-sinandi-sayilir', B, "const sinandiMi = (z: Bolge) => z.st === 'held'", "const sinandiMi = (z: Bolge) => z.st === 'void' || z.st === 'held'", P04),
    ('m13-resT-dakika-basi', B, 'z.resT = g + aralikMs - 1', 'z.resT = g', P04),
    ('m14-void-cumlesi-yanlis', KY, "case 'void': return { anahtar: 'train:p04.olay.void'", "case 'void': return { anahtar: 'train:p04.olay.degdi'", K),
    ('m15-sema-void-yok', SC, "'expired', 'void'] as const;", "'expired'] as const;", K),
    ('m16-db-imlec-ilerlemez', TS, 'if (k) adimEkle(b, k.adim, k.sonIslenenMumMs ?? undefined);', 'if (k) adimEkle(b, k.adim);', K),
    ('m17-bellek-imlec-ilerlemez', KA, '      tur.sonIslenenMumMs = k.sonIslenenMumMs\n', '', P04),
    ('m18-void-ayrinti-dusmez', B, "sonuc: { void: neden, ...ayrinti, ...sonuc } }", "sonuc: { void: neden, ...sonuc } }", P04),
    # X13: fiyatOlayi süre sınırı (m03 yalnız bolgeKismiVoid'in ayrı karşılaştırmasını sınar) ve MINGAP sınırı
    ('m20-fiyat-sure-sinir-gte', B, 'tm - z.lockT > s.EXPIRE', 'tm - z.lockT >= s.EXPIRE', P04),
    ('m21-mingap-sinir-lte', B, 'gap < s.MINGAP * A', 'gap <= s.MINGAP * A', P04),
    ('m19-degdi-cumlesi-null', KY, "    case 'eval': return {\n      anahtar: 'train:p04.olay.degdi',", "    case 'eval' as string: return null; case 'eval': return {\n      anahtar: 'train:p04.olay.degdi',", K),
]


def kos(testler):
    # X13: çıplak `npx jest` test DB kilidinde (DATABASE_URL yok) globalSetup'ta düşer; rc != 0 mutantı
    # sahte ÖLDÜ yapardı. Her koşu izole DB'de; ÖLDÜ yalnız gerçekten kırmızı test sayısıyla.
    r = subprocess.run(['bash', 'scripts/test-izole.sh'] + testler, cwd=KOK, capture_output=True, text=True, env=dict(os.environ))
    cikti = r.stdout + r.stderr
    if r.returncode != 0 and not re.search(r'^Tests:\s+\d+ failed', cikti, re.M):
        return None, cikti[-1500:]
    return r.returncode, cikti[-1500:]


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
            hk = 'KOŞU HATASI' if rc is None else ('ÖLDÜ' if rc != 0 else 'SAĞ KALDI')
            print(ad, hk, flush=True)
            if rc == 0 or rc is None:
                print(cikti, flush=True)
        sonuc.append((ad, hk))
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
