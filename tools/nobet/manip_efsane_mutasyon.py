#!/usr/bin/env python3
"""
KARAR 75 (b) · manip taht kaybı (`legend-lost`) — mutasyon nöbeti (dal sk-manip-efsane, 2026-10-08).

Her mutasyon: çapa birebir bir kez bulunur → uygulanır → `tsc --noEmit` (derlenmeyen
mutasyon sayılmaz, DERLENMEDI basılır) → `tests/sk/sk-manip-efsane.test.ts` koşar →
kırmızıysa TUTTU · yeşilse KAÇTI → `git checkout -- <dosya>` ile geri alınır.
Koşucu: MUT_KOSUCU ortam değişkeni (DB/Redis ortamını kuran sarmalayıcı; ör.
`scripts/test-izole.sh` deseni). Yoksa `npx dotenv -e .env.test --`.
Taban 2026-10-08: bkz. DURUM (sk-manip-efsane). Sebep listesinden `legend-lost` düşürmek
mutasyon sayılmaz: `KAPANIS_SEBEBI` Record tipi derlemeyi kırar (tsc nöbeti tutar).
"""
import subprocess, os, shlex
W=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
KOSUCU=shlex.split(os.environ.get('MUT_KOSUCU','npx dotenv -e .env.test --'))
MS='src/features/sk-piyasa/manip.service.ts'
MR='src/features/sk-piyasa/manip-market.rules.ts'
MD='src/features/sk-piyasa/manip.deneme.ts'
ES='src/features/sk-efsane/efsane.service.ts'
GZ='src/features/sk-terminal/terminal.gozcu.ts'
T='tests/sk/sk-manip-efsane.test.ts'
M=[
 ('E1 devir manipi kapatmaz', ES, 'await efsaneKaybindaManipleriKapat(now, { uid: kaybeden });', 'void efsaneKaybindaManipleriKapat;', T),
 ('E2 gözcü taht kaybını atlar', GZ, '(await efsaneKaybindaManipleriKapat(now))', "(await efsaneKaybindaManipleriKapat(now, { uid: '-' }))", T),
 ('E3 efsane filtresi yok', MD, "legend: true, status: 'EMBER' }", "status: 'EMBER' }", T),
 ('E4 kayıp filtresi yok', MD, "legend: true, status: 'EMBER' }", 'legend: true }', T),
 ('E5 sebep trial-ended', MS, "return pozisyonuSistemKapat(id, now, 'legend-lost');", "return pozisyonuSistemKapat(id, now, 'trial-ended');", T),
 ('E6 sebep yazılmaz', MS, "'legend-lost': 'legend-lost' }", "'legend-lost': 'manual' }", T),
 ('E7 kapanış saati devir anı değil', ES, 'await efsaneKaybindaManipleriKapat(now, { uid: kaybeden });', 'await efsaneKaybindaManipleriKapat(new Date(), { uid: kaybeden });', T),
 ('E8 ödeme kaldıraçsız (legend yolu)', MS, 'const payoutP1x = closePayoutP1x(s.quoteP1x, p.marginP1x, p.leverage);', "const payoutP1x = closePayoutP1x(s.quoteP1x, p.marginP1x, kind === 'legend-lost' ? 1 : p.leverage);", T),
]
sonuc=[]
for ad,f,a,b,t in M:
    p=os.path.join(W,f); s=open(p).read()
    if s.count(a)!=1: sonuc.append((ad,'ÇAPA YOK')); continue
    open(p,'w').write(s.replace(a,b))
    try:
        tsc=subprocess.run(['npx','tsc','--noEmit','-p','.'],cwd=W,capture_output=True,text=True)
        if tsc.returncode!=0:
            sonuc.append((ad,'DERLENMEDI: '+tsc.stdout[:200].replace('\n',' '))); continue
        j=subprocess.run(['perl','-e','alarm 600; exec @ARGV',*KOSUCU,'node','--max-old-space-size=4096','./node_modules/jest/bin/jest.js',t],cwd=W,capture_output=True,text=True)
        out=j.stdout+j.stderr
        satir=[l for l in out.splitlines() if l.startswith('Tests:')]
        sonuc.append((ad,('TUTTU ' if j.returncode!=0 else 'KAÇTI ')+(satir[0] if satir else out[-200:])))
    finally:
        subprocess.run(['git','checkout','--',f],cwd=W)
    print(sonuc[-1],flush=True)
print('---'); [print(x) for x in sonuc]
