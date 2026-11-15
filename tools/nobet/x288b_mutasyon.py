#!/usr/bin/env python3
"""X288b · X268 — mark mumu önbelleği en çok 30 sn — mutasyon (X263 deseni; ÖLDÜ yalnız «Tests: n failed»).
Hedef: tests/market/mark-klines + tests/market/klines.
Kullanım: python3 tools/nobet/x288b_mutasyon.py <Server kökü> [ön ek ...]
Alt süreç kendi oturumunda koşar; süre aşılırsa YALNIZ o süreç grubu kapatılır (pkill yok)."""
import os, re, signal, subprocess, sys, time

KOK = sys.argv[1]
SEC = sys.argv[2:]
MARK = 'src/features/market/mark-klines.service.ts'
SPOT = 'src/features/market/klines.service.ts'
TESTLER = ['tests/market/mark-klines.test.ts', 'tests/market/klines.test.ts', '--runInBand']
SURE_S = 900
YAZIM = 'Math.min(klinesTtlSaniye(q.interval), MARK_KLINES_TTL_TAVANI_SN)'
MUTANTLAR = [
    ('m01-sabit-1800', MARK, 'export const MARK_KLINES_TTL_TAVANI_SN = 30;\n', 'export const MARK_KLINES_TTL_TAVANI_SN = 1800;\n'),
    ('m02-min-yerine-max', MARK, YAZIM, 'Math.max(klinesTtlSaniye(q.interval), MARK_KLINES_TTL_TAVANI_SN)'),
    ('m03-tavan-spot-kurala-da', SPOT, '  Math.max(1, Math.floor(KLINE_ARALIK_MS[interval] / 2 / 1000));\n', '  Math.min(30, Math.max(1, Math.floor(KLINE_ARALIK_MS[interval] / 2 / 1000)));\n'),
    ('m04-tavan-yok', MARK, YAZIM, 'klinesTtlSaniye(q.interval)'),
    ('m05-sabit-60', MARK, 'export const MARK_KLINES_TTL_TAVANI_SN = 30;\n', 'export const MARK_KLINES_TTL_TAVANI_SN = 60;\n'),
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
