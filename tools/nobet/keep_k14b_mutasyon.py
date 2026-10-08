#!/usr/bin/env python3
"""
K14b · Keep sayaç listesi ↔ iOS aynası — iOS kökü mutasyon nöbeti (sk-birlesim-7, 2026-10-08).

Nöbetin kendisi testtedir (`tests/keep/keep-nobeti.test.ts` › `iosKoku` · K14b · K14c);
mutasyonlar o dosyaya uygulanır. Her mutasyon: çapa birebir bir kez → uygula → `tsc`
(tests) → jest → kırmızıysa TUTTU · yeşilse KAÇTI → `git checkout --` ile geri.
Koşucu: MUT_KOSUCU (DB/Redis ortamı; ör. `scripts/test-izole.sh` deseni). iOS kökü ZORUNLU:
CHW_IOS_KOK yoksa çıkış 2 (K14b'nin ayna dalı ölçülmeden karne kanıt olmaz).
"""
import subprocess, os, shlex, sys
W=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if not os.environ.get('CHW_IOS_KOK'):
    print('CHW_IOS_KOK yok — karne kanıt olmaz', file=sys.stderr); sys.exit(2)
KOSUCU=shlex.split(os.environ.get('MUT_KOSUCU','npx dotenv -e .env.test --'))
T='tests/keep/keep-nobeti.test.ts'
M=[
 ('K1 ortam okunmaz', T, '  const verilen = verilenIosKoku(env);\n  if (verilen) {', '  const verilen = undefined as string | undefined;\n  if (verilen) {'),
 ('K2 bozuk kök atlanır', T, "if (!fs.existsSync(path.join(tam, IOS_VM))) throw new Error(`iOS kökü verildi ama ağaç yok: ${tam}`);", 'if (!fs.existsSync(path.join(tam, IOS_VM))) return undefined;'),
 ('K3 zincir sırası ters', T, 'return env.CHW_IOS_KOK || env.CRYPTOHIGHWAY_IOS_KOK || env.CHW_IOS_DIR || undefined;', 'return env.CHW_IOS_DIR || env.CRYPTOHIGHWAY_IOS_KOK || env.CHW_IOS_KOK || undefined;'),
 ('K4 verilen kökte atlama', T, 'const iosVm = kok ? path.join(kok, IOS_VM) : undefined;', "const iosVm = kok ? path.join(kok, IOS_VM + '.yok') : undefined;"),
 ('K5 ayna dalı ölçmez (liste eksik)', T, 'const bizim = KEEP_SAYAC_BAGI.map(s => s.id).sort();', 'const bizim = KEEP_SAYAC_BAGI.map(s => s.id).sort().slice(1);'),
 ('K6 kardeş IOS/ aranmaz', T, "const adaylar = [path.resolve(KOK, '..', 'IOS'), path.resolve(KOK, '..', 'CryptoHighwayIOS')];", "const adaylar = [path.resolve(KOK, '../..', 'CryptoHighwayIOS')];"),
]
sonuc=[]
for ad,f,a,b in M:
    p=os.path.join(W,f); s=open(p).read()
    if s.count(a)!=1: sonuc.append((ad,'ÇAPA YOK')); print(sonuc[-1],flush=True); continue
    open(p,'w').write(s.replace(a,b))
    try:
        tsc=subprocess.run(['npx','tsc','--noEmit','-p','tsconfig.tests.json'],cwd=W,capture_output=True,text=True)
        if tsc.returncode!=0:
            sonuc.append((ad,'DERLENMEDI: '+tsc.stdout[:200].replace('\n',' '))); continue
        env=dict(os.environ)
        j=subprocess.run(['perl','-e','alarm 600; exec @ARGV',*KOSUCU,'node','--max-old-space-size=4096','./node_modules/jest/bin/jest.js',f],cwd=W,capture_output=True,text=True,env=env)
        out=j.stdout+j.stderr
        satir=[l for l in out.splitlines() if l.startswith('Tests:')]
        sonuc.append((ad,('TUTTU ' if j.returncode!=0 else 'KAÇTI ')+(satir[0] if satir else out[-200:])))
    finally:
        subprocess.run(['git','checkout','--',f],cwd=W)
    print(sonuc[-1],flush=True)
print('---'); [print(x) for x in sonuc]
