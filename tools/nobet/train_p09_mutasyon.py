#!/usr/bin/env python3
"""S-P09 · rejim (P09) kalıbı + kayıt bağları + şema/kart + cümle — elle mutasyon:
her mutant tek tek uygulanır, hedef test koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/train_p09_mutasyon.py <Server kökü> [mutant-adı ...]
Öldü = hedef test kırmızı (tsc derleme hatası ayrıca sayılır: 'DERLENMEDİ', öldü sayılmaz)."""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
RJ = 'src/features/sk-train/kalip/rejim.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
SC = 'src/features/sk-train/sonuc.cumlesi.ts'
SM = 'src/features/sk-train/train.schema.ts'
TS = 'src/features/sk-train/tur.service.ts'
IL = 'src/features/sk-train/ilerleme.service.ts'
KA = 'src/features/sk-train/kalip.arayuz.ts'
# Saf mutantlar DB bölümü (D) olmadan koşar; uç/motor mutantları TD (D dahil) ile.
T = ['tests/sk/sk-train-kalip-p09.test.ts', '-t', '^(A|V|K|P|G) ·']
TD = ['tests/sk/sk-train-kalip-p09.test.ts']
TK = ['tests/sk/sk-train-k.test.ts']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler) — kural (pilot boxOf · verdict · fakes · lock)
    ('r01-kutu-17-mum', RJ, '  const b = kapanmis.slice(-s.BOXN)\n', '  const b = kapanmis.slice(-s.BOXN - 1)\n', T),
    ('r02-yon-payi-son-acilis', RJ, 'Math.abs(son.close - ilk.open) / (ust - alt)', 'Math.abs(son.close - son.open) / (ust - alt)', T),
    ('r03-beklenen-kilit-mumu', RJ, '  return Math.floor(lockT / s.IVMS) * s.IVMS - s.IVMS\n', '  return Math.floor(lockT / s.IVMS) * s.IVMS\n', T),
    ('r04-pencere-kilit-mumundan', RJ, '  const winStart = Math.floor(lockT / s.IVMS) * s.IVMS + s.IVMS\n', '  const winStart = Math.floor(lockT / s.IVMS) * s.IVMS\n', T),
    ('r05-kenar-disari', RJ, '  if (kapanis >= z.alt && kapanis <= z.ust) return \'range\'', '  if (kapanis > z.alt && kapanis < z.ust) return \'range\'', T),
    ('r06-away-katsiz', RJ, "  return disari >= s.AWAY * z.atr ? 'trend' : 'mixed'", "  return disari >= z.atr / 2 ? 'trend' : 'mixed'", T),
    ('r07-sahte-ters', RJ, '    if (!x && z.disari) z.sahte += 1\n', '    if (x && !z.disari) z.sahte += 1\n', T),
    ('r08-pencere-sonu-dahil', RJ, '    if (!rejimAcikMi(z) || c.openTime < z.winStart || c.openTime >= z.winEnd) continue', '    if (!rejimAcikMi(z) || c.openTime < z.winStart || c.openTime > z.winEnd) continue', T),
    ('r09-ilk-kapanista-hukum', RJ, '    if (z.k >= s.WIN) {', '    if (z.k >= s.WIN - 1) {', T),
    ('r10-resT-acilis', RJ, '      z.resT = c.closeTime\n', '      z.resT = c.openTime\n', T),
    ('r11-atr-nk-siz', RJ, '  return wilderAtr(kapanmis.slice(-s.NK), s.ATRN)\n', '  return wilderAtr(kapanmis, s.ATRN)\n', T),
    ('r12-dogru-ters', RJ, "  return (z.rejim === 'TREND') === (z.st === 'trend')", "  return (z.rejim === 'TREND') !== (z.st === 'trend')", T),
    # kapı + BOX_CHANGED
    # k01 (MAXO yok) kaldırıldı: D1 sonrası TUR_DOLU önce, MAXO tur boyu = MAXO iken erişilmez.
    ('k02-tur-dolu-yok', RJ, "  if (okumalar.length >= s.MAXO) return { neden: 'TUR_DOLU', ...bos }\n", '', TD),
    ('k03-space-kilit-mumu-sayar', RJ, '    const since = kapanmis.filter((c) => c.openTime >= sonKilit).length', '    const since = kapanmis.filter((c) => c.closeTime >= sonKilit).length', T),
    ('k04-space-an', RJ, 'sonrakiKilitMs: ilk + s.SPACE * s.IVMS }', 'sonrakiKilitMs: ilk + (s.SPACE - 1) * s.IVMS }', T),
    ('k05-oturuyor-yok', RJ, "  if (kapanmis[kapanmis.length - 1]?.openTime !== beklenen) throw kutuDegisti('OTURUYOR', beklenen)\n", '', T),
    ('k06-kapanis-yok', RJ, "  if (k.kutuSonMumMs !== beklenen) throw kutuDegisti('KAPANIS', beklenen)\n", '', T),
    ('k07-ileri-mum-kesilmez', RJ, '  const kapanmis = k.baglam.mumlar.filter((m) => m.openTime <= beklenen)\n', '  const kapanmis = k.baglam.mumlar\n', T),
    ('k08-nk-arti-bir-yok', RJ, '    const mumlar = r.data.baglam.mumlar.slice(-(s.NK + 1))\n', '    const mumlar = r.data.baglam.mumlar.slice(-s.NK)\n', T),
    ('k09-tekrar-yeni-okuma', RJ, '    if (onceki.okumalar.some((z) => z.id === k.id)) return { durum: tur.durum, dolumlar: [], durumVerisi: onceki }\n', '', T),
    # pencere + KARAR 140 + tur sonu
    ('p01-void-tum-acik', RJ, '    if (!rejimAcikMi(z) || g < z.winStart || g >= z.winEnd) continue\n    degisti = true\n    z.st = \'void\'', "    if (!rejimAcikMi(z)) continue\n    degisti = true\n    z.st = 'void'", T),
    ('p02-void-tur-kapandi', RJ, "  return okumalar.some((z) => z.st === 'void') ? 'VOID' : 'KAPANDI'", "  return 'KAPANDI'", T),
    ('p03-tur-erken-biter', RJ, '  if (okumalar.length < s.MAXO || okumalar.some(rejimAcikMi)) return null\n', '  if (okumalar.some(rejimAcikMi)) return null\n', T),
    ('p04-sefer-void-bitmez', RJ, '  seferTamamMi: (turlar) => turlar.length > 0 && turlar.every((t) => TERMINAL_TUR_DURUMLARI.has(t.durum)),\n', '', T),
    ('p05-kismi-void-sirasiz', RJ, '      if (g !== tur.sonIslenenMumMs + s.IVMS) return null\n', '', T),
    # kayıt: görünür durum · önizleme · karne · zil · uç
    ('g01-konum-sonuclanmista', KY, "      konum: rejimAcikMi(z) && c && bekliyor !== 'KAYIT_BEKLENIYOR' ? rejimKonumu(z, c.fiyat) : null,", "      konum: c && bekliyor !== 'KAYIT_BEKLENIYOR' ? rejimKonumu(z, c.fiyat) : null,", T),
    ('g02-trendust-katsiz', KY, 'trendUst: z.ust + sb.AWAY * z.atr,', 'trendUst: z.ust,', T),
    ('g03-sayac-mixed-puanlar', KY, 'puanlanan: zs.filter(rejimPuanlandiMi).length,', "puanlanan: zs.filter((z) => z.st !== 'run' && z.st !== 'void').length,", T),
    ('g04-puanlaniyor-yok', KY, "    else if (acik.some((z) => z.winEnd <= c.zamanMs)) bekliyor = 'PUANLANIYOR';\n", '', T),
    ('g05-kayit-bekleniyor-yok', KY, "    if (sonKapanmis - islenen >= 2 * sb.IVMS && acik.some", "    if (sonKapanmis - islenen >= 200 * sb.IVMS && acik.some", T),
    ('g06-baslangic-1h-bolmesiz', KY, "  const baslangic = (ms: number) => ({ '15m': Math.floor(ms / sb.IVMS) * sb.IVMS, '1h': Math.floor(ms / sb.IVMS1) * sb.IVMS1 });\n  return RejimGorunurDurumSemasi", "  const baslangic = (ms: number) => ({ '15m': ms, '1h': ms });\n  return RejimGorunurDurumSemasi", T),
    ('o01-onizleme-offline-yok', KY, "  const neden = !canli || !gecerli ? 'OFFLINE' : kapi!.neden;", "  const neden = !gecerli ? 'OFFLINE' : kapi!.neden;", T),
    ('o02-onizleme-kapisiz', KY, '  const kapi = gecerli ? rejimKapisi(sb, okumalari(acikTur?.durumVerisi), gecerli) : null;', '  const kapi = gecerli ? rejimKapisi(sb, [], gecerli) : null;', T),
    ('o03-kapanis-gecikmesiz', KY, 'sonrakiKapanisMs: Math.floor(b.simdiMs / sb.IVMS) * sb.IVMS + sb.IVMS + MUM_GECIKME_MS,', 'sonrakiKapanisMs: Math.floor(b.simdiMs / sb.IVMS) * sb.IVMS + sb.IVMS,', T),
    ('o04-sizinti', SM, "    kutu: z.object({ ust: fiyat, alt: fiyat, ilkMumMs: ms, sonMumMs: ms, baslangic: RejimBaslangicSemasi }).strict().nullable(),", "    kutu: z.object({ ust: fiyat, alt: fiyat, ilkMumMs: ms, sonMumMs: ms, baslangic: RejimBaslangicSemasi, yukseklik: z.number().optional() }).strict().nullable(),", TK),
    ('u01-karar-oncesi-yok', KY, '  kararOncesiMumlar: true,\n  /**\n   * Oyuncu TREND/YATAY', '  /**\n   * Oyuncu TREND/YATAY', TD + TK),
    ('u02-yeni-tur-hep', KY, "    if (son && !TERMINAL_TUR_DURUMLARI.has(son.durum)) return { eylem: 'karar', turId: son.id, karar };\n    return { eylem: 'ac', karar, idemKey: `rejim:", "    return { eylem: 'ac', karar, idemKey: `rejim:", TD),
    ('u03-nk-arti-bir-cekmez', KY, '    const mumlar = await mumlarYaDaKapali(b, sb.SYM, sb.IV, sb.NK + 1);', '    const mumlar = await mumlarYaDaKapali(b, sb.SYM, sb.IV, sb.NK);', TD),
    ('u04-karar-gorunur-tam', KY, '  kararGorunur: (k) => ({ rejim: k.rejim }),\n  /** (g)', '  /** (g)', T),
    ('c01-karne-tur-ic-durumsuz', TS, '        ...icDurum(x.sonucJson),\n', '', TD),
    ('c02-hazir-erken', RJ, '  const hazir = t.length >= s.MAXO\n', '  const hazir = t.length >= 1\n', T),
    ('c03-kararsiz-puanlananlardan', RJ, "kararsiz: zs.filter((z) => z.st === 'mixed').length }", "kararsiz: t.filter((z) => z.st === 'mixed').length }", T),
    ('c04-dal-sirasi', RJ, "  if (N.length && W.length) return { ...taban, ...bos, dal: 'dar'", "  if (false) return { ...taban, ...bos, dal: 'dar'", T),
    ('c05-cumle-sahte-ondaliksiz', SC, "satir('sahteYatay', { fakeIn: d('sayi', r.fakeIn, 1) })", "satir('sahteYatay', { fakeIn: sayi(r.fakeIn) })", T),
    ('c06-cumle-dal-eksik', SC, "satir('yanal', { c: sayi(r.c), d: sayi(r.d) })]", "]", T),
    ('z01-zil-yok', KY, "      .sort((a, b) => (a.resT ?? 0) - (b.resT ?? 0) || a.n - b.n)\n", "      .filter(() => false)\n", T),
    ('z02-zil-dogru-yanlis-tek', KY, "`train:p09.olay.${z.st}.${rejimDogruMu(z) ? 'dogru' : 'yanlis'}`", "`train:p09.olay.${z.st}.dogru`", T),
    ('z03-zil-tekrar', KY, "  return sonraki.filter((z) => z.st !== 'run' && (eski.get(z.id) ?? 'run') !== z.st);", "  return sonraki.filter((z) => z.st !== 'run');", T),
    # kart (S-P09-1) + hata kodu
    ('b01-kart-okumasiz', KY, "  kartOkuma: (s) => ({ sayi: tamsayi(s, 'MAXO'), pencereSaat: (tamsayi(s, 'WIN') * tamsayi(s, 'IVMS')) / 3_600_000 }),\n  gorunurDurum: (s, tur, canli) => rejimGorunurDurum", '  gorunurDurum: (s, tur, canli) => rejimGorunurDurum', TD + TK),
    ('b02-home-okumasiz', IL, '    okuma: kartOkumasi(trainKalipKaydi().find((k) => k.id === d.kalip), d.sabitler),\n', '    okuma: null,\n', TD + TK),
    ('b03-sure-okumayla-dolu', TS, '      sure: tanim.hedefTur === null || yayma !== null || turSuresi !== null || okuma !== null ? null', '      sure: tanim.hedefTur === null || yayma !== null || turSuresi !== null ? null', TD + TK),
    ('b04-kart-saat-kesirli', KY, "  if (!Number.isInteger(o.sayi) || o.sayi < 1 || !Number.isInteger(o.pencereSaat) || o.pencereSaat < 1) throw", "  if (!Number.isInteger(o.sayi) || o.sayi < 1) throw", TK),
    ('u05-tur-ucu-acik', KY, "  istemciKarari: () => {\n    throw gecersiz('Reads lock through the campaign round endpoint');\n  },\n", '', TD),
    ('u06-sunucu-kurdu-suzulur', TS, "    const karar = ayar.oyuncu && !ayar.icKarar && kalip.istemciKarari ?", "    const karar = ayar.oyuncu && kalip.istemciKarari ?", TD),
    ('h01-box-changed-400', KA, '  BOX_CHANGED: 409,', '  BOX_CHANGED: 400,', TD + TK),
    # kilit reddi gövdesi (553: SPACE `details.kalanMum` iOS çoğul cümlesi) — kalıp · merkez katman · sözleşme
    ('m01-space-kalanmumsuz', RJ, '{ kalanMum: k.kalanMum, sonrakiKilitMs: k.sonrakiKilitMs }', '{ sonrakiKilitMs: k.sonrakiKilitMs }', T),
    ('m02-space-ansiz', RJ, '{ kalanMum: k.kalanMum, sonrakiKilitMs: k.sonrakiKilitMs }', '{ kalanMum: k.kalanMum }', T),
    ('m03-govde-ayrintisiz', KA, '    super(TRAIN_HATA_HTTP[kod], mesaj, ayrinti, kod, { istemciyeAcik: true })', '    super(TRAIN_HATA_HTTP[kod], mesaj, ayrinti, kod)', TD),
    ('m04-sema-kalanmum-istege', SM, "z.literal('SPACE'), kalanMum: z.number().int().min(1), sonrakiKilitMs: ms })", "z.literal('SPACE'), kalanMum: z.number().int().min(1).optional(), sonrakiKilitMs: ms })", T),
    ('m05-sema-sifir-mum', SM, "z.literal('SPACE'), kalanMum: z.number().int().min(1),", "z.literal('SPACE'), kalanMum: z.number().int().min(0),", T),
    ('m06-sema-sayi-sizar', SM, "  z.object({ neden: z.enum(['MAXO', 'TUR_DOLU', 'HAZIR_DEGIL']) }).strict(),", "  z.object({ neden: z.enum(['MAXO', 'TUR_DOLU', 'HAZIR_DEGIL']) }).passthrough(),", T),
    # serbest yuva (I-P09a iniş D1, pilot «x OF 3 FREE»): turdaki bütün okumalar · TUR_DOLU'da 0 · sözleşme zorunlu
    ('s01-serbest-acik-okumadan', KY, 'serbest: Math.max(0, sb.MAXO - zs.length) }', 'serbest: Math.max(0, sb.MAXO - acik.length) }', T),
    ('s02-serbest-dolu-bir', KY, 'serbest: Math.max(0, sb.MAXO - zs.length) }', 'serbest: Math.max(1, sb.MAXO - zs.length) }', T),
    ('s03-serbest-puanlanandan', KY, 'serbest: Math.max(0, sb.MAXO - zs.length) }', 'serbest: Math.max(0, sb.MAXO - zs.filter(rejimPuanlandiMi).length) }', T),
    ('s04-sema-serbest-istege', SM, 'dogru: z.number().int().min(0), serbest: z.number().int().min(0) }).strict(),', 'dogru: z.number().int().min(0), serbest: z.number().int().min(0).optional() }).strict(),', T),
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
