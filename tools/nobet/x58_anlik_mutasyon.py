#!/usr/bin/env python3
"""X58 elle mutasyon (DENETIM-INIS-SP17-2 N3 · DENETIM-INIS-X57 N1/N3): P17 anlık kapısı, imzada tur durumu, kapının kilit
ALTINDA ölçmesi ve kilit dışı «tur kapalı» okumasının yeniden denemeye dönmesi. Bir mutant birden çok çapa değiştirebilir
(kapıyı kilitten öne taşımak = iki düzenleme). Her mutant tek tek uygulanır, `tsc` ile derlenir (derlenmeyen ÖLDÜ sayılmaz),
hedef testler (`-t X5[78]`) koşar, dosyalar geri yazılır. Eşdeğer mutant alınmaz: imzadan bölge kimliklerini atmak
karar yolunda kalıbın savunmasıyla (`AnlikDegistiHatasi`) aynı sonucu verir, açılış yolunda tur kimliği yakalar.
Kullanım: python3 x58_anlik_mutasyon.py <Server kökü (.env.test olan)> [mutant-adı ...]"""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
TS = 'src/features/sk-train/tur.service.ts'
KK = 'src/features/sk-train/kalip.kayit.ts'
KR = 'src/features/sk-train/kalip/kabul-ret.ts'
TEST = ['tests/sk/sk-train-k.test.ts', 'tests/sk/sk-train-p17-db.test.ts', 'tests/sk/sk-train-kalip-p17.test.ts', '-t', 'X5[78]']

KAPI_KARAR = "      if (ayar.anlikKapisi) await ayar.anlikKapisi(tx); // X57: istemciTurAc'ın anlığı kilit altında hâlâ geçerli mi\n"
KAPI_ACILIS = "        if (g.anlikKapisi) await g.anlikKapisi(tx); // X57: istemciTurAc'ın anlığı kilit altında hâlâ geçerli mi\n"

MUTANTLAR = [
    # N1: imzada tur durumu
    ('n01-imzada-tur-durumu-yok', [(KK, "[t.id, t.durum, ...oku(t.durumVerisi)", "[t.id, ...oku(t.durumVerisi)")]),
    # N1: kilit dışı «tur kapalı» okuması (kapı varken) yeniden denemeye döner
    ('n02-kilit-disi-kapali-tur-409', [(TS, "      ayar.anlikKapisi ? new AnlikDegistiHatasi('tur kapandı') : new TrainHatasi(", "      new TrainHatasi(")]),
    # N3: kapı kilitten ÖNCE ölçer (karar yolu · açılış yolu)
    ('c01-karar-kapisi-kilitten-once', [
        (TS, "      await this.kilitle(tx, t0.seferId, t0.id);\n" + KAPI_KARAR, KAPI_KARAR + "      await this.kilitle(tx, t0.seferId, t0.id);\n"),
    ]),
    ('c02-acilis-kapisi-kilitten-once', [
        (TS, KAPI_ACILIS, ""),
        (TS, "        await this.kilitle(tx, sefer.id);\n        const s = await tx.skTrainSefer.findUniqueOrThrow({ where: { id: sefer.id } });\n",
             KAPI_ACILIS + "        await this.kilitle(tx, sefer.id);\n        const s = await tx.skTrainSefer.findUniqueOrThrow({ where: { id: sefer.id } });\n"),
    ]),
    # P17 imza kancası
    ('k01-p17-imzasi-yok', [(KK, "  anlikImzasi: (turlar) => bolgeAnlikImzasi(turlar, kabulRetBolgeleri),\n", "")]),
    ('k02-p17-imzasi-sabit', [(KK, "  anlikImzasi: (turlar) => bolgeAnlikImzasi(turlar, kabulRetBolgeleri),", "  anlikImzasi: (_turlar) => '',")]),
    # P17 kalıp savunması
    ('p01-p17-sira-kontrolu-yok', [(KR, "    if (onceki.bolgeler.some((z) => z.n >= k.baglam.n)) throw new AnlikDegistiHatasi", "    if (onceki.bolgeler.some((z) => z.n > k.baglam.n)) throw new AnlikDegistiHatasi")]),
    ('p02-p17-aktif-kontrolu-yok', [(KR, "    if (k.baglam.aktif < onceki.bolgeler.filter(aktifMi).length) throw new AnlikDegistiHatasi", "    if (k.baglam.aktif < 0) throw new AnlikDegistiHatasi")]),
    ('p03-p17-500-e-doner', [(KR, "throw new AnlikDegistiHatasi('kabul-ret: sefer açık bölge sayısı turunkinden az')", "throw new RangeError('kabul-ret: sefer açık bölge sayısı turunkinden az')")]),
]


def kos():
    r = subprocess.run(['bash', 'scripts/test-izole.sh'] + TEST, cwd=KOK, capture_output=True, text=True, env=dict(os.environ))
    return r.returncode, (r.stdout + r.stderr)[-1500:]


sonuc = []
for ad, duzenlemeler in MUTANTLAR:
    if SEC and ad not in SEC:
        continue
    asillar = {}
    for dosya, _c, _m in duzenlemeler:
        if dosya not in asillar:
            asillar[dosya] = open(os.path.join(KOK, dosya), encoding='utf-8').read()
    yeni = dict(asillar)
    capa_hata = None
    for dosya, capa, mutant in duzenlemeler:
        if yeni[dosya].count(capa) != 1:
            capa_hata = f'ÇAPA {yeni[dosya].count(capa)}'
            break
        yeni[dosya] = yeni[dosya].replace(capa, mutant)
    if capa_hata:
        sonuc.append((ad, capa_hata))
        print(ad, capa_hata, flush=True)
        continue
    try:
        for dosya, metin in yeni.items():
            open(os.path.join(KOK, dosya), 'w', encoding='utf-8').write(metin)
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
        for dosya, metin in asillar.items():
            open(os.path.join(KOK, dosya), 'w', encoding='utf-8').write(metin)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
