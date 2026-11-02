#!/usr/bin/env python3
"""S-P08 d2 · ayna nöbetlerinin stringsdict okuması (envanter-haritasi YASA-13 · paralel-kulvar YASA-14) — elle mutasyon:
her mutant tek tek uygulanır, hedef test (DB'siz, kanca ortamıyla, ana iOS kökü) koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/ayna_stringsdict_mutasyon.py <Server kökü> <iOS kökü> [mutant-adı ...]"""
import os, subprocess, sys

KOK, IOS = sys.argv[1], sys.argv[2]
SEC = set(sys.argv[3:])
OK = 'src/test-support/stringsdict.ts'
PK = 'tests/icerik/paralel-kulvar-nobet.test.ts'
EH = 'tests/icerik/envanter-haritasi-nobet.test.ts'
U = 'tests/icerik/stringsdict-okuyucu.test.ts'

MUTANTLAR = [
    ('a01-one-bicimi', OK, "const other = blok ? deger(blok[1]!, 'other') : null;", "const other = blok ? deger(blok[1]!, 'one') : null;", [EH, PK, U]),
    ('a02-paralel-dict-okunmaz', PK, '      const m = new Map(kardesStringsdict(yol));', '      const m = new Map<string, string>();', [PK]),
    ('a03-harita-dict-okunmaz', EH, '  const t = new Map([...kardesStringsdict(path.join(IOS_KOK, goreli))].map(([k, v]) => [k, konumsuz(v)] as [string, string]));', '  const t = new Map<string, string>();', [EH]),
    ('a04-harita-konumlu-kalir', EH, '[k, konumsuz(v)] as [string, string]', '[k, v] as [string, string]', [EH]),
    ('a05-other-yoksa-sessiz', OK, "    if (other === null) throw new Error(`STRINGSDICT_COZULEMEDI: ${anahtar}.${degisken} other biçimi yok`);\n    return other;", "    return other ?? '';", [U]),
    ('a06-anahtar-uydurur', OK, '    tablo.set(e[1]!, acilmis(e[1]!, govde.slice(bas, j - 7)));', "    tablo.set(e[1]!, acilmis(e[1]!, govde.slice(bas, j - 7)));\n    tablo.set('lfa.rank.above.you', 'x');", [U]),
]


def kos(testler):
    env = {k: v for k, v in os.environ.items() if not k.startswith('GIT_')}
    env.update(DATABASE_URL='postgresql://prepush@127.0.0.1:9/chw_prepush_dbsiz_test', REDIS_URL='redis://127.0.0.1:9/0',
               CHW_IOS_KOK=IOS, CRYPTOHIGHWAY_IOS_KOK=IOS, CHW_IOS_DIR=IOS)
    r = subprocess.run(['node', './node_modules/jest/bin/jest.js', '--ci', '--silent', '--runInBand'] + testler,
                       cwd=KOK, env=env, capture_output=True, text=True)
    return r.returncode


sonuc = []
for ad, dosya, capa, mutant, hedef in MUTANTLAR:
    if SEC and ad not in SEC:
        continue
    yol = os.path.join(KOK, dosya)
    asil = open(yol, encoding='utf-8').read()
    if asil.count(capa) != 1:
        sonuc.append((ad, f'ÇAPA {asil.count(capa)}'))
        continue
    try:
        open(yol, 'w', encoding='utf-8').write(asil.replace(capa, mutant))
        hk = 'ÖLDÜ' if kos(hedef) != 0 else 'SAĞ KALDI'
        sonuc.append((ad, hk))
        print(ad, hk, flush=True)
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
