#!/usr/bin/env python3
"""S-P14-2a/2b · P14 kipi (`kalip/zamana-yayma-p14.ts` · `zamana-yayma.ts` kip dağıtımı · `kalip.kayit.ts` P14 dalları ·
`sonuc.cumlesi.ts` p14Cumleleri) — elle mutasyon: her mutant tek tek uygulanır, ÖNCE tsc (derlenmeyen mutant 'DERLENMEDİ',
öldü sayılmaz), sonra hedef test koşar, dosya geri yazılır. Karne: `tools/nobet/train-p14-mutasyon-karnesi.txt`.
Kullanım: python3 tools/nobet/train_p14_mutasyon.py <Server kökü> [mutant-adı ...]
⚠ Server tam süit kilidi (`~/sk-data/log/server-tam-suit.lock`) doluyken ve orkestra SESSİZLİĞİ sırasında KOŞMA. Koşarken bu
dosyalarda düzenleme yapma (mutant asıl metni geri yazar)."""
import os, subprocess, sys

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
P = 'src/features/sk-train/kalip/zamana-yayma-p14.ts'
Z = 'src/features/sk-train/kalip/zamana-yayma.ts'
K = 'src/features/sk-train/kalip.kayit.ts'
C = 'src/features/sk-train/sonuc.cumlesi.ts'
TS = 'src/features/sk-train/tur.service.ts'
M = 'src/features/sk-train/mum.service.ts'
T = ['tests/sk/sk-train-kalip-p14.test.ts']
TK = ['tests/sk/sk-train-k.test.ts']
G = ['tests/sk/sk-train-p14-gorunur.test.ts']
D = ['tests/sk/sk-train-p14-db.test.ts']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler) — m: S-P14-2a kalıp · b: S-P14-2b görünür/karne/cümle/zil · u: kare 2 ücret
    ('m01-gelecege-bakis-t-t', P, 'gunler.filter(([T]) => T < t)',
     'gunler.filter(([T]) => T <= t + 1)', T),
    ('m02-orneklem-sigma-n-1', P, 'a.reduce((s, x) => s + (x - mu) * (x - mu), 0) / n)',
     'a.reduce((s, x) => s + (x - mu) * (x - mu), 0) / (n - 1))', T),
    ('m03-alim-bolgesi-sinir-dahil-degil', P, 'if (puan === null || puan > k.alimBolgesi) return 0',
     'if (puan === null || puan >= k.alimBolgesi) return 0', T),
    ('m04-yetis-kati-yok', P, 'return Math.min(100, r * (yetis ? k.yetisKat : 1))',
     'return Math.min(100, r)', T),
    ('m05-duz-son-adim-kalani-almaz', P, 'const usdA = k === r.n - 1 ? nakit(r, r.A) : r.amount / r.n',
     'const usdA = r.amount / r.n', T),
    ('m06-min-dolum-esigi-yok', P, '  else if (usdB < k14.minDolum) {',
     '  else if (usdB < 0) {', T),
    ('m07-gun-kapanisi-1m-yolundan-eklenmez', P, '        if (gunSonuMu(m)) gunEkle(r, m.closeTime, m.close, s.pencere.max) // KARAR A',
     '        // gun kapanisi eklenmez', T),
    ('m08-adim-void-yok-null', P, '      const r = kopya(r0)\n      adimVoid(r)\n',
     '      if (r0.k >= 0) return null\n      const r = kopya(r0)\n      adimVoid(r)\n', T),
    ('m09-bitis-da-adim-void-olur', P, 'if (r0.k >= r0.n || g !== siradakiOlay(r0)',
     'if (g !== siradakiOlay(r0)', T),
    ('m10-yol-dakikasi-atlanmaz', P, '    return { adim: { durum: tur.durum, dolumlar: [], durumVerisi: kopya(r0) }, sonIslenenMumMs: g }\n',
     '    return null\n', T),
    ('m11-istemci-gun-listesi-gonderebilir', P, '  const k = P14KarariSemasi.safeParse(b.karar)\n',
     '  const k = P14KarariSemasi.passthrough().safeParse(b.karar)\n', T + TK),
    ('m12-acilista-gosterge-kapisi-yok', P, '    if (!degerlemePuani(r.gunler, p, t, s.pencere)) throw',
     '    if (false && !degerlemePuani(r.gunler, p, t, s.pencere)) throw', T + TK),
    ('m13-dogrula-kip-dagitimi-yok', Z, '    if (p14KipiMi(sabitler)) return p14Kalibi.dogrula(sabitler, karar) as never // P14-PLAN §6 K3: kip dağıtımı\n',
     '', T + TK),
    ('m14-karar-gorunur-gunleri-tasir', K, "  kararGorunur: (k) => Object.fromEntries(Object.entries(k).filter(([a]) => a !== 'gunler')),",
     '  kararGorunur: (k) => k,', T + TK),
    ('m15-not-sirasi-nobuy-once', P, "  if (!g) satir.not = 'nogauge'\n  else if (pay <= 0) satir.not = 'nobuy'",
     "  if (pay <= 0) satir.not = 'nobuy'\n  else if (!g) satir.not = 'nogauge'", T),
    ('b01-berabere-esigi-dahil-degil', C, "Math.abs(farkP1x) <= Math.round(r.berabereEsigi * 100) ? null : farkP1x > 0 ? 'paced'",
     "Math.abs(farkP1x) < Math.round(r.berabereEsigi * 100) ? null : farkP1x > 0 ? 'paced'", G + D),
    ('b02-hizli-hic-almadi-dali-yok', C, '  if (B.dolumSayisi === 0) out.push(',
     '  if (false) out.push(', G + D),
    ('b03-yumusatti-esitlikte', C, 'Math.round((B.enKotu - A.enKotu) * 100) > 0 ?',
     'Math.round((B.enKotu - A.enKotu) * 100) >= 0 ?', G + D),
    ('b04-kalan-nakit-duz-planin', C, "const cB = d('tutar', usdP1x(B.kalanNakit), 2);",
     "const cB = d('tutar', usdP1x(A.kalanNakit), 2);", G + D),
    ('b05-piyasa-lehine-secimi-yazar', C, "satir('piyasaLehine', { fav: p14Plan(onde) })",
     "satir('piyasaLehine', { fav: p14Plan(r.plan.secim) })", G + D),
    ('b06-void-notu-yok', C, 'return r.voidAdim > 0 ?',
     'return r.voidAdim > 99 ?', G + D),
    ('b07-canli-yokken-deger', K, "const flat = p14PlanAnlik(d, 'flat', c ? c.fiyat : null);",
     "const flat = p14PlanAnlik(d, 'flat', d.low);", G + D),
    ('b08-siradaki-adim-kayik', K, 'const siradakiAdimMs = d.k < d.n ? d.startAt + d.k * d.ivMs : null;',
     'const siradakiAdimMs = d.k < d.n ? d.startAt + (d.k + 1) * d.ivMs : null;', G + D),
    ('b09-zil-anahtari-duz-tutara-bakar', K, "a.bUsd > 0 ? 'train:p14.olay.adim.iki'",
     "a.aUsd > 0 ? 'train:p14.olay.adim.iki'", G + D),
    ('b10-zil-acilis-adimini-da-yazar', K, 'return s.adimlar.slice(once).map((a) => {',
     'return s.adimlar.slice(Math.max(0, once - 1)).map((a) => {', G + D),
    ('b11-ucret-defterden-degil', P, 'ucretP1x: pl.fills.reduce((a, f) => a + f.ucretP1x, 0),\n    deger: d,',
     'ucretP1x: Math.round(pl.fee * 100),\n    deger: d,', G + D),
    ('b12-kalan-nakit-yerine-harcanan', P, 'kalanP1x: Math.round(nakit(r, pl) * 100)',
     'kalanP1x: Math.round(pl.spent * 100)', G + D),
    ('b13-karne-kip-dagitimi-yok', K, '    if (p14KipiMi(s)) return p14Karnesi(plan.sonuc as Record<string, unknown>);\n',
     '', G + D),
    ('b14-adim-tutari-asagi-yuvarlanir', K, 'aP1x: Math.round(a.aUsd * 100), bP1x: Math.round(a.bUsd * 100)',
     'aP1x: Math.floor(a.aUsd * 100), bP1x: Math.floor(a.bUsd * 100)', G + D),
    ('b15-dolum-sayilari-yer-degistirir', C, "satir('dolumlar', { nA: sayi(A.dolumSayisi), nB: sayi(B.dolumSayisi) })",
     "satir('dolumlar', { nA: sayi(B.dolumSayisi), nB: sayi(A.dolumSayisi) })", G + D),
    ('b16-gosterge-canli-yokken', K, 'gosterge: c ? p14Gostergesi(d.gunler, c, c.zamanMs, p14Sabitleri(sabitler)) : null,',
     'gosterge: p14Gostergesi(d.gunler, c ?? { sembol: d.sym, fiyat: d.low, zamanMs: d.endAt }, (c ?? { zamanMs: d.endAt }).zamanMs, p14Sabitleri(sabitler)),', G + D),
    ('b17-zil-void-adimi-fiyatli', K, '    if (a.p !== null) degerler.p3',
     "    degerler.p3 = { tur: 'fiyat', deger: a.p ?? 0, ondalik: 2 }\n    if (a.p !== null) degerler.p3", G + D),
    ('b18-gorunur-kip-dagitimi-yok', K, "    p14KipiMi(s)\n      ? p14GorunurDurum(s, tur.durumVerisi as P14Durumu, canli, tur.durum === 'ACIK', tur.kapandiMs ?? null)\n      : zamanaYaymaGorunurDurum",
     "    false\n      ? p14GorunurDurum(s, tur.durumVerisi as P14Durumu, canli, tur.durum === 'ACIK', tur.kapandiMs ?? null)\n      : zamanaYaymaGorunurDurum", G + D),
    ('u01-duz-ucret-son-adim-kalani-almaz', P, '    const usd = k === plan.adim - 1 ? plan.tutar - harcanan : plan.tutar / plan.adim',
     '    const usd = plan.tutar / plan.adim', T + D),
    ('u02-duz-ucret-float', P, '    duzUcretP1x += Math.round(usd * s.fee * 100)',
     '    duzUcretP1x += usd * s.fee * 100', T + D),
    # c: S-P14-2c kart sözü (K7)
    ('c01-kart-yayma-p14te-dolu', K, "      return p14KipiMi(s) ? null : { parca: tamsayi(s, 'CFG_N'), aralik: metin(s, 'CFG_IV') };",
     "      return { parca: tamsayi(s, 'CFG_N'), aralik: metin(s, 'CFG_IV') };", T + TK),
    ('c02-kart-adim-4h-uretir', K, "      return p14Sabitleri(s).araliklar.includes(iv) ? { sayi: tamsayi(s, 'CFG_N'), aralik: iv } : null;",
     "      return { sayi: tamsayi(s, 'CFG_N'), aralik: iv };", T + TK),
    ('c03-kart-suresi-adimi-saymaz', TS, "|| mumSecimi !== null || adim !== null ? null",
     "|| mumSecimi !== null ? null", TK),
    ('c04-kart-adim-araligi-denetlenmez', K, "!(ADIM_ARALIKLARI as readonly string[]).includes(a.aralik)",
     "false", T),
    # x: X35 (KARAR 61) — «kayıt» bayrağı · defter sayacı · OFFLINE satır anı sunucudan
    # X35-d1: x01 yeniden tanımlandı (canlı olmayan her şey kayıt sayılırsa 'void' YAŞAMAMALI) + iki önek ayrı ayrı
    ('x01-kayit-canli-disi-her-sey', P, "export const p14KayittanMi = (kaynak: string): boolean => kaynak.startsWith('gecmis-aggTrades:') || kaynak.startsWith('aggTrade:')",
     "export const p14KayittanMi = (kaynak: string): boolean => kaynak !== 'canli-1s'", G),
    ('x01b-kayit-yalniz-gecmis-oneki', P, "export const p14KayittanMi = (kaynak: string): boolean => kaynak.startsWith('gecmis-aggTrades:') || kaynak.startsWith('aggTrade:')",
     "export const p14KayittanMi = (kaynak: string): boolean => kaynak.startsWith('gecmis-aggTrades:')", G),
    ('x01c-kayit-eski-kural-aggTrade', P, "export const p14KayittanMi = (kaynak: string): boolean => kaynak.startsWith('gecmis-aggTrades:') || kaynak.startsWith('aggTrade:')",
     "export const p14KayittanMi = (kaynak: string): boolean => kaynak.startsWith('aggTrade')", G),
    ('x01d-kayit-iki-nokta-yok', P, "export const p14KayittanMi = (kaynak: string): boolean => kaynak.startsWith('gecmis-aggTrades:') || kaynak.startsWith('aggTrade:')",
     "export const p14KayittanMi = (kaynak: string): boolean => kaynak.startsWith('gecmis-aggTrades:') || kaynak.startsWith('aggTrade')", G),
    ('x02-kayit-bayragi-void-disi', K, 'kayit: p14KayittanMi(a.kaynak)',
     "kayit: a.kaynak !== 'void'", G),
    ('x03-sayac-her-notu-void-sayar', K, "void: d.adimlar.filter((a) => a.not === 'void').length",
     'void: d.adimlar.filter((a) => a.not !== null).length', G),
    ('x04-cevrimdisi-gecikmesiz', P, 'export const P14_CEVRIMDISI_GECIKMESI_MS = DAKIKA_MS',
     'export const P14_CEVRIMDISI_GECIKMESI_MS = 0', G),
    ('x05-cevrimdisi-bitmis-turda-dolu', K, 'cevrimdisiSatirMs: acik ? (siradakiAdimMs ?? d.endAt)',
     'cevrimdisiSatirMs: true ? (siradakiAdimMs ?? d.endAt)', G),
    ('x06-cevrimdisi-bitiste-baslangic', K, '(siradakiAdimMs ?? d.endAt) + P14_CEVRIMDISI_GECIKMESI_MS',
     '(siradakiAdimMs ?? d.startAt) + P14_CEVRIMDISI_GECIKMESI_MS', G),
    ('x07-karne-kayit-sayaci-ayri-kural', P, 'kayittanAdim: r.adimlar.filter((a) => p14KayittanMi(a.kaynak)).length,',
     "kayittanAdim: r.adimlar.filter((a) => a.kaynak !== 'void' && a.kaynak !== 'canli').length,", G),
    # n: X22 — N3 kısa geçmişli sembol (60–999 gün) · N4 imleçsiz adım VOID
    # X49: n01–n05 tek istek + gerçek gün sayısına göre yeniden tanımlandı; n08–n10 yeni
    ('n01-kisa-gecmis-yolu-yok', M, 'if (sirali.length === 0 || (sirali[0]!.openTime - bas) % ms !== 0) return null;',
     'if (sirali.length === 0 || sirali[0]!.openTime !== bas || (sirali[0]!.openTime - bas) % ms !== 0) return null;', G),
    ('n02-bosluk-atlanir', M, 'if (sirali[i]!.openTime - sirali[i - 1]!.openTime !== ms) return null;',
     'if (sirali[i]!.openTime - sirali[i - 1]!.openTime < 0) return null;', G),
    ('n02b-son-hazir-mum-denetimi-yok', M, 'return sirali[sirali.length - 1]!.openTime === son ? sirali : null;',
     'return sirali;', G),
    ('n03-acilis-kisa-gecmis-istemez', P, "b.kapanmisMumlar(k.data.sembol, '1d', s.pencere.max, true)",
     "b.kapanmisMumlar(k.data.sembol, '1d', s.pencere.max)", G + T),
    ('n04-onizleme-kisa-gecmis-istemez', P, "b.kapanmisMumlar(plan.sembol, '1d', s.pencere.max, true)])",
     "b.kapanmisMumlar(plan.sembol, '1d', s.pencere.max)])", D),
    ('n05-servis-kisa-gecmisi-yutar', TS, 'const p = kisaGecmis ? sonKapanmisMumlarEnFazla(',
     'const p = false ? sonKapanmisMumlarEnFazla(', D),
    ('n06-imlecsiz-adim-void-yok', P, 'if (r0.k >= r0.n || g !== siradakiOlay(r0)) return null',
     'if (r0.k >= r0.n || g !== siradakiOlay(r0) || tur.sonIslenenMumMs === null) return null', G + T + D),
    ('n07-imlecsiz-yol-mumu-da-gecer', P, 'if (g % DAKIKA_MS !== 0 || tur.sonIslenenMumMs === null || g !== tur.sonIslenenMumMs + DAKIKA_MS) return null',
     'if (g % DAKIKA_MS !== 0 || (tur.sonIslenenMumMs !== null && g !== tur.sonIslenenMumMs + DAKIKA_MS)) return null', T),
    ('n08-409-gun-sayisi-sifir', P, "{ neden: 'GOSTERGE_YOK', gun: gunler?.length ?? 0 }",
     "{ neden: 'GOSTERGE_YOK', gun: 0 }", G + D),
    ('n09-kisa-yol-iki-istek', M, '  const gelen = await kaynak.getir(sembol, aralik, bas, enFazla);',
     '  await kaynak.getir(sembol, aralik, bas, 1);\n  const gelen = await kaynak.getir(sembol, aralik, bas, enFazla);', G),
]


