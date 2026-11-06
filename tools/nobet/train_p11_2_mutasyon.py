#!/usr/bin/env python3
"""S-P11-2 · P11 kalıp mantığı (`tp-sl-tur.ts` P11 bölümü · `kalip.kayit.ts` tpSlEki P11 dalları · `sonuc.cumlesi.ts` p11Cumleleri)
— elle mutasyon: her mutant tek tek uygulanır, hedef test koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/train_p11_2_mutasyon.py <Server kökü> [mutant-adı ...]
Öldü = hedef test kırmızı (tsc derleme hatası ayrıca sayılır: 'DERLENMEDİ', öldü sayılmaz).
⚠ Server tam süit kilidi (`~/sk-data/log/server-tam-suit.lock`) doluyken ve orkestra SESSİZLİĞİ sırasında KOŞMA."""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
TP = 'src/features/sk-train/kalip/tp-sl-tur.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
SC = 'src/features/sk-train/sonuc.cumlesi.ts'
T = ['tests/sk/sk-train-kalip-p11.test.ts']
TD = ['tests/sk/sk-train-p11-db.test.ts']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler)
    ('e01-esik-basabas', TP, "  const d = (2 * FEE * giris) / (sayiSabiti(s, 'TP_KAT') * (1 - FEE))", '  const d = (2 * FEE * giris) / (1 - FEE)', T),
    ('p01-tp-kat-yok', TP, "  return p01Plani(s, e, atr, sayiSabiti(s, 'TP_KAT') * slAtr, slAtr)", '  return p01Plani(s, e, atr, slAtr, slAtr)', T),
    ('u01-oran-tp-ucreti', TP, "  return pl.fSl / sayiSabiti(s, 'RISK')", "  return pl.fTp / sayiSabiti(s, 'RISK')", T),
    ('g01-liste-disi-yok', TP, "  if (!p11Ivleri(s).includes(iv)) gecersiz('P11 candle is not in the lesson', { neden: 'LISTE_DISI', iv })\n", '', T + TD),
    ('g02-izgara-disi-yok', TP, "  if (!stopIzgaradaMi(s, slAtr)) gecersiz('P11 slAtr outside the slider', { neden: 'IZGARA_DISI', slAtr })\n", '', T + TD),
    ('g03-atr-varsayilan-mumdan', KY, "      const mumlar = await mumlarYaDaKapali(b, metin(b.sabitler, 'SEMBOL'), g.iv, ATR_GECMISI);", "      const mumlar = await mumlarYaDaKapali(b, metin(b.sabitler, 'SEMBOL'), metin(b.sabitler, 'IV'), ATR_GECMISI);", TD),
    ('g04-strict-yok', TP, 'export const P11OyuncuGovdesiSemasi = z.object({ iv: z.string(), slAtr: sonlu }).strict()', 'export const P11OyuncuGovdesiSemasi = z.object({ iv: z.string(), slAtr: sonlu })', T + TD),
    ('a01-aralik-mum', TP, "      return {\n        durum: 'ACIK', sembol, aralik: TP_SL_IZLEME_ARALIGI,\n        dolumlar: [dolum(canli.zamanMs, canli.fiyat, p.qty", "      return {\n        durum: 'ACIK', sembol, aralik: karar.iv,\n        dolumlar: [dolum(canli.zamanMs, canli.fiyat, p.qty", T + TD),
    ('d01-dogrula-tp-kat-yok', TP, "      if (Math.abs(k.tpAtr - sayiSabiti(s, 'TP_KAT') * k.slAtr) > 1e-9) gecersiz('P11 TP is TP_KAT × stop', { tpAtr: k.tpAtr })\n", '', T),
    ('s01-oran-plandan', TP, "        iv: k.iv, ucretOrani: ucretP1x / dolardanP1x(sayiSabiti(s, 'RISK')),", '        iv: k.iv, ucretOrani: p11UcretOrani(s, pl),', T),
    ('s02-stop-yuzde-tp', TP, 'stopYuzde: ((d.giris - d.sl) / d.giris) * 100', 'stopYuzde: ((d.tp - d.giris) / d.giris) * 100', T),
    ('v01-karar-sizar', KY, "  kararGorunur: (k) => (k.ders === 'P11' ? { iv: k.iv, slAtr: k.slAtr } : k),", '  kararGorunur: (k) => k,', TD),
    ('o01-tablo-secili-atr', TP, '        const p = p11Plani(s, c.fiyat, olc[x.iv]!.atr, x.slAtr)', '        const p = p11Plani(s, c.fiyat, olcum!.atr, x.slAtr)', T),
    ('o02-tablo-eksik-mumla', TP, '  const ayniUcret = c && satirlar.every((x) => olc[x.iv])', '  const ayniUcret = c && olcum && satirlar.some((x) => olc[x.iv])', T + TD),
    ('gd1-gorunur-oran-yok', TP, "    ucretOrani: karar?.ders === 'P11' && d.faz === 'pozisyon' ? p11UcretOrani(s, p11Plani(s, d.giris, d.atr, karar.slAtr)) : null,", '    ucretOrani: null,', T + TD),
    # gd2 ilk biçimi (`if (karar) return null` + `karar!`) DERLENMEDİ → derlenen eşdeğeri: P11 görünür plan hep null
    ('gd2-gorunur-plan-yok', TP, "    if (!karar || karar.ders !== 'P11') return null\n    const pl = p11Plani(s, d.giris, d.atr, karar.slAtr)", "    if (!karar || karar.ders !== 'P11' || karar.slAtr > 0) return null\n    const pl = p11Plani(s, d.giris, d.atr, karar.slAtr)", T + TD),
    ('k01-kayip-sifir-dahil', TP, '    kayip: r.filter((x) => sayi(x.brutP1x) > 0 && x.pnl < 0).length,', '    kayip: r.filter((x) => sayi(x.brutP1x) > 0 && x.pnl <= 0).length,', T),
    ('k02-ort1m-yanlis-mum', TP, "    ort: ort(paylar), ort1m: ort(mum('1m').map(pay))", "    ort: ort(paylar), ort1m: ort(mum('15m').map(pay))", T),
    ('k03-void-sayilmaz', TP, "    void: turlar.filter((t) => t.durum === 'VOID').length,\n    turlar: r.map", '    void: 0,\n    turlar: r.map', T),
    ('k04-en-dar-min', TP, '    enDar: n ? Math.max(...paylar) : null,', '    enDar: n ? Math.min(...paylar) : null,', T),
    ('c01-iki-mum-veya', SC, '  if (s.n1m > 0 && s.n15m > 0) out.push(', '  if (s.n1m > 0 || s.n15m > 0) out.push(', T),
    ('c02-cumle-acik-seferde', KY, "      return { ...k, cumle: g.durum === 'BITTI' && k.n > 0 ? p11Cumleleri(k) : null, puan: null };", '      return { ...k, cumle: k.n > 0 ? p11Cumleleri(k) : null, puan: null };', T),
    ('c03-ucret-isaretsiz', SC, "  out.push(satir('netToplam', { net: para(s.netP1x), fee: para(-s.ucretP1x) }));\n  if (s.n1m", "  out.push(satir('netToplam', { net: para(s.netP1x), fee: para(s.ucretP1x) }));\n  if (s.n1m", T),
    ('c04-tp-yok-iki-ucret-yok', SC, "  if (s.tp === 0) out.push(satir('tpYok', { n: sayi(s.n) }), satir('ikiUcret'));", "  if (s.tp === 0) out.push(satir('tpYok', { n: sayi(s.n) }));", T),
    ('q01-memo-capraz-silme', 'src/features/sk-train/tur.service.ts', '    for (const [k, v] of this.onizlemeMemo) if (v.son !== son && k.startsWith(onek)) this.onizlemeMemo.delete(k);', '    for (const [k, v] of this.onizlemeMemo) if (v.son !== son) this.onizlemeMemo.delete(k);', TD),
    ('t01-ders-p01-karnesi', KY, "    if (g.dersId === 'P11') {\n      // Pilot «10. turdan sonra»", "    if (g.dersId === 'P11x') {\n      // Pilot «10. turdan sonra»", T),
]


def kos(testler):
    r = subprocess.run(['bash', 'scripts/test-izole.sh'] + testler, cwd=KOK, capture_output=True, text=True)
    return r.returncode, (r.stdout + r.stderr)[-1500:]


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
        tsc = subprocess.run(['npx', 'tsc', '--noEmit', '-p', '.'], cwd=KOK, capture_output=True, text=True)
        if tsc.returncode != 0:
            hk = 'DERLENMEDİ'
            print(ad, hk, tsc.stdout[-600:], flush=True)
        else:
            rc, cikti = kos(hedef)
            hk = 'ÖLDÜ' if rc != 0 else 'SAĞ KALDI'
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
