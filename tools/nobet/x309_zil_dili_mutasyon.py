#!/usr/bin/env python3
"""X309 · zil dili (KARAR 166) elle mutasyon (train_541_mutasyon.py kalıbı): her mutant tek tek
uygulanır, tsc derler, hedef test izole DB'de koşar, dosya `finally` ile geri yazılır.
Kullanım: python3 tools/nobet/x309_zil_dili_mutasyon.py <Server kökü> [mutant-adı ...]
Öldü = hedef test kırmızı (tsc derleme hatası 'DERLENMEDİ' sayılır, öldü sayılmaz).
Süre aşımı: jest kendi oturum grubunda başlar, aşımda yalnız o grup kapatılır (os.killpg).
Koşarken ağaç düzenlenmez (betik okuduğu hâli geri yazar)."""
import os, signal, subprocess, sys

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
SURE_SN = 900  # izole kutu (createdb + migrate deploy) + jest, yüklü makinede

SEC_DOSYA = 'src/features/notification/delivery/delivery.text-by-lang.ts'
NS = 'src/features/notification/notification.service.ts'
BL = 'src/features/sk-train/bildirim.ts'
ZOD = 'src/features/notification/delivery/delivery.schema.ts'
KMP = 'src/features/notification/campaign/campaign.service.ts'
T_ZIL = ['tests/notification/zil-okuyanin-dilinde.test.ts']
T_541 = ['tests/sk/sk-train-541-zil-klines.test.ts']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler)
    ('z01-secici-dili-yok-sayar', SEC_DOSYA,
     "  return t[dil] ?? t.en ?? { title: satir.title, body: satir.body };",
     "  return t.en ?? { title: satir.title, body: satir.body };", T_ZIL),
    ('z02-cihazsiz-varsayilan-tr', NS,
     "      const defaultLocale = CIHAZSIZ_YEREL;",
     "      const defaultLocale = CIHAZSIZ_YEREL && 'tr-TR';", T_ZIL),  # içe aktarım kullanılı kalır (tsc)
    ('z03-train-alani-yazmaz', BL,
     "          textByLang: { en: { title: b.metin.en.baslik, body: b.metin.en.govde }, tr: { title: b.metin.tr.baslik, body: b.metin.tr.govde } },\n",
     "", T_541),
    ('z04-zod-alani-dusurur', ZOD,
     "  textByLang: textByLangSemasi.optional(),\n",
     "", T_ZIL),
    # ek (notun dördünün dışında): kampanyanın cihazsız satırı K3'ten eski saat dilimine döner
    ('z05-kampanya-cihazsiz-istanbul', KMP,
     "            timezone: CIHAZSIZ_SAAT_DILIMI,",
     "            timezone: CIHAZSIZ_SAAT_DILIMI && 'Europe/Istanbul',", T_ZIL),
]


def kos(testler):
    cmd = ['bash', 'scripts/test-izole.sh'] + testler
    p = subprocess.Popen(cmd, cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                         stdin=subprocess.DEVNULL, text=True, start_new_session=True)
    try:
        cikti, _ = p.communicate(timeout=SURE_SN)
        return p.returncode, cikti[-1500:]
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        p.communicate()
        return None, 'SÜRE AŞIMI'


def tsc():
    p = subprocess.Popen(['npx', 'tsc', '--noEmit', '-p', '.'], cwd=KOK, stdout=subprocess.PIPE,
                         stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, text=True, start_new_session=True)
    try:
        cikti, _ = p.communicate(timeout=SURE_SN)
        return p.returncode, cikti[-600:]
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        p.communicate()
        return None, 'SÜRE AŞIMI'


sonuc = []
for ad, dosya, capa, mutant, hedef in MUTANTLAR:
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
        rc, cikti = tsc()
        if rc != 0:
            hk = 'DERLENMEDİ' if rc is not None else 'SÜRE AŞIMI (tsc)'
            print(ad, hk, cikti, flush=True)
        else:
            rc, cikti = kos(hedef)
            hk = 'SÜRE AŞIMI' if rc is None else ('ÖLDÜ' if rc != 0 else 'SAĞ KALDI')
            print(ad, hk, flush=True)
            if rc == 0:
                print(cikti, flush=True)
        sonuc.append((ad, hk))
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
