"""KARAR 162 (X315 Server) elle mutasyonlar: her biri bir dosyayı değiştirir, klasik-dolum testini izole koşar, dosyayı finally'de geri yazar."""
import os
import signal
import subprocess
import sys

KOK = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

TS = 'src/features/sk-terminal/terminal.service.ts'
CTRL = 'src/features/leverage/activeMission/activeMission.controller.ts'
SVC = 'src/features/leverage/activeMission/activeMission.service.ts'

MUTASYONLAR = [
    ('bildirim mark (eski)', TS, 'klasikSatirMi(kapanmis) ? (klasikCikisDolumu(kapanmis) ?? price) : price, toplu);', 'price, toplu);'),
    ('dolum yerine mark', TS, '    const dolum = satirdanKapanis(r as unknown as KapanmisSatir).d.exitPrice;', '    const dolum = satirdanKapanis(r as unknown as KapanmisSatir).closeMark;'),
    ('DTO alani yok', CTRL, '  if (dolum !== null) result.exitPrice = String(dolum);', '  if (dolum === undefined) result.exitPrice = String(dolum);'),
    ('DTO exitPrice = closePrice', CTRL, '  if (dolum !== null) result.exitPrice = String(dolum);', '  if (dolum !== null) result.exitPrice = String(result.closePrice);'),
    ('DTO sayi tipinde', CTRL, '  if (dolum !== null) result.exitPrice = String(dolum);', '  if (dolum !== null) result.exitPrice = dolum;'),
    ('eski satirda alan var', CTRL, '  else delete result.exitPrice;', '  else result.exitPrice = String(result.closePrice);'),
    ('WS ham satiri ek alansiz', SVC, '  return dolum === null ? kapanmis : { ...kapanmis, exitPrice: String(dolum) };', '  return dolum === null || true ? kapanmis : { ...kapanmis, exitPrice: String(dolum) };'),
    # X327 (kapanmış satırın likidasyon anı)
    ('X327 kapanis ani yerine now (eski)', SVC, '    return sk1LikidasyonFiyati(p, likidasyonAni(p, now));', '    return sk1LikidasyonFiyati(p, now);'),
    ('X327 acik satir da donar', SVC, "  if (p.status !== ActiveMissionStatus.CLOSED || p.closedAt == null) return now;", "  if (p.status !== ActiveMissionStatus.CLOSED || p.closedAt == null) return 0;"),
    ('X327 kapanis ani yanlis (acilis)', SVC, '  const kapanis = new Date(p.closedAt as Date | string).getTime();', '  const kapanis = new Date((p as unknown as { openedAt: Date }).openedAt).getTime();'),
]
TEST = 'tests/leverage/klasik-dolum-x315.test.ts'


def main() -> int:
    asillar = {d: open(os.path.join(KOK, d), encoding='utf8').read() for d in {m[1] for m in MUTASYONLAR}}
    satirlar = []
    try:
        for ad, dosya, eski, yeni in MUTASYONLAR:
            asil = asillar[dosya]
            if eski not in asil:
                satirlar.append(f'{ad}: CAPA YOK')
                continue
            open(os.path.join(KOK, dosya), 'w', encoding='utf8').write(asil.replace(eski, yeni, 1))
            p = subprocess.Popen(['bash', 'scripts/test-izole.sh', TEST, '--runInBand'],
                                 cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, start_new_session=True)
            try:
                cikti, _ = p.communicate(timeout=400)
            except subprocess.TimeoutExpired:
                os.killpg(p.pid, signal.SIGKILL)
                cikti, _ = p.communicate()
                satirlar.append(f'{ad}: ZAMAN ASIMI')
                open(os.path.join(KOK, dosya), 'w', encoding='utf8').write(asil)
                continue
            ozet = [l.strip() for l in cikti.splitlines() if l.strip().startswith('Tests:')]
            kirmizi = [l.strip()[2:60] for l in cikti.splitlines() if l.strip().startswith('● ') and '›' in l]
            hukum = 'OLDU' if p.returncode != 0 and kirmizi else 'SAG'
            satirlar.append(f'{ad}: {hukum} · {ozet[-1] if ozet else "ozet yok"} · {kirmizi[:3]}')
            open(os.path.join(KOK, dosya), 'w', encoding='utf8').write(asil)
    finally:
        for d, metin in asillar.items():
            open(os.path.join(KOK, d), 'w', encoding='utf8').write(metin)
    print('\n'.join(satirlar))
    return 0


if __name__ == '__main__':
    sys.exit(main())
