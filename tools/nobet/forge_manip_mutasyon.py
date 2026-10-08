#!/usr/bin/env python3
"""
Blok 89 · forge malzemesi + açık manip pozisyonu — mutasyon nöbeti (dal sk-forge-manip, 2026-10-08).

Her mutasyon: çapa birebir bir kez bulunur → uygulanır → `tsc --noEmit` (derlenmeyen
mutasyon sayılmaz, DERLENMEDI basılır) → testler koşar → kırmızıysa TUTTU · yeşilse
KAÇTI → `git checkout -- <dosya>` ile geri alınır.
Koşucu: MUT_KOSUCU ortam değişkeni (DB/Redis ortamını kuran sarmalayıcı; ör.
`scripts/test-izole.sh` deseni). Yoksa `npx dotenv -e .env.test --`.
"""
import subprocess, os, shlex
W=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
KOSUCU=shlex.split(os.environ.get('MUT_KOSUCU','npx dotenv -e .env.test --'))
FS='src/features/sk-forge/forge.service.ts'
T=['tests/sk/sk-forge-manip.test.ts','tests/sk/sk-forge-keys.test.ts']
MANIP_OKU="db.skManipPosition.findMany({ where: { userId: uid, status: 'OPEN', keyboardId: { in: ids } }, select: { keyboardId: true } }),"
TERM_OKU="db.activeMission.findMany({ where: { userId: uid, status: 'OPEN', keyboardRef: { in: ids } }, select: { keyboardRef: true } }),"
YENIDEN="  if ((await pozisyonluKlavyeler(tx, uid, [kopyaId])).size > 0) throw engelHatasi({ kod: 'MATERIAL_IN_USE' });\n"
DUS="  const dus = await tx.skKeyboard.updateMany({\n"
M=[
 ('F1 kapı manip pozisyonunu okumaz', FS, MANIP_OKU, "Promise.resolve([] as { keyboardId: string | null }[]),"),
 ('F2 kapı terminal pozisyonunu okumaz', FS, TERM_OKU, "Promise.resolve([] as { keyboardRef: string | null }[]),"),
 ('F3 manip durum filtresi ters', FS, MANIP_OKU, MANIP_OKU.replace("status: 'OPEN'", "status: 'CLOSED'")),
 ('F4 kilit altı yeniden bakış yok', FS, YENIDEN, ''),
 ('F5 yeniden bakış satır kilidinden ÖNCE', FS, DUS, YENIDEN + DUS, YENIDEN),
]
sonuc=[]
for m in M:
    ad,f,a,b=m[:4]; sil=m[4] if len(m)>4 else None
    p=os.path.join(W,f); s=open(p).read()
    if s.count(a)!=1 or (sil and s.count(sil)!=1): sonuc.append((ad,'ÇAPA YOK')); print(sonuc[-1]); continue
    if sil: s=s.replace(sil,'',1)
    open(p,'w').write(s.replace(a,b,1))
    try:
        tsc=subprocess.run(['npx','tsc','--noEmit','-p','.'],cwd=W,capture_output=True,text=True)
        if tsc.returncode!=0:
            sonuc.append((ad,'DERLENMEDI: '+tsc.stdout[:200].replace('\n',' '))); print(sonuc[-1]); continue
        j=subprocess.run(['perl','-e','alarm 600; exec @ARGV',*KOSUCU,'node','--max-old-space-size=4096','./node_modules/jest/bin/jest.js',*T],cwd=W,capture_output=True,text=True)
        out=j.stdout+j.stderr
        dus=sorted({l.strip()[2:].split(' (')[0][:60] for l in out.splitlines() if l.strip().startswith('✕')})
        satir=[l for l in out.splitlines() if l.startswith('Tests:')]
        sonuc.append((ad,('TUTTU ' if j.returncode!=0 else 'KAÇTI ')+(satir[0] if satir else out[-200:]),dus))
    finally:
        subprocess.run(['git','checkout','--',f],cwd=W)
    print(sonuc[-1],flush=True)
print('---'); [print(x) for x in sonuc]
