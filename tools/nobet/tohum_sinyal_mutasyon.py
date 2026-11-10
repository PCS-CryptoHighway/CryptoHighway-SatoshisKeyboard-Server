#!/usr/bin/env python3
"""X111 (2026-11-10) elle mutasyon: tohum doğumlu sinyal (`seed-` önekli `Mission`) hiçbir okumada sinyal sayılmaz.
Her mutant tek tek uygulanır, `tsc` ile derlenir (derlenmeyen ÖLDÜ sayılmaz), hedef test koşar, dosya geri yazılır.
Hedef test DB'li (`tests/mission/tohum-sinyal-yayinlanmaz.test.ts`); tam süit kilidi altında koşulur. Ortam dosyası yerinde okunur.
Kullanım: ENV_DOSYASI=<.env.test yolu> python3 tohum_sinyal_mutasyon.py <Server kökü> [mutant-adı ...]"""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
ENV = os.environ.get('ENV_DOSYASI', '.env.test')
MS = 'src/features/mission/mission.service.ts'
IP = 'src/features/mission/intel-panel.route.ts'
TEST = ['tests/mission/tohum-sinyal-yayinlanmaz.test.ts']

MUTANTLAR = [
    ('t1-oyuncu-suzgecsiz', MS, "      where: GERCEK_SINYAL,\n      orderBy: {\n        createdAt: 'desc',\n      },", "      orderBy: {\n        createdAt: 'desc',\n      },"),
    ('t2-tepki-suzgecsiz', MS, "prisma.mission.findFirst({ where: { AND: [{ id: signalId }, GERCEK_SINYAL] } })", "prisma.mission.findFirst({ where: { id: signalId } })"),
    ('t3-guncelleme-suzgecsiz', MS, "      where: GERCEK_SINYAL,\n      orderBy: { createdAt: 'desc' },\n      include: { assets: true },", "      orderBy: { createdAt: 'desc' },\n      include: { assets: true },"),
    ('t4-panel-suzgecsiz', IP, "      where: GERCEK_SINYAL, // X111: tohum satırı formu doldurmaz\n", ""),
    ('t5-onek-kayik', MS, "export const TOHUM_SINYAL_ONEKI = 'seed-';", "export const TOHUM_SINYAL_ONEKI = 'seeds-';"),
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
