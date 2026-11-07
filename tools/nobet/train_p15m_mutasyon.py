#!/usr/bin/env python3
"""S-P15-M (P15-PLAN d1 §3 ders 10 · E1 · K3) elle mutasyon: `usdm-perp-islem` dalları.
Her mutant tek tek uygulanır, `tsc` ile derlenir (derlenmeyen ÖLDÜ sayılmaz), hedef test koşar, dosya geri yazılır.
Kullanım: python3 train_p15m_mutasyon.py <Server kökü (.env.test olan)> [mutant-adı ...]"""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
TS = 'src/features/sk-train/tur.service.ts'
MS = 'src/features/sk-train/mum.service.ts'
PK = 'src/features/sk-train/perp.kaynak.ts'
TEST = ['tests/sk/sk-train-p15-perp-islem.test.ts']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant)
    ('m01-hat-p15-perpTuru', MS, "      if (tur.piyasa === 'usdm-perp') {\n        await this.perpTuru(", "      if (tur.piyasa === 'usdm-perp' || tur.piyasa === 'usdm-perp-islem') {\n        await this.perpTuru("),
    ('m02-hat-grup-anahtari-ortak', MS, "const onek = tur.piyasa === 'usdm-perp-islem' ? `${PERP_ISLEM_ONEKI}|` : '';", "const onek = tur.piyasa === 'usdm-perp-islem' && tur.sembol === '' ? `${PERP_ISLEM_ONEKI}|` : '';"),
    ('m03-hat-kaynak-spot', MS, "const kaynak = turlar[0]!.piyasa === 'usdm-perp-islem' ? this.ek.perpIslem : this.kaynak;", "const kaynak = turlar[0]!.piyasa === 'usdm-perp-islem' && sembol === '' ? this.ek.perpIslem : this.kaynak;"),
    ('m04-hat-kaynak-yoksa-spot', MS, "const kaynak = turlar[0]!.piyasa === 'usdm-perp-islem' ? this.ek.perpIslem : this.kaynak;", "const kaynak = turlar[0]!.piyasa === 'usdm-perp-islem' ? (this.ek.perpIslem ?? this.kaynak) : this.kaynak;"),
    ('m05-canliTaze-mark-ister', TS, "      const c = await this.perpIslemCanliVarsa(sembol, simdi);\n      if (!c) throw", "      const c = await this.perpCanliTaze(sembol, simdi, null).catch(() => null);\n      if (!c) throw"),
    ('m06-canliTaze-spot', TS, "    if (piyasa === 'usdm-perp-islem') {\n      // S-P15-M (d1 E1)", "    if (piyasa === 'usdm-perp-islem' && sembol === '') {\n      // S-P15-M (d1 E1)"),
    ('m07-canliVarsa-spot', TS, "    if (piyasa === 'usdm-perp-islem') return this.perpIslemCanliVarsa(sembol, simdi);", "    if (piyasa === 'usdm-perp-islem' && sembol === '') return this.perpIslemCanliVarsa(sembol, simdi);"),
    # X48: çapa S-P15-M2'de (d3f0a363) değişti — kaynak öneki `P15_KAYNAK_ONEKI` + son işlem zamanı; anlam aynı (tazelik denetimi kalkar)
    ('m08-perpIslem-tazelik-yok', TS, "// N2: P08 `perp-son-islem:<kimlik>`ten ayrı\n    return canliTazeMi(c, simdi, this.o.tazeMs) ? c : null;", "// N2: P08 `perp-son-islem:<kimlik>`ten ayrı\n    return c;"),
    ('m09-kopusTara-spot', TS, "taze.set(tk, (await this.canliVarsa(t.sembol, simdi, kalip.piyasa)) !== null);", "taze.set(tk, (await this.canliVarsa(t.sembol, simdi)) !== null);"),
    ('m10-kopus-anahtar-piyasasiz', TS, "const tk = `${kalip.piyasa ?? 'spot'}|${t.sembol}`;", "const tk = `${t.sembol}`;"),
    ('m11-bekleme-kaynak-spot', TS, "const kaynak = islemMi ? this.perpIslemMumlari() : (this.o.mumlar ?? binanceMumKaynagi());", "const kaynak = islemMi && simdi < 0 ? this.perpIslemMumlari() : (this.o.mumlar ?? binanceMumKaynagi());"),
    # X50: çapa X22'de (98b4cbc6) `enAz` argümanıyla değişti; anlam aynı (bekleme canlısı piyasasız → spot)
    ('m12-bekleme-canli-spot', TS, "islemMi ? 'perp' : 'spot', enAz),\n        canli: (sembol) => this.canliVarsa(sembol, simdi, o.kalip.piyasa),", "islemMi ? 'perp' : 'spot', enAz),\n        canli: (sembol) => this.canliVarsa(sembol, simdi),"),
    ('m13-baglam-kaynak-spot', TS, "    if (piyasa === 'usdm-perp-islem') return this.perpIslemMumlari();", "    if (piyasa === 'usdm-perp-islem' && piyasa.length < 0) return this.perpIslemMumlari();"),
    ('m14-gorunur-canli-spot', TS, "        if (kalip.piyasa === 'usdm-perp-islem') {\n          out.set(t.id, await this.perpIslemCanliVarsa", "        if (kalip.piyasa === 'usdm-perp-islem' && t.sembol === '') {\n          out.set(t.id, await this.perpIslemCanliVarsa"),
    ('m15-onizleme-perpCanli-mark', TS, "(o.kalip.piyasa === 'usdm-perp-islem' ? this.perpIslemCanliVarsa(sembol, simdi) : this.perpCanliPaylasimli(sembol, simdi))", "(o.kalip.piyasa === 'usdm-perp-islem' ? this.perpCanliPaylasimli(sembol, simdi) : this.perpCanliPaylasimli(sembol, simdi))"),
    ('m16-kararVerSunucu-oyuncu', TS, "return this.kararVerIc(null, turId, karar, { oyuncu: false, icKarar: true });", "return this.kararVerIc(null, turId, karar, { oyuncu: true, icKarar: true });"),
    # X50: P15 mum ucu bütçe argümanı aldı; anlam aynı (P15 mumu mark ucundan)
    ('m17-mum-ucu-mark', PK, "return binanceMumKaynagi(`${PERP_REST}/klines`, {", "return binanceMumKaynagi(`${PERP_REST}/markPriceKlines`, {"),
    ('m18-taker-v0', PK, "if (!(hacim > 0) || alici < 0 || alici > hacim) return null;", "if (alici < 0 || alici > hacim) return null;"),
    ('m19-taker-acilis', PK, "if (ac !== acilisMs || !Number.isFinite(hacim)", "if ((ac !== acilisMs && ac < 0) || !Number.isFinite(hacim)"),
    ('m20-memo-etiketi-ortak', TS, "return piyasa === 'usdm-perp' ? 'mark' : piyasa === 'usdm-perp-islem' ? 'perp' : 'spot';", "return piyasa === 'usdm-perp' ? 'mark' : piyasa === 'usdm-perp-islem' ? 'spot' : 'spot';"),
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
