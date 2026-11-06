# S-P18-M fark okuyucu mutasyonu (P18-PLAN kabul S-P18-M). Kullanim: Server kokunden python3 tools/nobet/train_p18_m_mutasyon.py
# Her mutant tek capa; dosya okundugu hali ile geri yazilir (calisirken kaynaga dokunma).
import subprocess, sys
M='src/features/sk-train/mum.service.ts'; T='src/features/sk-train/tur.service.ts'
mutantlar=[
 ('M1 alan 10', M, 'kapanisMs, , , takerAlis]', 'kapanisMs, , , , takerAlis]'),
 ('M2 ondalik gevsek', M, 'ONDALIK_DIZGI.test(v)', 'v.length >= 0'),
 ('M3 kapanis denetimi yok', M, ' || kapanisMs !== acilisMs + iv(aralik) - 1', ''),
 ('M4 sonHazir suzgeci yok', M, 'Math.min(basMs + (n - 1) * ms, sonHazirMumMs(aralik, simdiMs))', 'basMs + (n - 1) * ms'),
 ('M5 gecikme payi yok', M, 'Math.min(basMs + (n - 1) * ms, sonHazirMumMs(aralik, simdiMs))', 'Math.min(basMs + (n - 1) * ms, sonHazirMumMs(aralik, simdiMs + MUM_GECIKME_MS))'),
 ('M6 eksik tutulur', M, 'if (sirali.length === n && n <= tavan', 'if (n <= tavan'),
 ('M7 isabet yok', M, 'if (v) return kopya(v.mumlar);', ''),
 ('M8 isabet kopyasiz', M, 'if (v) return kopya(v.mumlar);', 'if (v) return v.mumlar;'),
 ('M10 suren paylasilmaz', M, 'let p = suren.get(istek);', 'let p: Promise<FarkMumu[] | null> | undefined = undefined;'),
 ('M11 hiza suzgeci yok', M, '(m.acilisMs - basMs) % ms === 0 && ', ''),
 ('M12 omur sinir', M, 't0 - v.t > omurMs', 't0 - v.t >= omurMs'),
 ('M13 tahliye yok', M, 'if (mum <= tavan) break;', 'if (mum <= tavan || true) break;'),
 ('M19 bos erken donmez', M, 'if (son < basMs) return [];', ''),
 ('M20 aralik disi', M, 'm.acilisMs <= son &&', 'm.acilisMs <= son + ms &&'),
 ('M14 istemci saati', T, 'this.fark().oku(sembol, aralik, basMs, n, simdi)', 'this.fark().oku(sembol, aralik, basMs, n, simdi + 1)'),
 ('M15 tik zaman asimi yok', T, 'zamanAsimli(this.fark().oku(s, a, bas, n, simdi), BEKLEYEN_ZAMAN_ASIMI_MS)', 'this.fark().oku(s, a, bas, n, simdi)'),
 ('M16 bekleyen saati', T, 'this.fark().oku(s, a, bas, n, simdi)', 'this.fark().oku(s, a, bas, n, simdi - 1)'),
 ('M17 varsayilan tek degil', T, '(this.farkVarsayilani ??= farkOkuyucu())', 'farkOkuyucu()'),
 ('M21 uretim okuyucusu yok', T, '    farkMumlari: farkOkuyucu(),\n', ''),
]
sonuc=[]
for ad,f,a,b in mutantlar:
    s=open(f).read()
    if s.count(a)!=1: sonuc.append((ad,'CAPA YOK %d'%s.count(a))); continue
    open(f,'w').write(s.replace(a,b))
    try:
        r=subprocess.run(['bash','scripts/test-izole.sh','tests/sk/sk-train-fark-okuyucu.test.ts'],capture_output=True,text=True)
        out=r.stdout+r.stderr
        derleme='error TS' in out
        sonuc.append((ad,'OLDU' if r.returncode!=0 and not derleme else ('DERLENMEDI' if derleme else 'YASADI')))
    finally:
        open(f,'w').write(s)
    print(sonuc[-1],flush=True)
print(sonuc)
