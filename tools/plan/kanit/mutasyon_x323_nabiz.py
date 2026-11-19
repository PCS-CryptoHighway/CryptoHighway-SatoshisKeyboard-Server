#!/usr/bin/env python3
"""X323 mutasyon kanıtı — activeMission nabzı GRID taramasından ayrı.

M1: nabız kurulumunu GRID erken dönüşünün ARKASINA taşı → nabız testi kırmızı.
M2: stop() içindeki heartbeat clearInterval'ı sil → İddia 3 kırmızı.
M3: activeMissionGridStream==='off'u üst status'a kat → health.test kırmızı.

Kurallar: her mutant önce `npx tsc --noEmit` ile derlenir (derlenmeyen mutant
geçersiz sayılır); alt süreçler timeout + SIGKILL ile sınırlı; dosya her
durumda geri yazılır. Çıktı: aynı klasöre mutasyon_x323_nabiz.txt.
Koşu: Server kökünden `python3 tools/plan/kanit/mutasyon_x323_nabiz.py`
(.env.test gerekir — test:izole).
"""
import os
import signal
import subprocess
import sys
import time

KOK = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
CIKTI = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'mutasyon_x323_nabiz.txt')
WORKER = 'src/workers/activeMission.worker.ts'
CONTROLLER = 'src/features/health/health.controller.ts'
NABIZ_TEST = 'tests/health/health-activemission-nabiz.test.ts'
HEALTH_TEST = 'tests/health/health.test.ts'

MUTANTLAR = [
    (
        'M1 nabız GRID erken dönüşünün arkasında',
        WORKER,
        """    this.startHeartbeat();

    if (!GRID_STREAM_ENABLED) {
      this.logger.warn('[ActiveMissionWorker] Grid stream disabled (GRID_STREAM_ENABLED=false)');
      return;
    }
""",
        """    if (!GRID_STREAM_ENABLED) {
      this.logger.warn('[ActiveMissionWorker] Grid stream disabled (GRID_STREAM_ENABLED=false)');
      return;
    }
    this.startHeartbeat();
""",
        NABIZ_TEST,
    ),
    (
        'M2 stop() heartbeat clearInterval yok',
        WORKER,
        """    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
""",
        """    if (this.heartbeatTimer) {
      this.heartbeatTimer = null;
    }
""",
        NABIZ_TEST,
    ),
    (
        "M3 gridStream 'off' üst status'u boyar",
        CONTROLLER,
        "? (storefrontViolations > 0 ||",
        "? (activeMissionGridStream === 'off' || storefrontViolations > 0 ||",
        HEALTH_TEST,
    ),
]


def kos(komut, sure):
    p = subprocess.Popen(komut, cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                         start_new_session=True, text=True)
    try:
        out, _ = p.communicate(timeout=sure)
        return p.returncode, out
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        out, _ = p.communicate()
        return 124, out


def main():
    satirlar = [f'# X323 mutasyon — {time.strftime("%Y-%m-%d %H:%M:%S")}']
    basarisiz = 0
    for ad, dosya, eski, yeni, test in MUTANTLAR:
        yol = os.path.join(KOK, dosya)
        asil = open(yol, encoding='utf-8').read()
        if asil.count(eski) != 1:
            satirlar.append(f'{ad}: ÇAPA BULUNAMADI (count={asil.count(eski)}) — GEÇERSİZ')
            basarisiz += 1
            continue
        try:
            open(yol, 'w', encoding='utf-8').write(asil.replace(eski, yeni))
            rc_tsc, out_tsc = kos(['npx', 'tsc', '--noEmit'], 300)
            if rc_tsc != 0:
                satirlar.append(f'{ad}: mutant DERLENMEDİ — GEÇERSİZ\n{out_tsc[-800:]}')
                basarisiz += 1
                continue
            rc, out = kos(['npm', 'run', '-s', 'test:izole', '--', test], 600)
            kirmizi = rc != 0
            satirlar.append(f'{ad}: test={test} rc={rc} → {"KIRMIZI (yakalandı)" if kirmizi else "YEŞİL (KAÇTI)"}')
            if not kirmizi:
                basarisiz += 1
        finally:
            open(yol, 'w', encoding='utf-8').write(asil)

    # Geri alınmış hâl yeşil olmalı.
    rc, out = kos(['npm', 'run', '-s', 'test:izole', '--', NABIZ_TEST, HEALTH_TEST], 600)
    satirlar.append(f'Geri alınmış hâl: rc={rc} → {"YEŞİL" if rc == 0 else "KIRMIZI"}')
    if rc != 0:
        basarisiz += 1
        satirlar.append(out[-1500:])

    metin = '\n'.join(satirlar) + '\n'
    open(CIKTI, 'w', encoding='utf-8').write(metin)
    print(metin)
    sys.exit(1 if basarisiz else 0)


if __name__ == '__main__':
    main()
