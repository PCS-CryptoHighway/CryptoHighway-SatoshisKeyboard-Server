#!/usr/bin/env python3
"""S-P16-2 (P16-PLAN §3 kabul S-P16-2) elle mutasyon: `itki` kalıbı, okumalar, kayıt eki.
Her mutant tek tek uygulanır, `tsc` ile derlenir (derlenmeyen ÖLDÜ sayılmaz), hedef testler koşar, dosya geri yazılır.
Kullanım: python3 train_p15_2_mutasyon.py <Server kökü (.env.test olan)> [mutant-adı ...]"""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
KL = 'src/features/sk-train/kalip/sikisma.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
OK = 'src/features/sk-train/p15.okuma.ts'
SI = 'src/features/sk-train/sunucu.isleri.ts'
KL = 'src/features/sk-train/kalip/itki.ts'
OK = 'src/features/sk-train/p16.okuma.ts'
SI = 'src/features/sk-train/sunucu.isleri.ts'
TEST = ['tests/sk/sk-train-kalip-p16.test.ts', 'tests/sk/sk-train-p16-db.test.ts', 'tests/sk/sk-train-spot-butce.test.ts', 'tests/sk/sk-train-p16-vektor.test.ts', 'tests/sk/sk-train-k.test.ts']  # X43: b05 kapısı spot.butce'de

