#!/usr/bin/env python3
"""Blok 542-b · P02 sayıları (KARAR 146) elle mutasyon: her mutant tek tek uygulanır, hedef test koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/train_542b_mutasyon.py <Server-542 kökü> [mutant-adı ...]
Öldü = hedef test kırmızı (tsc derleme hatası ayrıca sayılır: 'DERLENMEDİ', öldü sayılmaz)."""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
TP = 'src/features/sk-train/kalip/tp-sl-tur.ts'
CA = 'src/features/sk-train/kalip/cagri.ts'
SS = 'src/features/sk-train/kalip/sinyal-seferi.ts'
SC = 'src/features/sk-train/train.schema.ts'
T = ['tests/sk/sk-train-gorunur-durum-542.test.ts']
TS = 'src/features/sk-train/tur.service.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
KT = ['tests/sk/sk-train-k.test.ts', '-t', 'Blok 542']

SV = 'src/features/sk-train/sinyal.service.ts'
VT = ['tests/sk/sk-train-kalip-p02.test.ts', '-t', '542-b']
KT = ['tests/sk/sk-train-k.test.ts', '-t', 'Blok 542-b']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler)
    # b07 ilk hâli (`T00:00:00.000` yerel + 3 sa) bu Mac'te (+0300) eşdeğerdi → saat diliminden bağımsız 1 sa kayma.
    ('b01-esik-bustsuz', SS, 'iflasEsigiP1x: start * a.bust,', 'iflasEsigiP1x: start,', VT),
    ('b02-esik-cur', SS, 'iflasEsigiP1x: start * a.bust,', 'iflasEsigiP1x: cur * a.bust,', VT),
    ('b03-gun-sonu-dahil', SS, 'k !== null && k >= basMs && k < bitisMs', 'k !== null && k >= basMs && k <= bitisMs', VT),
    ('b04-gun-basi-haric', SS, 'k !== null && k >= basMs && k < bitisMs', 'k !== null && k > basMs && k < bitisMs', VT),
    ('b05-null-sayilir', SS, 'k !== null && k >= basMs && k < bitisMs', '(k ?? basMs) >= basMs && (k ?? basMs) < bitisMs', VT),
    ('b06-gun-48s', SS, 'return { basMs, bitisMs: basMs + 86_400_000 };', 'return { basMs, bitisMs: basMs + 2 * 86_400_000 };', VT),
    ('b07-gun-kaymis', SS, 'const basMs = Date.parse(`${utcGun(simdiMs)}T00:00:00.000Z`);', 'const basMs = Date.parse(`${utcGun(simdiMs)}T00:00:00.000Z`) + 3_600_000;', VT),
    ('b08-sinir-sabit', SS, 'girilen: bugunGirilenSay(g.bugun.kararAnlari, g.bugun.simdiMs), sinir: a.perDay }', 'girilen: bugunGirilenSay(g.bugun.kararAnlari, g.bugun.simdiMs), sinir: a.total }', VT),
    ('b09-biten-seferde-bugun', SS, "bugun: g.durum === 'ACIK' && g.bugun ?", 'bugun: g.bugun ?', VT),
    ('b10-servis-ayri-gun', SV, 'kararAni: { gte: new Date(gun.basMs), lt: new Date(gun.bitisMs) }', 'kararAni: { gte: new Date(gun.basMs), lt: new Date(gun.bitisMs + 1) }', ['tests/sk/sk-train-sinyal-p02.test.ts']),
    ('b15-servis-gun-basi-haric', SV, 'kararAni: { gte: new Date(gun.basMs), lt: new Date(gun.bitisMs) }', 'kararAni: { gt: new Date(gun.basMs), lt: new Date(gun.bitisMs) }', ['tests/sk/sk-train-sinyal-p02.test.ts']),
    ('b11-karar-ani-okunmaz', TS, 'kararAniMs: x.kararAni ? x.kararAni.getTime() : null,', 'kararAniMs: null,', KT),
    ('b12-simdi-gecmez', TS, "'ACIK', s.turlar, this.o.saat());", "'ACIK', s.turlar);", KT),
    ('b13-kayit-bugunsuz', KY, '...(bugun ? { bugun } : {}) });', '});', KT),
    ('b14-kayit-ders-turlari', KY, 'kararAnlari: g.turlar.map((t) => t.kararAniMs ?? null)', 'kararAnlari: g.turlar.filter((t) => t.durum === \'KAPANDI\').map((t) => t.kararAniMs ?? null)', KT),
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
