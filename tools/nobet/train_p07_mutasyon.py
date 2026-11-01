#!/usr/bin/env python3
"""S-P07 · likidite (P07) görünür durum + tahmin önizlemesi + cümle + dolum zili + hacim24 + önizleme sınırı — elle mutasyon:
her mutant tek tek uygulanır, hedef test koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/train_p07_mutasyon.py <Server kökü> [mutant-adı ...]
Öldü = hedef test kırmızı (tsc derleme hatası ayrıca sayılır: 'DERLENMEDİ', öldü sayılmaz)."""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
KY = 'src/features/sk-train/kalip.kayit.ts'
LK = 'src/features/sk-train/kalip/likidite.ts'
SC = 'src/features/sk-train/sonuc.cumlesi.ts'
SM = 'src/features/sk-train/train.schema.ts'
RT = 'src/features/sk-train/train.route.ts'
HC = 'src/features/sk-train/hacim24.ts'
TS = 'src/features/sk-train/tur.service.ts'
T = ['tests/sk/sk-train-p07-gorunur.test.ts']
TK = ['tests/sk/sk-train-k.test.ts']
TP = ['tests/sk/sk-train-kalip-p07.test.ts']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler) — (a) görünür durum
    ('g01-sira-grup', KY, '    sira: dv.sira,\n', '    sira: dv.semboller,\n', T),
    ('g02-tahmin-anahtar-sirasi', KY, 'tahminler: t ? Object.fromEntries(dv.sira.map((sym) => [sym, t[sym]])) : null,', 'tahminler: t ?? null,', T),
    ('g03-dolum-ani-kilit', KY, 'dolumEnErkenMs: dv.kilitMs === undefined ? null : dv.kilitMs + ls.kilitMs,', 'dolumEnErkenMs: dv.kilitMs ?? null,', T),
    ('g04-merdiven-eksik', KY, '    merdiven: ls.merdiven,\n', '    merdiven: ls.merdiven.slice(1),\n', T),
    ('g05-tur-sembol-grup', LK, "sembol: karar.sira.join(','),", "sembol: semboller.join(','),", T + TP),
    ('g06-kayit-gorunursuz', KY, '  gorunurDurum: (s, tur) => likiditeGorunurDurum(s, tur.durumVerisi as LikiditeDurumu),\n', '', TK),
    ('g07-sema-gevsek', SM, "    merdiven: z.array(z.number().finite().positive()).min(1),\n  })\n  .strict();\nexport type LikiditeGorunurDurum", "    merdiven: z.array(z.number().finite().positive()).min(1),\n  })\n  .strip();\nexport type LikiditeGorunurDurum", T),
    # (b) tahmin önizlemesi
    ('o01-onizleme-grup-sirasi', KY, '    dv.sira.map(async (sembol) => {', '    dv.semboller.map(async (sembol) => {', T + TK),
    ('o02-eski-defter', KY, '{ enErkenMs: b.simdiMs - yenilemeMs }', '{}', T),
    ('o03-dolum-derinligi', KY, 'derinlik(sembol, ls.secimLimit, {', 'derinlik(sembol, ls.dolumLimit, {', T + TK),
    ('o04-bos-defter', KY, "      if (!d.bids.length || !d.asks.length) return { sembol, defter: null, defterYok: 'BOS' as const, hacim };\n", '', T),
    ('o05-kilitli-turda-onizleme', KY, "if (!tur || tur.durum !== 'BEKLIYOR' || dv?.asama !== 'tahmin')", "if (!tur || dv?.asama !== 'tahmin')", T),
    ('o06-hacim-omru', KY, 'hacim24(sembol, hacimMs)', 'hacim24(sembol, yenilemeMs)', T + TK),
    # o07 (uç %10 hariç: `d >= 10`) EŞDEĞER: (1 − p ÷ orta) × 100 kayan noktada tam 10'a düşmez (0,9 → 9,999…98, komşusu
    # 10,000…09; 2 M rastgele defter denendi) → listeden çıktı, uç kuralı merdiven kesimi testinde (9,999… dahil).
    ('o08-merdiven-tavansiz', KY, '    if (cum > LIKIDITE_MERDIVEN_OLCEGI.yMaxUsd) break;\n', '', T),
    ('o09-cizgi-dikey-once', KY, '    cizgi.push({ x, y: merdivenY(cum) });\n    cum += p * q;\n', '    cum += p * q;\n    cizgi.push({ x, y: merdivenY(cum) });\n', T),
    ('o10-tutar-cizgisi', KY, 'tutarY: merdivenY(ls.tutar),', 'tutarY: merdivenY(ls.tutar * 2),', T),
    ('o11-sorgu-kabul', KY, "  if (Object.keys(b.sorgu).length) throw gecersiz('query: none', { alanlar: Object.keys(b.sorgu) });\n", '', T),
    ('o12-makas-oran', KY, 'makasYuzde: (satis / alis - 1) * 100,', 'makasYuzde: (satis / alis - 1),', T),
    ('o13-log-taban', KY, 'Math.log10(Math.max(d, a))', 'Math.log10(Math.max(d, a / 10))', T),
    # S-P07 d1
    ('d01-karar-grup-sirasi', KY, '  kararGorunur: (k) => ({ sira: k.sira }),\n', '', TK),
    ('d02-karar-temizlenmez', TS, 'return { ...t, kararJson: karar, sonucJson:', 'return { ...t, sonucJson:', TK),
    ('d03-bozuk-defter', KY, "      if (defterBiciminiDenetle(d)) return { sembol, defter: null, defterYok: 'BOZUK' as const, hacim };\n", '', T),
    # S-P07 B3: açık bağlantı ajanı
    ('b01-derinlik-ajansiz', 'src/features/sk-train/derinlik.ts', '        httpsAgent: BINANCE_AJANI, // S-P07 B3: açık bağlantı (yeni TLS ≈ 2,3 sn)\n', '', TP),
    ('b02-hacim-ajansiz', HC, '        httpsAgent: BINANCE_AJANI, // S-P07 B3: açık bağlantı (yeni TLS ≈ 2,3 sn)\n', '', T),
    ('b03-keepalive-kapali', 'src/features/sk-train/binance.ajani.ts', 'new https.Agent({ keepAlive: true,', 'new https.Agent({ keepAlive: false,', T),
    ('b04-soket-omru-kisa', 'src/features/sk-train/binance.ajani.ts', 'export const BINANCE_SOKET_OMRU_MS = 60_000', 'export const BINANCE_SOKET_OMRU_MS = 5_000', T),
    # P07 kapanış K1: kart süresi `turSuresi`
    ('k1a-kanca-yok', KY, '  kartTurSuresi: () => ({ yaklasikDk: LIKIDITE_KART_TUR_DK }),\n', '', TK),
    ('k1b-dakika', KY, 'export const LIKIDITE_KART_TUR_DK = 1;', 'export const LIKIDITE_KART_TUR_DK = 2;', TK),
    ('k1c-sure-sizar', TS, ' || turSuresi !== null ? null', ' ? null', TK),
    ('k1d-dto-alansiz', TS, '      turSuresi, // P07 K1: tur başına kalıpta süre burada\n', '      turSuresi: null,\n', TK),
    ('k1e-home-sure-sizar', 'src/features/sk-train/ilerleme.service.ts', ' || k.kartYayma || k.kartTurSuresi ? null', ' || k.kartYayma ? null', TK),
    ('k1f-home-alansiz', 'src/features/sk-train/ilerleme.service.ts', '    turSuresi: trainKalipKaydi().find((k) => k.id === d.kalip)?.kartTurSuresi?.(d.sabitler) ?? null,\n', '    turSuresi: null,\n', TK),
    ('k1g-sema-alansiz', SM, '    turSuresi: z.object({ yaklasikDk: z.number().int().min(1) }).strict().nullable(),\n', '', ['tests/sk/sk-train-tur.test.ts']),
    ('o14-acik-tur-durumsuz', TS, 'durumVerisi: motorOku(t.sonucJson).durumVerisi } : null;', 'durumVerisi: null } : null;', TK),
    # (c) cümle
    ('c01-defter-bitti-isareti', SC, "  return out ? { ...v, sinir: '≥' } : v;", '  return v;', T),
    ('c02-taban-alti', SC, '  if (slip < taban) return', '  if (slip < 0) return', T),
    ('c03-kayma-basamak', SC, 'slip < 0.01 ? 4 : slip < 0.1 ? 3 : 2', 'slip < 0.01 ? 4 : 2', T),
    ('c04-tahmin-basamak', SC, 'g < 0.01 ? 3 : g < 0.1 ? 2 : g < 1 ? 1 : 0', 'g < 0.01 ? 3 : g < 0.1 ? 2 : 1', T),
    ('c05-carpan-basamak', SC, "d('carpan', v, v >= 10 ? 0 : 1)", "d('carpan', v, v >= 100 ? 0 : 1)", T),
    ('c06-kat-alt-sinir', SC, "satir('kaymaAz-3', { kat: carpanDegeri(c.kat, c.katAltSinir) })", "satir('kaymaAz-3', { kat: carpanDegeri(c.kat, false) })", T),
    ('c07-oran-alt-sinir', SC, 'carpanDegeri(c.oran, c.kalinKipirdamadi)', 'carpanDegeri(c.oran, false)', T),
    ('c08-kalin-hep', SC, '  if (c.kalinAyri) {', '  if (true) {', T),
    ('c09-kalin-bitti-isareti', SC, 'kaymaDegeri(kalin.slip, false, kaymaTaban)', 'kaymaDegeri(kalin.slip, kalin.out, kaymaTaban)', T),
    ('c10-cikis-kotu', SC, 'cikis: tutar(kalin.toplamP1x)', 'cikis: tutar(kotu.toplamP1x)', T),
    ('c11-ucret-toplam', SC, 'ucret: tutar(kalin.ucretP1x)', 'ucret: tutar(kalin.toplamP1x)', T),
    ('c12-toplam-kalin', SC, 'toplam: tutar(kotu.toplamP1x)', 'toplam: tutar(kalin.toplamP1x)', T),
    ('c13-ince-kalin', SC, 'ince: metinDegeri(ince.sym)', 'ince: metinDegeri(kalin.sym)', T),
    ('c14-ucret-dahil-yok', SC, "      satir('kaymaFazla-4'),\n", '', T),
    ('c15-sema-sinirsiz', SM, '          sinir: z.enum(CUMLE_SINIRLARI).optional(),\n', '', T),
    ('k01-surerken-cumle', KY, '  if (turlar.some((t) => !TERMINAL_TUR_DURUMLARI.has(t.durum))) return null;\n', '', T),
    ('k02-ilk-kapanan', KY, '[...turlar].reverse().find(kapandi)', 'turlar.find(kapandi)', T),
    ('k03-karne-cumlesiz', KY, '      cumle: likiditeKarneCumlesi(s, g.turlar),\n', '      cumle: null,\n', TK),
    # S7 dolum zili
    ('z01-void-zil', KY, "const d = s?.asama === 'bitti' ? s.dolum : undefined;", 'const d = s?.dolum;', T),
    ('z02-zil-ani-kilit', KY, '      anMs: d.ms,\n', '      anMs: s!.kilitMs,\n', T),
    ('z03-puansiz-durum', LK, 'durumVerisi: { ...bitti, dolum: { ms: sonuc.dolumMs, puan: sonuc.puan, puanTavani: sonuc.puanTavani } },', 'durumVerisi: bitti,', T + TK),
    ('z04-kayit-zilsiz', KY, '  olayZilleri: (_s, onceki, sonraki) => likiditeOlayZilleri(onceki, sonraki),\n', '', TK),
    # §4 S1 önizleme sınırı
    ('r01-paysiz', RT, 'Math.ceil(60_000 / ritim) + ONIZLEME_PAYI', 'Math.ceil(60_000 / ritim)', T),
    ('r02-tabansiz', RT, '  let tavan = ONIZLEME_DAKIKA_SINIRI;\n', '  let tavan = 0;\n', T),
    # hacim24.ts
    ('h01-agirlik', HC, 'export const HACIM24_AGIRLIGI = 2', 'export const HACIM24_AGIRLIGI = 1', T),
    ('h02-sembol-denetimsiz', HC, 'g.symbol !== sembol || ', '', T),
    ('h03-onbellek-omru', HC, '{ PX: omurMs }', '{ PX: 3000 }', T),
    ('h04-retry-after-sn', HC, 'alindiMs + sn * 1000', 'alindiMs + sn', T),
    ('h05-onbelleksiz', HC, '    if (tutulan) return', '    if (tutulan && Date.now() < 0) return', T),
    ('h06-429-sembol-yok', HC, '    if (cevap.status === 429 || cevap.status === 418) {', '    if (cevap.status === 418) {', T),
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