MUTANTLAR = [
    ('a01-atr-dilimi-kayik', KL, "atr = wilderAtr(mumlar.slice(i - c.atrLook, i), c.atrN)", "atr = wilderAtr(mumlar.slice(i - c.atrLook + 1, i + 1), c.atrN)"),
    ('a02-delik-denetimi-yok', KL, "for (let j = i - c.atrLook; j < i; j++) if (mumlar[j + 1]!.openTime - mumlar[j]!.openTime !== c.ivMs) return null", "for (let j = i - c.atrLook; j < i; j++) if (c.ivMs < 0) return null"),
    ('a03-hacim-esit', KL, "o.hacimKati > c.volK", "o.hacimKati >= c.volK"),
    ('a04-govde-sartsiz', KL, " && o.govde >= c.bodyMin", ""),
    ('a05-dogrudan-j1-degil', KL, "dv.sonraki === 1 ? 'DOGRUDAN'", "dv.sonraki === 0 ? 'DOGRUDAN'"),
    ('a06-govdeye-inis-unutulur', KL, "      if (up ? m.close < k.kapanis : m.close > k.kapanis) dv.govdeyeIndi = true\n", "      void k.kapanis\n"),
    ('a07-basarisiz-gec', KL, "      if (basarisiz) return bitir(k, dv, 'BASARISIZ', dv.sonraki)", "      if (basarisiz && dv.sonraki < 0) return bitir(k, dv, 'BASARISIZ', dv.sonraki)"),
    ('a08-kararsiz-sayilmaz', KL, "  const sayilir = secim !== 'YOK'\n  const isabet", "  const sayilir = secim !== 'YOK' && yol !== 'KARARSIZ'\n  const isabet"),
    ('a09-son-an-mum-kapanisi', KL, "sonKararMs: canli.zamanMs + c.kararMs,", "sonKararMs: k.itkiMumMs + c.ivMs + c.kararMs,"),
    ('a10-kapi-aktif-cagri-yok', KL, "t.durum === 'BEKLIYOR' && t.durumVerisi.secim === null && simdiMs < t.durumVerisi.sonKararMs)\n  const mesgul", "t.durum === 'BEKLIYOR' && t.durumVerisi.secim === null && simdiMs < 0)\n  const mesgul"),
    ('a11-tembel-esitlik', KL, "(n(b) > n(a) ? b : a)", "(n(b) >= n(a) ? b : a)"),
    ('a12-kazandi-esit', KL, "kazandi: tembel ? isabet > tembel.isabet : null,", "kazandi: tembel ? isabet >= tembel.isabet : null,"),
    ('a13-piyasa-delik-sayilir', KL, "      if (eksikMs <= son) continue // delik", "      if (eksikMs < 0) continue // delik"),
    ('a14-kapanis-bellegi-yok', OK, "  const m = piyasaMemo.get(anahtar);\n  if (m) return m;", "  const m = piyasaMemo.get(anahtar);\n  if (m && anahtar.length < 0) return m;"),
    ('a15-acik-mum-zamani', OK, "  if (t !== acilisMs || ![o, h, l, c, v]", "  if (![o, h, l, c, v]"),
    ('a16-sayilan-tavan', KL, "return !aktif && !mesgul && sayilan < c.tur", "return !aktif && !mesgul && sayilan <= c.tur"),
    # DENETIM-INIS-SP16-2 Ş1/Ş2
    ('b01-bellek-ders-basina', SI, "        const anahtar = `${d.id}|${sym}`;\n        if (this.p16Son.get(anahtar) === hazir) continue;", "        const anahtar = `${d.id}`;\n        if (this.p16Son.get(anahtar) === hazir) continue;"),
    ('b02-canli-denetimi-yok', SI, "        if (!canliTazeMi(fiyat, t, this.o.tazeMs)) continue; // okunmadı", "        if (!fiyat) continue; // okunmadı"),
    ('b03-gec-acilis-sinirsiz', SI, "      if (t >= hazir + c.ivMs + MUM_GECIKME_MS + c.kararMs) continue;", "      if (t < 0) continue;"),
    ('b04-null-bellekte-degil', OK, "  p.catch(() => piyasaMemo.delete(anahtar));", "  p.then((x) => { if (x === null) piyasaMemo.delete(anahtar); }).catch(() => piyasaMemo.delete(anahtar));"),
    # X43: kapı ortak modülde (`market/spot.butce.ts › spotKapisiAcikMi`); P16 yeniden denemesi onu sorar.
    ('b05-spot-tavan-agirliksiz', 'src/features/market/spot.butce.ts', "if (Number.isFinite(kullanilan) && kullanilan + agirlik > tavan) return (Math.floor", "if (Number.isFinite(kullanilan) && kullanilan > tavan) return (Math.floor"),
    # X37 (N7): ağ hatasında tek yeniden deneme
    # X52: koşul `!yeniden || bekleMs > 0` biçimine taşındı
    ('c01-ag-hatasi-yakar', SI, "          if (!yeniden || bekleMs > 0) {", "          if ((!yeniden && t < 0) || bekleMs > 0) {"),
    ('c02-sinirsiz-deneme', SI, "          if (!yeniden || bekleMs > 0) {", "          if (true) {"),
    ('c03-delik-de-denenir', SI, "            if (r === null) kaynakHatasi = true;", "            kaynakHatasi = true;"),
    ('c04-bekleme-yok', SI, "        if (yeniden && t < deneme!.sonrakiMs) continue;", "        if (yeniden && t < 0) continue;"),
    ('c05-butce-sorulmaz', SI, "        if (yeniden && this.o.p16Butce && !(await this.o.p16Butce(t))) continue;", "        if (yeniden && this.o.p16Butce && t < 0) continue;"),
    ('c06-istisna-hata-sayilmaz', SI, "const r = await (this.o.p16Mumlar ?? this.o.mumlar).getir(s0, a0, b0, l0).catch(() => null);", "const r = await (this.o.p16Mumlar ?? this.o.mumlar).getir(s0, a0, b0, l0).catch(() => [] as Mum[]);"),
    # S-P16-3 (546 notları): karar mumu j · M ≥ 2
    ('d01-m-en-az-1', KL, "    m: tamsayi(s, 'M', 2),", "    m: tamsayi(s, 'M', 1),"),
    ('d02-j-kararsizda-dolu', KL, "j: s.yol === null || s.yol === 'KARARSIZ' ? null : s.j })", "j: s.yol === null ? null : s.j })"),
    ('d03-j-hep-null', KL, "j: s.yol === null || s.yol === 'KARARSIZ' ? null : s.j })", "j: null })"),
    ('d04-satir-j-tutarsiz', 'src/features/sk-train/train.schema.ts', "  .refine((s) => (s.yol === null || s.yol === 'KARARSIZ' ? s.j === null : s.j !== null), { message: 'j yalnız kararlı yolda dolu' });", "  .refine((s) => s.j !== -1, { message: 'j yalnız kararlı yolda dolu' });"),
    ('d05-karne-sayilan-puanlanan', KL, "    sayilan: sayilan.length,", "    sayilan: puanlanan.length,"),
    ('d06-pay-kararsiz-paydada', KL, "  const karar = ITKI_YOLLARI.reduce((s, k) => s + y[k], 0)", "  const karar = ITKI_YOLLARI.reduce((s, k) => s + y[k], 0) + y.KARARSIZ"),
    ('d07-toplam-bekleyensiz', KL, "  return { pay, toplam: karar + y.KARARSIZ + y.bekleyen }", "  return { pay, toplam: karar + y.KARARSIZ }"),
    ('d08-pay-sifir-null-degil', KL, "karar > 0 ? y[k] / karar : null", "karar > 0 ? y[k] / karar : 0"),
    ("d09-pay-yuzde", KL, "karar > 0 ? y[k] / karar : null", "karar > 0 ? (y[k] / karar) * 100 : null"),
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
