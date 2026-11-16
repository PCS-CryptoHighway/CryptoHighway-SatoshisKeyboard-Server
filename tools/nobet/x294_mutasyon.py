"""X294 elle mutasyonlar: memoryCore.service.ts'i değiştirir, X294 testini izole koşar, dosyayı finally'de geri yazar."""
import os
import signal
import subprocess
import sys

KOK = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DOSYA = os.path.join(KOK, 'src/features/memoryCore/memoryCore.service.ts')
TEST = 'tests/memoryCore/barbell-kapanis-x294.test.ts'

MUTASYONLAR = [
    ('mod sonuca bakmadan yazilir (eski kusur)', '      if (stillOpen.length > 0) {\n', '      if (stillOpen.length < 0) {\n'),
    ('stillOpen kapatmadan ONCEKI liste', "      const stillOpen = await prisma.activeMission.findMany({\n        where: { userId, status: 'OPEN' },\n        select: { id: true, symbol: true },",
     "      const stillOpen = allOpenPositions.map((p) => ({ id: p.id, symbol: p.symbol }))\n      void prisma.activeMission.findMany({\n        where: { userId, status: 'OPEN' },\n        select: { id: true, symbol: true },"),
    ('stillOpen userId suzgecsiz', "      const stillOpen = await prisma.activeMission.findMany({\n        where: { userId, status: 'OPEN' },",
     "      const stillOpen = await prisma.activeMission.findMany({\n        where: { status: 'OPEN' },"),
    ('sinyal cagrisi sayilmaz', "        closedCount += (await closeAllActiveMissions(userId, undefined, 'MISSION' as any)).length;",
     "        void (await closeAllActiveMissions(userId, undefined, 'MISSION' as any)).length;"),
    ('tam kapanista stillOpen alani yok', '      return { ...updated, closedCount, stillOpen };', '      return { ...updated, closedCount };'),
    ('tutulan cevapta mod istenen gibi', '        return { ...guncel, closedCount, stillOpen };', "        return { ...guncel, strategyMode: mode, closedCount, stillOpen };"),
    ('closedCount hep 0', '      let closedCount = 0;\n      if (allOpenPositions.length > 0) {\n        // Close manual positions (missionLocked: false)\n        closedCount +=',
     '      let closedCount = 0;\n      if (allOpenPositions.length > 0) {\n        // Close manual positions (missionLocked: false)\n        closedCount *='),
]


def main() -> int:
    asil = open(DOSYA, encoding='utf8').read()
    satirlar = []
    try:
        for ad, eski, yeni in MUTASYONLAR:
            if eski not in asil:
                satirlar.append(f'{ad}: CAPA YOK')
                continue
            open(DOSYA, 'w', encoding='utf8').write(asil.replace(eski, yeni, 1))
            p = subprocess.Popen(['bash', 'scripts/test-izole.sh', TEST, '--runInBand'],
                                 cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, start_new_session=True)
            try:
                cikti, _ = p.communicate(timeout=400)
            except subprocess.TimeoutExpired:
                os.killpg(p.pid, signal.SIGKILL)
                cikti, _ = p.communicate()
                satirlar.append(f'{ad}: ZAMAN ASIMI')
                continue
            ozet = [l.strip() for l in cikti.splitlines() if l.strip().startswith('Tests:')]
            kirmizi = [l.strip()[2:60] for l in cikti.splitlines() if l.strip().startswith('● ') and '›' in l]
            hukum = 'OLDU' if p.returncode != 0 and kirmizi else 'SAG'
            satirlar.append(f'{ad}: {hukum} · {ozet[-1] if ozet else "ozet yok"} · {kirmizi[:3]}')
    finally:
        open(DOSYA, 'w', encoding='utf8').write(asil)
    print('\n'.join(satirlar))
    return 0


if __name__ == '__main__':
    sys.exit(main())
