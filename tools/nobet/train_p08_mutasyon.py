#!/usr/bin/env python3
"""S-P08 · tasfiye (P08) canlı görünür durum + önizleme (açılış/kaldıraç) + cümle/karne + kart bitişi + zil/push + önizleme sınırı — elle mutasyon:
her mutant tek tek uygulanır, hedef test koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/train_p08_mutasyon.py <Server kökü> [mutant-adı ...]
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
T = ['tests/sk/sk-train-p08-gorunur.test.ts']
T7 = ['tests/sk/sk-train-p07-gorunur.test.ts']
ZM = 'src/features/sk-train/zil.metni.ts'
IL = 'src/features/sk-train/ilerleme.service.ts'
TK = ['tests/sk/sk-train-k.test.ts']
TP = ['tests/sk/sk-train-kalip-p07.test.ts']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler) — (a) canlı görünür durum
    ('g01-bant-ters', KY, "m.atr < veriAtr ? 'amber' : 'veri'", "m.atr < veriAtr ? 'veri' : 'amber'", T),
    ('g02-mesafe-son-islemden', KY, 'const m = c ? mesafe(d.yon, c.mark, d.tasfiye, d.atr) : null;', 'const m = c ? mesafe(d.yon, c.islem, d.tasfiye, d.atr) : null;', T),
    ('g03-kz-marktan', KY, 'isaretliP1x(brutKz(d.yon, d.giris, d.adet, c.islem))', 'isaretliP1x(brutKz(d.yon, d.giris, d.adet, c.mark))', T),
    ('g04-kz-fundingsiz', KY, ' - cikisUcretiP1x! + d.fundingNetP1x : null,', ' - cikisUcretiP1x! : null,', T),
    ('g05-ucret-acilissiz', KY, 'ucretP1x: c ? d.acilisUcretiP1x + cikisUcretiP1x! : null,', 'ucretP1x: c ? cikisUcretiP1x! : null,', T),
    ('g06-bekliyor-son-islemden', KY, 'tasfiyeBekliyor: c ? cizgiyeDegdi(d.yon, d.tasfiye, c.mark) : null,', 'tasfiyeBekliyor: c ? cizgiyeDegdi(d.yon, d.tasfiye, c.islem) : null,', T),
    ('g07-kayit-canlisiz', KY, '  gorunurDurum: (s, tur, canli) => tasfiyeGorunurDurum(s, tur.durumVerisi as P08Durum, canli),\n  canliGorunur: true,\n', '  gorunurDurum: (s, tur, canli) => tasfiyeGorunurDurum(s, tur.durumVerisi as P08Durum, canli),\n', TK),
    ('g08-harita-spot', TS, "        if (kalip.piyasa === 'usdm-perp') {\n          out.set(t.id, await this.perpCanliPaylasimli(t.sembol, simdi));\n          continue;\n        }\n", '', TK),
    ('g09-uyari-esigi', KY, "    uyari: m?.atr == null ? null : m.atr < uyariAtr,", "    uyari: m?.atr == null ? null : m.atr < veriAtr,", T),
    # (b) önizleme
    ('o01-kaldirac-red-son-islem', KY, 'kaldiracDegisimiHesapla(s, d, q.data.kaldirac, canli ? canli.mark : null)', 'kaldiracDegisimiHesapla(s, d, q.data.kaldirac, canli ? canli.sonIslem : null)', T),
    ('o02-acilis-red-son-islem', KY, 'red: canli && tasfiye !== null ? cizgiyeDegdi(secim.yon, tasfiye, canli.mark) : null,', 'red: canli && tasfiye !== null ? cizgiyeDegdi(secim.yon, tasfiye, canli.sonIslem) : null,', T),
    ('o03-giris-marktan', KY, 'const E = canli?.sonIslem ?? null;', 'const E = canli?.mark ?? null;', T + TK),
    ('o04-bakiye-teminatsiz', KY, 'b.bakiyeP1x >= dolardanP1x(secim.teminat) + ucret', 'b.bakiyeP1x >= ucret', T),
    ('o05-varsayilan-kaldirac', KY, "kaldirac: tamsayi(s, 'KALDIRAC_VARSAYILAN')", "kaldirac: tamsayi(s, 'KALDIRAC_MAX')", T),
    ('o06-dogrulamasiz', KY, '  tasfiyeKalibi.dogrula(s, { ...secim, baglam: { bakiyeP1x: 0, atrMumlari: [], saatMumu: null } }); // aralık · teminat seçeneği → 400\n', '', T),
    ('o07-acikken-acilis-alani', KY, "    if (q.data.yon !== undefined || q.data.teminat !== undefined || q.data.kaldirac === undefined) {", "    if (q.data.kaldirac === undefined) {", T + TK),
    ('o08-atrsiz', KY, '    atr = mumlar ? wilderAtr(mumlar, tamsayi(s, \'ATR_N\')) : null;', '    atr = null;', T + TK),
    ('o09-perp-memosuz', TS, '    if (v && simdi - v.ms < PERP_ONIZLEME_MEMO_MS && simdi >= v.ms) return v.p;\n', '', TK),
    ('o10-onizleme-spot-mum', TS, '    const kaynak = perpMi ? this.perp().markMumlari : (this.o.mumlar ?? binanceMumKaynagi());', '    const kaynak = this.o.mumlar ?? binanceMumKaynagi();', TK),
    ('o11-onizleme-bakiyesiz', TS, 'sorgu, simdiMs: simdi, bakiyeP1x: Number(sefer.bakiyeP1x),', 'sorgu, simdiMs: simdi, bakiyeP1x: 0,', TK),
    ('o12-sema-dal-gevsek', SM, "      dal: z.literal('acilis'),", "      dal: z.string(),", T),
    # (c) cümle + karne
    ('c01-sure-hep', SC, "r.cikisKaynagi.startsWith('mark') ? satir('fiyatGectiSure'", "true ? satir('fiyatGectiSure'", T),
    ('c02-enyakin-acilis', SC, "satir('enYakin', { atr: atrDegeri(r.enYakinAtr) })", "satir('enYakin', { atr: atrDegeri(r.acilisMesafesi.atr) })", T),
    ('c03-atr-basamak', SC, 'd(\'kat\', a, a !== null && a >= 100 ? 0 : 1)', 'd(\'kat\', a, a !== null && a >= 1000 ? 0 : 1)', T),
    ('c04-kaldirac-satiri-yok', SC, "  if (r.kaldiracDegisti) out.push(satir('kaldiracDegisti'));\n", '', T),
    ('c05-uyari-satiri-yok', SC, "  if (r.erken) out.push(satir('uyaridanSonra'));\n", '', T),
    ('c06-karne-void-sayar', KY, '  const kapanan = g.turlar.filter(kapandi);\n  if (!kapanan.length) return null;\n  const sonuclar', "  const kapanan = g.turlar.filter((t) => t.durum !== 'ACIK' && t.sonuc !== null);\n  if (!kapanan.length) return null;\n  const sonuclar", T),
    ('c07-acikken-cumle', KY, 'cumle: acik ? null : tasfiyeCumleleri(son as unknown as TasfiyeCumleGirdisi),', 'cumle: tasfiyeCumleleri(son as unknown as TasfiyeCumleGirdisi),', T),
    ('c08-ogrenildi-canlisiz', KY, "ogrenildi: sonuclar.some((x) => x.kaldiracDegisti === true && canliAcilisMi(String(x.acilisKaynagi))),", "ogrenildi: sonuclar.some((x) => x.kaldiracDegisti === true),", T),
    ('c09-bakiye-tabansiz', KY, 'bakiyeP1x: g.baslangicP1x + netP1x,', 'bakiyeP1x: netP1x,', T),
    # (d) karar görünümü · (e) kart · §4 S6 zil/push · S4 sınır
    ('d01-karar-baglamli', KY, '  kararGorunur: (k) => ({ yon: k.yon, kaldirac: k.kaldirac, teminat: k.teminat }),\n', '', T + TK),
    ('b01-kart-bitissiz', KY, "  kartBitis: () => 'pozisyon',\n", '', T + TK),
    ('b02-home-bitissiz', IL, '    bitis: trainKalipKaydi().find((k) => k.id === d.kalip)?.kartBitis?.(d.sabitler) ?? null,\n', '    bitis: null,\n', TK),
    ('b03-dto-bitissiz', TS, '      bitis, // S-P08: koşulla biten sefer (KARAR 39)\n', '      bitis: null,\n', TK),
    ('z01-tasfiye-pushsuz', KY, "  turZiliAksiyon: (sonuc) => sonuc?.kapanis === 'tasfiye',\n", '', T + TK),
    ('z02-aksiyon-baglanmaz', TS, '        await this.o.bildir(turZilBildirimi(tur, s.dersId, aksiyon), an);', '        await this.o.bildir(turZilBildirimi(tur, s.dersId), an);', TK),
    ('z03-funding-zilsiz', KY, '  olayZilleri: (_s, onceki, sonraki) => tasfiyeOlayZilleri(onceki, sonraki),\n};', '};', TK),
    ('z04-para-metinsiz', ZM, "    case 'para': return typeof d.deger === 'number' ? isaretliSanalDolar(d.deger, dil) : null;\n", '', TK),
    ('z05-funding-hepsi', KY, '  return s.fundingSatirlari.slice(o.fundingSatirlari.length).map((f) => ({', '  return s.fundingSatirlari.map((f) => ({', T),
    # S-P08 d1: D1 GET /sefer perp memosu · Z1 409 nedeni
    ('d1a-harita-memosuz', TS, '          out.set(t.id, await this.perpCanliPaylasimli(t.sembol, simdi));', '          out.set(t.id, await this.perpCanliTaze(t.sembol, simdi, null).catch(() => null));', TK),
    ('z1a-settling-nedensiz', KY, "throw kapali('Hourly candle is settling', { neden: 'SAAT_OTURUYOR', sembol: sym, aralik });", "throw kapali('Hourly candle is settling', { sembol: sym, aralik });", T + TK),
    ('z1b-funding-nedensiz', 'src/features/sk-train/kalip/tasfiye.ts', "'Funding record is pending', { neden: 'FUNDING_BEKLIYOR', fundingMs: d.sonrakiFundingMs })", "'Funding record is pending', { fundingMs: d.sonrakiFundingMs })", T),
    ('z1c-perp-yolu-nedensiz', TS, "'Funding record is pending', { neden: 'FUNDING_BEKLIYOR', fundingMs: g.fundingBekliyorMs });", "'Funding record is pending', { fundingMs: g.fundingBekliyorMs });", TK),
    ('r01-kalip-tavani-yok', RT, '    if (k !== undefined) tavan = Math.max(tavan, k + ONIZLEME_PAYI);\n', '', T7),
    ('r02-kaydirici-ritmi', KY, 'export const TASFIYE_ONIZLEME_SANIYEDE = 4;', 'export const TASFIYE_ONIZLEME_SANIYEDE = 1;', T + T7),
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
