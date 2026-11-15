#!/usr/bin/env python3
"""X263 · SK Terminal kapanış ödemesi cent'e aşağı + karne brütü fiyatlardan — mutasyon
(X80 deseni; ÖLDÜ yalnız «Tests: n failed»). Hedef: sk-x263-kapanis-yuvarlama + gözcü + terminal T7.
Kullanım: python3 tools/nobet/x263_mutasyon.py <Server kökü> [ön ek ...]
Alt süreç kendi oturumunda koşar; süre aşılırsa YALNIZ o süreç grubu kapatılır (pkill yok)."""
import os, re, signal, subprocess, sys, time

KOK = sys.argv[1]
SEC = sys.argv[2:]
P1X = 'src/features/sk-terminal/p1x.ts'
KUR = 'src/features/sk-terminal/terminal.rules.ts'
SRV = 'src/features/sk-terminal/terminal.service.ts'
TESTLER = ['tests/sk/sk-x263-kapanis-yuvarlama.test.ts', 'tests/sk/sk-terminal-gozcu.test.ts', 'tests/sk/sk-terminal.test.ts', '--runInBand']
SURE_S = 1500
ASAGI = '  return Math.floor(usd * P1X_PER_DOLAR + ODEME_KAYAN_NOKTA_PAYI_P1X)\n'
MUTANTLAR = [
    ('m01-asagi-yerine-en-yakin', P1X, ASAGI, '  return Math.round(usd * P1X_PER_DOLAR)\n'),
    ('m02-kayan-nokta-payi-yok', P1X, ASAGI, '  return Math.floor(usd * P1X_PER_DOLAR)\n'),
    ('m03-pay-yarim-cent', P1X, 'export const ODEME_KAYAN_NOKTA_PAYI_P1X = 1e-6\n', 'export const ODEME_KAYAN_NOKTA_PAYI_P1X = 0.5\n'),
    ('m04-negatif-korumasi-yok', P1X, '  if (!Number.isFinite(usd) || usd < 0) throw new RangeError(`invalid usd amount: ${usd}`)\n  return Math.floor', '  if (Number.isNaN(usd)) throw new RangeError(`invalid usd amount: ${usd}`)\n  return Math.floor'),
    ('m05-cagri-yeri-eski-fonksiyon', SRV, '    const odemeP1x = kapanisOdemesiAsagiP1x(t.payout);\n', '    const odemeP1x = usdToP1x(t.payout);\n'),
    ('m06-brut-eski-formul', KUR, '    gross: yon * (t.size / t.entryPrice) * (closeMark - markAtOpen),\n', '    gross: yon * 0 + t.pnlNet + t.costs.total,\n'),
    ('m07-brut-isaret-ters', KUR, "  const yon = t.side === 'long' ? 1 : -1\n  return {\n    gross:", "  const yon = t.side === 'long' ? -1 : 1\n  return {\n    gross:"),
    ('m08-brut-dolumdan', KUR, '    gross: yon * (t.size / t.entryPrice) * (closeMark - markAtOpen),\n', '    gross: yon * (t.size / t.entryPrice) * (t.exitPrice - t.entryPrice),\n'),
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
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
