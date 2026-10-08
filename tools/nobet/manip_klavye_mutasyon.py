#!/usr/bin/env python3
"""
KARAR 75 (b) · manip klavye kuralı — mutasyon nöbeti (dal sk-manip-klavye, 2026-10-08).

Her mutasyon: çapa birebir bir kez bulunur → uygulanır → `tsc --noEmit` (derlenmeyen
mutasyon sayılmaz, DERLENMEDI basılır) → `tests/sk/sk-manip-klavye.test.ts` koşar →
kırmızıysa TUTTU · yeşilse KAÇTI → `git checkout -- <dosya>` ile geri alınır.
Koşucu: MUT_KOSUCU ortam değişkeni (DB/Redis ortamını kuran sarmalayıcı; ör.
`scripts/test-izole.sh` deseni). Yoksa `npx dotenv -e .env.test --`.
Taban 2026-10-08: 15/15 TUTTU.
"""
import subprocess, os, shlex
W=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
KOSUCU=shlex.split(os.environ.get('MUT_KOSUCU','npx dotenv -e .env.test --'))
MS='src/features/sk-piyasa/manip.service.ts'
MR='src/features/sk-piyasa/manip-market.rules.ts'
MD='src/features/sk-piyasa/manip.deneme.ts'
DS='src/features/sk-ilerleme/deneme.service.ts'
GZ='src/features/sk-terminal/terminal.gozcu.ts'
T='tests/sk/sk-manip-klavye.test.ts'
M=[
 ('M1 klavye okunmaz', MS, 'const leverage = klavyeKaldiraci(kb);', 'const leverage = klavyeKaldiraci(null);', T),
 ('M2 keyboardId yazılmaz', MS, '        keyboardId,\n', '        keyboardId: kb ? null : keyboardId,\n', T),
 ('M3 ödeme satışın tamamı', MS, 'const payoutP1x = closePayoutP1x(s.quoteP1x, p.marginP1x, p.leverage);', 'const payoutP1x = closePayoutP1x(s.quoteP1x, p.marginP1x, 1);', T),
 ('M4 trialIsle manipi atlar', DS, 'await denemesiBitenManipleriKapat(now, { uid });', 'void denemesiBitenManipleriKapat;', T),
 ('M5 gözcü manipi atlar', GZ, 'return await this.manipDenemeKapat(new Date(now));', 'return await this.manipDenemeKapat(new Date(0));', T),
 ('M6 closeReason yazılmaz', MS, 'closeReason: KAPANIS_SEBEBI[kind] }', "closeReason: kind === 'liquidation' ? KAPANIS_SEBEBI[kind] : null }", T),
 ('M7 eski satır uydurulur', MS, 'if (p.keyboardId == null) return null;', 'if (p.keyboardId == null) return klavyeOzeti(null);', T),
 ('M8 bitiş denetimi yok', MD, 'trialEndsAt: { not: null, lte: now }', 'trialEndsAt: { not: null }', T),
 ('M9 kilit denetimi yok', MS, 'const kilitli = kb ? await kusanilmisKilitli(tx, uid, now) : null;', 'const kilitli = kb;', T),
 ('M10 gold sabit 1', MS, 'const gold = positionGold(leverage);', 'const gold = positionGold(1);', T),
 ('M11 büyüklük kaldıraçsız', MS, 'const sizeP1x = positionSizeP1x(marginP1x, leverage);', 'const sizeP1x = positionSizeP1x(marginP1x, 1);', T),
 ('M12 ödeme tabanı yok', MR, 'return Math.max(0, saleP1x - borrowed)', 'return saleP1x - borrowed', T),
 ('M13 ödünç = büyüklük', MR, 'positionSizeP1x(marginP1x, leverage) - marginP1x)', 'positionSizeP1x(marginP1x, leverage))', T),
 ('M14 varsayılan yuva özeti null', MS, 'if (p.keyboardId === VARSAYILAN_KLAVYE) return klavyeOzeti(null);', 'if (p.keyboardId === VARSAYILAN_KLAVYE) return null;', T),
 ('M15 deneme kapanışı manual', MS, "return pozisyonuSistemKapat(id, now, 'trial-ended');", "return pozisyonuSistemKapat(id, now, 'legend-lost');", T),  # sk-manip-efsane: kapanış tek yola (pozisyonuSistemKapat) taşındı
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
