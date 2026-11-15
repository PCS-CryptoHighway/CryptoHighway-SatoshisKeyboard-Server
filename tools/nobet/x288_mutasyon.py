#!/usr/bin/env python3
"""X288 · KARAR 161 (a) — kotasyonun çıkış kayması tahmini (`exitSlippageUsd`) — mutasyon
(X80 / X263 deseni; ÖLDÜ yalnız «Tests: n failed»). Hedef: sk-x288-cikis-kaymasi + terminal T3.
Kullanım: python3 tools/nobet/x288_mutasyon.py <Server kökü> [ön ek ...]
Alt süreç kendi oturumunda koşar; süre aşılırsa YALNIZ o süreç grubu kapatılır (pkill yok).
m02 EŞDEĞERLİK SONDASI: kotasyon anında (aynı mark) kapanışın çıkış kayması giriş kaymasına
matematikte eşittir (qty × mark × bp, iki yanda); sağ kalması beklenir ve kusur değildir."""
import os, re, signal, subprocess, sys, time

KOK = sys.argv[1]
SEC = sys.argv[2:]
KUR = 'src/features/sk-terminal/terminal.rules.ts'
SRV = 'src/features/sk-terminal/terminal.service.ts'
TESTLER = ['tests/sk/sk-x288-cikis-kaymasi.test.ts', 'tests/sk/sk-terminal.test.ts', '--runInBand']
SURE_S = 1500
DONUS = '  return pos.qty * Math.abs(markPrice - markPosition(pos, markPrice, 0).exitPrice)\n'
CAGRI = '  const exitSlippageUsd = cikisKaymasiTahminiUsd(market, b.side, margin, leverage, f.price);\n'
MUTANTLAR = [
    ('m01-alani-sifirla', KUR, DONUS, '  return 0 * pos.qty * Math.abs(markPrice - markPosition(pos, markPrice, 0).exitPrice)\n'),
    ('m02-giris-kaymasiyla-ayni', SRV, CAGRI, '  const exitSlippageUsd = q.slippageUsd;\n'),
    ('m03-isaret-cevir', KUR, DONUS, '  return pos.qty * (markPrice - markPosition(pos, markPrice, 0).exitPrice)\n'),
    ('m04-bp-degistir', KUR, "  const pos = openPosition({ id: '', market, side,", "  const pos = openPosition({ id: '', market: { ...market, slippageBps: market.closeFeeBps }, side,"),
    ('m05-alani-sil', SRV, CAGRI + '  const battery: Batarya = funBataryasi(leverage);\n  return { ...q, exitSlippageUsd, leverage,', '  const battery: Batarya = funBataryasi(leverage);\n  return { ...q, leverage,'),
    ('m06-cikis-giris-fiyatindan', KUR, DONUS, '  return pos.qty * Math.abs(pos.entryPrice - markPosition(pos, markPrice, 0).exitPrice)\n'),
    ('m07-teminat-cent-oncesi', SRV, CAGRI, '  const exitSlippageUsd = cikisKaymasiTahminiUsd(market, b.side, b.margin, leverage, f.price);\n'),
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
