#!/usr/bin/env python3
"""X57 elle mutasyon (DENETIM-INIS-SP17-2 N3): P04 eşzamanlı iki çizim — anlık imzası kilit altında (`tur.service.ts`
`anlikKapisi` · `turAc` yeniden deneme · `ANLIK_DENEME` tavanı), P04 imzası (`kalip.kayit.ts`) ve kalıbın savunması
(`kalip/bolge.ts` `AnlikDegistiHatasi`). Her mutant tek tek uygulanır, `tsc` ile derlenir (derlenmeyen ÖLDÜ sayılmaz),
hedef testler (`-t X57`) koşar, dosya geri yazılır.
Kullanım: python3 x57_anlik_mutasyon.py <Server kökü (.env.test olan)> [mutant-adı ...]"""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
TS = 'src/features/sk-train/tur.service.ts'
KK = 'src/features/sk-train/kalip.kayit.ts'
BO = 'src/features/sk-train/kalip/bolge.ts'
TEST = ['tests/sk/sk-train-k.test.ts', 'tests/sk/sk-train-kalip-p04.test.ts', '-t', 'X57']

MUTANTLAR = [
    ('a01-yeniden-deneme-yok', TS, "        if (!(e instanceof AnlikDegistiHatasi)) throw e;\n", "        throw e;\n"),
    ('a02-tavan-bir-fazla', TS, "        if (deneme >= ANLIK_DENEME) throw", "        if (deneme > ANLIK_DENEME) throw"),
    ('a03-karar-yolu-kapisiz', TS, "      if (ayar.anlikKapisi) await ayar.anlikKapisi(tx);", "      void ayar.anlikKapisi;"),
    ('a04-acilis-yolu-kapisiz', TS, "        if (g.anlikKapisi) await g.anlikKapisi(tx);", "        void g.anlikKapisi;"),
    ('a05-gozlem-yazilmaz', TS, "        if (gozlem) gozlem.turlar = turlar;", "        void gozlem;"),
    ('a06-kapi-ters-karsilastirir', TS, "if (imza(await this.seferTurlari(tx, seferId)) !== beklenen) throw", "if (imza(await this.seferTurlari(tx, seferId)) === beklenen) throw"),
    ('a07-kapi-eski-anligi-olcer', TS, "if (imza(await this.seferTurlari(tx, seferId)) !== beklenen) throw", "if (imza(gorulen) !== beklenen) throw"),
    # X58: P04 imzası ortak `bolgeAnlikImzasi`ya taşındı (çapa yeni satır).
    ('k01-p04-imzasi-sabit', KK, "  anlikImzasi: (turlar) => bolgeAnlikImzasi(turlar, bolgeleri),", "  anlikImzasi: (_turlar) => '',"),
    ('b01-bolge-sira-kontrolu-yok', BO, "    if (onceki.bolgeler.some((z) => z.n >= k.baglam.n)) throw new AnlikDegistiHatasi", "    if (onceki.bolgeler.some((z) => z.n > k.baglam.n)) throw new AnlikDegistiHatasi"),
    ('b02-bolge-aktif-kontrolu-yok', BO, "    if (k.baglam.aktif < onceki.bolgeler.filter(aktifMi).length) throw new AnlikDegistiHatasi", "    if (k.baglam.aktif < 0) throw new AnlikDegistiHatasi"),
    ('b03-bolge-500-e-doner', BO, "throw new AnlikDegistiHatasi('bolge: sıra numarası alınmış')", "throw new RangeError('bolge: sıra numarası alınmış')"),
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