def main() -> int:
    os.chdir(KOK)
    sonuc = []
    for ad, dosya, capa, mutant, testler in MUTANTLAR:
        if SEC and ad not in SEC:
            continue
        asil = open(dosya, encoding='utf-8').read()
        if asil.count(capa) != 1:
            print(f'{ad}\tÇAPA {asil.count(capa)}', flush=True)
            sonuc.append(False)
            continue
        try:
            open(dosya, 'w', encoding='utf-8').write(asil.replace(capa, mutant))
            if subprocess.run(['npx', 'tsc', '-p', 'tsconfig.json', '--noEmit'], capture_output=True).returncode != 0:
                print(f'{ad}\tDERLENMEDİ', flush=True)
                sonuc.append(False)
                continue
            # CLAUDE.md 5b: test-izole.sh `prisma migrate reset` (AI onay kapısı) çağırır → yalnız test:file (DB'ye `migrate deploy` uygulanmış).
            r = subprocess.run(['npm', 'run', '-s', 'test:file', '--', *testler], capture_output=True, text=True)
            olu = r.returncode != 0
            print(f"{ad}\t{'ÖLDÜ' if olu else 'YAŞADI'}", flush=True)
            sonuc.append(olu)
        finally:
            open(dosya, 'w', encoding='utf-8').write(asil)
    print(f'öldü {sum(sonuc)} / {len(sonuc)}')
    return 0 if all(sonuc) else 1


if __name__ == '__main__':
    sys.exit(main())
