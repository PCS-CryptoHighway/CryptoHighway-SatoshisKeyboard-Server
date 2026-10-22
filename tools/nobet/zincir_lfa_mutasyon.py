import subprocess, sys, os
# KARAR 129 (Blok 423) mutasyon nöbeti — her mutant derlenir, izole DB'de
# `tests/mission/zincir-yalniz-lfa.test.ts` koşar; mutant ÖLMELİ.
# Kullanım: python3 tools/nobet/zincir_lfa_mutasyon.py  (Server kökünden)
W=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..'))
MP='src/features/mission/mission.progress.service.ts'
MUT=[
 ('M1 bayrak yok sayılır', MP, "const zincirSayar = type === 'EXECUTE' && secenek.zincir === true;", "const zincirSayar = type === 'EXECUTE';"),
 ('M2 total EXECUTE ile artar', MP, "...(zincirSayar ? { totalExecutions: { increment: 1 } } : {}),", "...(type === 'EXECUTE' ? { totalExecutions: { increment: 1 } } : {}),"),
 ('M3 günlük EXECUTE ile artar', MP, "zincirSayar ? (ayniGun ? progress.dailyChainCount + 1 : 1)", "type === 'EXECUTE' ? (ayniGun ? progress.dailyChainCount + 1 : 1)"),
 ('M4 paket seriyi geri çağırır', 'src/features/sk-paket/paket.service.ts', "    skCuzdanDurt(uid, 'pack');\n  }", "    await (await import('../mission/mission.progress.service')).recordActivity(uid, 'EXECUTE');\n    skCuzdanDurt(uid, 'pack');\n  }"),
 ('M5 LFA bayrağı düşer', 'src/features/lfa/lfa.socket.ts', "recordActivity(userId, 'EXECUTE', peakApsValue, undefined, { zincir: true })", "recordActivity(userId, 'EXECUTE', peakApsValue)"),
]
out=[]
for i,(ad,f,a,b) in enumerate(MUT):
    p=os.path.join(W,f); s=open(p,encoding='utf8').read()
    assert s.count(a)==1,(ad,s.count(a))
    open(p,'w',encoding='utf8').write(s.replace(a,b))
    try:
        tsc=subprocess.run(['npx','tsc','--noEmit','-p','.'],cwd=W,capture_output=True,text=True)
        if tsc.returncode!=0:
            out.append(f'{ad}: DERLENMEDİ (geçersiz mutant)\n{tsc.stdout[:400]}'); continue
        r=subprocess.run(['bash','scripts/test-izole.sh','tests/mission/zincir-yalniz-lfa.test.ts'],cwd=W,capture_output=True,text=True)
        sat=[l.strip() for l in (r.stdout+r.stderr).splitlines() if '✕' in l or 'Tests:' in l]
        out.append(f"{ad}: {'ÖLDÜ' if r.returncode!=0 else 'YAŞADI'}\n  "+'\n  '.join(sat))
    finally:
        open(p,'w',encoding='utf8').write(s)
open(os.path.join(W,'tools/nobet/zincir-lfa-mutasyon-karnesi.txt'),'w',encoding='utf8').write('\n'.join(out)+'\n')
print('\n'.join(out))
