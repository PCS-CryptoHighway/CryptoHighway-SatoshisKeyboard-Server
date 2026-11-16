"""X297 elle mutasyonlar: her biri likidite.ts'i değiştirir, P07 kalıp testini koşar, dosyayı finally'de geri yazar."""
import os
import signal
import subprocess
import sys

KOK = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DOSYA = os.path.join(KOK, 'src/features/sk-train/kalip/likidite.ts')

PARALEL = "  for (const g of gruplar) secim.push(...(await g))"
MUTASYONLAR = [
    ('sirali (eski yol)', "  const gruplar = s.grup.map((grup) => grupAdaylari(grup, s, dep))\n",
     "  const gruplar: Promise<SecimKaniti[]>[] = []\n  for (const grup of s.grup) gruplar.push(Promise.resolve(await grupAdaylari(grup, s, dep)))\n"),
    ('Promise.all (zamanca ilk hata)', PARALEL, "  secim.push(...(await Promise.all(gruplar)).flat())"),
    ('allSettled (hata hep sonda)', PARALEL,
     "  const t = await Promise.allSettled(gruplar)\n  for (const g of t) { if (g.status === 'rejected') throw g.reason; secim.push(...g.value) }"),
    ('grup ici break yok', "    if (adayDoluMu(k, s.secimMinAlis)) break\n  }\n  return out", "    if (adayDoluMu(k, s.secimMinAlis) && false) break\n  }\n  return out"),
    ('grup ici paralel (spekulatif)', "  for (const sembol of grup) {\n    const r = await dep.derinlik(sembol, s.secimLimit, {})",
     "  const hepsi = grup.map((x) => dep.derinlik(x, s.secimLimit, {}))\n  for (const [i, sembol] of grup.entries()) {\n    const r = await hepsi[i]"),
    ('kanit cevap sirasinda', PARALEL, "  for (const g of [...gruplar].reverse()) secim.unshift(...(await g))"),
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
            p = subprocess.Popen(['bash', 'scripts/test-izole.sh', 'tests/sk/sk-train-kalip-p07.test.ts', '--runInBand'],
                                 cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, start_new_session=True)
            try:
                cikti, _ = p.communicate(timeout=400)
            except subprocess.TimeoutExpired:
                os.killpg(p.pid, signal.SIGKILL)
                cikti, _ = p.communicate()
                satirlar.append(f'{ad}: ZAMAN ASIMI')
                continue
            ozet = [l.strip() for l in cikti.splitlines() if l.strip().startswith('Tests:')]
            kirmizi = [l.strip()[2:90] for l in cikti.splitlines() if l.strip().startswith('● ') and '›' in l]
            hukum = 'OLDU' if p.returncode != 0 and kirmizi else 'SAG'
            satirlar.append(f'{ad}: {hukum} · {ozet[-1] if ozet else "ozet yok"} · {kirmizi[:3]}')
    finally:
        open(DOSYA, 'w', encoding='utf8').write(asil)
    print('\n'.join(satirlar))
    return 0


if __name__ == '__main__':
    sys.exit(main())
