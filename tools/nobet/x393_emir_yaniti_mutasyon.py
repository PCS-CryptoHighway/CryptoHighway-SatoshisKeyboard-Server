#!/usr/bin/env python3
"""X393 — bekleyen emir yanıtı istemci alanlarını taşır — mutasyon (X288b deseni; ÖLDÜ yalnız «Tests: n failed»).
Hedef: tests/leverage/x393-emir-yaniti + tests/leverage/klasik-sk1-acilis (K10 anahtar kümesi).
Kullanım: python3 tools/nobet/x393_emir_yaniti_mutasyon.py <Server kökü> [--derle] [ön ek ...]
  --derle: her mutantı uygular, yalnız `tsc --noEmit` koşar (çapa derleniyor mu), test koşmaz.
Alt süreç kendi oturumunda koşar; süre aşılırsa YALNIZ o süreç grubu kapatılır (pkill yok)."""
import os, re, signal, subprocess, sys, time

KOK = sys.argv[1]
DERLE = '--derle' in sys.argv[2:]
SEC = [x for x in sys.argv[2:] if x != '--derle']
YARDIMCI = 'src/features/leverage/wire-money.ts'
EMIR = 'src/features/leverage/deployment/deployment.controller.ts'
POZ = 'src/features/leverage/activeMission/activeMission.controller.ts'
SERVIS = 'src/features/leverage/deployment/deployment.service.ts'
TESTLER = ['tests/leverage/x393-emir-yaniti.test.ts', 'tests/leverage/klasik-sk1-acilis.test.ts', '--runInBand']
SURE_S = 900
CAGRI = "  if ('baseEnergy' in result) withClientMoneyFields(result);\n"
MUTANTLAR = [
    ('m01-teminat-buyukluktan', YARDIMCI, "  result.marginUsd = String(result.baseEnergy ?? '0');\n",
     "  result.marginUsd = String(result.energyP1x ?? '0');\n"),
    ('m02-buyukluk-teminattan', YARDIMCI, "String(result.energyP1x ?? result.baseEnergy ?? '0')", "String(result.baseEnergy ?? '0')"),
    ('m03-kaldirac-yok', YARDIMCI, '  result.leverage = result.powerMultiplier;\n', ''),
    ('m04-price-yine-silinir', EMIR, "  'filledPrice',\n  // `price`", "  'filledPrice',\n  'price',\n  // `price`"),
    ('m05-emirde-esleme-yok', EMIR, CAGRI, "  if ('baseEnergy' in result) void withClientMoneyFields;\n"),
    ('m06-iptal-yanitina-uydurma-sifir', EMIR, CAGRI, '  withClientMoneyFields(result);\n'),
    ('m07-cancelledAt-hep-null', EMIR, 'result.cancelledAt = result.canceledAt ?? null;', 'result.cancelledAt = null;'),
    ('m08-liste-sahip-filtresi-yok', SERVIS, '      ...baseWhere,\n      userId,\n    };\n    const take', '      ...baseWhere,\n    };\n    void userId;\n    const take'),
    ('m09-pozisyonda-esleme-yok', POZ, '  withClientMoneyFields(result);\n  result.pnlUsd', '  void withClientMoneyFields;\n  result.pnlUsd'),
]


def kos():
    p = subprocess.Popen(['bash', 'scripts/test-izole.sh'] + TESTLER, cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                         text=True, env=dict(os.environ), start_new_session=True)
    try:
        cikti, _ = p.communicate(timeout=SURE_S)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)  # yalnız bu koşunun kendi süreç grubu
        cikti, _ = p.communicate()
        return None, 'SÜRE AŞIMI\n' + (cikti or '')[-1500:]
    if p.returncode != 0 and not re.search(r'^Tests:\s+\d+ failed', cikti, re.M):
        return None, cikti
    return p.returncode, cikti


def derle():
    p = subprocess.run(['node', 'node_modules/typescript/bin/tsc', '--noEmit', '-p', '.'], cwd=KOK, capture_output=True,
                       text=True, timeout=600)
    return p.returncode, (p.stdout + p.stderr)[-800:]


sonuc = []
for ad, dosya, capa, mutant in MUTANTLAR:
    if SEC and not any(ad.startswith(x) for x in SEC):
        continue
    yol = os.path.join(KOK, dosya)
    asil = open(yol, encoding='utf-8').read()
    if asil.count(capa) != 1:
        sonuc.append((ad, f'ÇAPA {asil.count(capa)}'))
        print(ad, 'ÇAPA', asil.count(capa), flush=True)
        continue
    bas = time.time()
    try:
        open(yol, 'w', encoding='utf-8').write(asil.replace(capa, mutant))
        if DERLE:
            rc, cikti = derle()
            hk = 'DERLENDİ' if rc == 0 else 'DERLENMEDİ'
            print(ad, hk, f'{time.time() - bas:.0f}s', '' if rc == 0 else cikti, flush=True)
            sonuc.append((ad, hk))
            continue
        rc, cikti = kos()
        hk = 'KOŞU HATASI' if rc is None else ('ÖLDÜ' if rc != 0 else 'SAĞ KALDI')
        kirmizi = sorted(set(re.findall(r'^\s+● (.+?) ›', cikti, re.M)))
        print(ad, hk, f'{time.time() - bas:.0f}s', '|', '; '.join(kirmizi)[:300], flush=True)
        if rc is None:
            print(cikti[-1500:], flush=True)
        sonuc.append((ad, hk))
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}: {hk}')
if not DERLE:
    olen = sum(1 for _, hk in sonuc if hk == 'ÖLDÜ')
    print(f'ÖLDÜ {olen}/{len(sonuc)}')
