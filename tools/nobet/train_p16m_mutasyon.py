#!/usr/bin/env python3
"""S-P16-M (P16-PLAN kabul S-P16-M) elle mutasyon: kart `itki` kancası, push türü, sunucu işi sayacı.
Her mutant tek tek uygulanır, `tsc` ile derlenir (derlenmeyen ÖLDÜ sayılmaz), hedef testler koşar, dosya geri yazılır.
Kullanım: python3 train_p16m_mutasyon.py <Server kökü (.env.test olan)> [mutant-adı ...]"""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
KL = 'src/features/sk-train/kalip/sikisma.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
OK = 'src/features/sk-train/p15.okuma.ts'
SI = 'src/features/sk-train/sunucu.isleri.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
TS = 'src/features/sk-train/tur.service.ts'
IL = 'src/features/sk-train/ilerleme.service.ts'
SI = 'src/features/sk-train/sunucu.isleri.ts'
TEST = ['tests/sk/sk-train-kalip-p16.test.ts', 'tests/sk/sk-train-p16-db.test.ts', 'tests/sk/sk-train-k.test.ts', 'tests/sk/sk-train-etiket.test.ts', 'tests/sk/sk-train-tur.test.ts', 'tests/sk/sk-train-ilerleme.test.ts']

MUTANTLAR = [
    ('m01-kanca-atar', KY, "  } catch {\n    return null;\n  }\n}\n\n/**\n * P11-PLAN", "  } catch (e) {\n    throw e;\n  }\n}\n\n/**\n * P11-PLAN"),
    ('m02-sayi-denetimi-yok', KY, "if (!Number.isInteger(t.sayi) || t.sayi < 1 || !Number.isInteger(t.sembol)", "if ((!Number.isInteger(t.sayi) && t.sayi < 0) || !Number.isInteger(t.sembol)"),
    ('m03-aralik-denetimi-yok', KY, " || aralikMs(t.aralik) === null) return null;", " || t.aralik.length < 0) return null;"),
    ('m04-kart-itki-kancasiz', TS, "    const itki = kartItkisi(o.kalip, ders.sabitler);", "    const itki = kartItkisi(undefined, ders.sabitler);"),  # S-P16-2: itkiEki kartItki verir
    ('m05-push-baslik-p03', SI, "? { en: trainEn['push.baslik.p16'], tr: trainTr['push.baslik.p16'] }", "? { en: 'Train · range break', tr: 'Train · kırılım' }"),
    ('m06-push-saniye-yok', SI, "  const saat = bitis.toISOString().slice(11, tur === 'isaret' ? 16 : 19);", "  const saat = bitis.toISOString().slice(11, tur === 'cagri' ? 19 : 16);"),
    ('m07-p16-sayaci-yok', SI, "const sonuc: SunucuIsiSonucu = { p02: 0, p05: 0, p03: 0, p15: 0, p15Akis: 0, p16: 0 };", "const sonuc = { p02: 0, p05: 0, p03: 0, p15: 0, p15Akis: 0 } as SunucuIsiSonucu;"),
]


def kos():
    r = subprocess.run(['bash', 'scripts/test-izole.sh'] + TEST, cwd=KOK, capture_output=True, text=True, env=dict(os.environ))
    return r.returncode, (r.stdout + r.stderr)[-1500:]


sonuc = []
for ad, dosya, capa, mutant in MUTANTLAR:
    if SEC and ad not in SEC:
        continue
    yol = os.path.join(KOK, dosya)
    asil = open(yol, encoding='utf-8').read()
    if asil.count(capa) != 1:
        sonuc.append((ad, f'ÇAPA {asil.count(capa)}'))
        print(ad, 'ÇAPA', asil.count(capa), flush=True)
        continue
    try:
        open(yol, 'w', encoding='utf-8').write(asil.replace(capa, mutant))
        tsc = subprocess.run(['npx', 'tsc', '--noEmit', '-p', '.'], cwd=KOK, capture_output=True, text=True)
        if tsc.returncode != 0:
            hk = 'DERLENMEDİ'
            print(ad, hk, tsc.stdout[-600:], flush=True)
        else:
            rc, cikti = kos()
            hk = 'ÖLDÜ' if rc != 0 else 'SAĞ KALDI'
            print(ad, hk, flush=True)
        sonuc.append((ad, hk))
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
