#!/usr/bin/env python3
"""S-P10-2 · ikili (P10) kalıbı + kayıt bağları + motor (kaçan seri, süre kapısı, seri günü) + cümle — elle mutasyon:
her mutant tek tek uygulanır, hedef test koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/train_p10_mutasyon.py <Server kökü> [mutant-adı ...]
Öldü = hedef test kırmızı (tsc derleme hatası ayrıca sayılır: 'DERLENMEDİ', öldü sayılmaz)."""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
IK = 'src/features/sk-train/kalip/ikili.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
SC = 'src/features/sk-train/sonuc.cumlesi.ts'
TS = 'src/features/sk-train/tur.service.ts'
MS = 'src/features/sk-train/mum.service.ts'
CF = 'src/features/sk-train/canli.fiyat.ts'
T = ['tests/sk/sk-train-kalip-p10.test.ts']
TD = ['tests/sk/sk-train-p10-db.test.ts']
TK = ['tests/sk/sk-train-k.test.ts']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler) — kural (pilot pearson · pencere · aligned · measure · bandOf)
    ('r01-pearson-sifir-varyans', IK, '  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null\n', '  return sxy / Math.sqrt(sxx * syy)\n', T),
    ('r02-bugunun-mumu-girer', IK, '  return mumlar.filter((m) => m.closeTime < pencereMs).slice(-s.NMAX)\n', '  return mumlar.filter((m) => m.openTime <= pencereMs).slice(-s.NMAX)\n', T),
    ('r03-son-acilis-denetimsiz', IK, '  if (seri[seri.length - 1]!.openTime !== pencereMs - s.IVMS) return false\n', '', T),
    ('r04-gun-araligi-denetimsiz', IK, '  for (let i = 1; i < seri.length; i++) if (seri[i]!.openTime - seri[i - 1]!.openTime !== s.IVMS) return false\n', '', T),
    ('r05-ort-uce-bolunur', IK, '  const ort = s.PENCERELER.reduce((t, n) => t + r[n]!, 0) / s.PENCERELER.length\n', '  const ort = s.PENCERELER.reduce((t, n) => t + r[n]!, 0) / 3\n', T),
    ('r06-sinir-birlikte', IK, "  return v > s.BAND ? 'BIRLIKTE' : v < -s.BAND ? 'TERS' : 'GEVSEK'", "  return v >= s.BAND ? 'BIRLIKTE' : v < -s.BAND ? 'TERS' : 'GEVSEK'", T),
    ('r07-tahmin-yuvarlamasiz', IK, 'Math.round(adim * s.STEP * 1e9) / 1e9', 'adim * s.STEP', T),
    ('r08-normal-islem-sirasi', IK, 'seri.map((m) => (m.close / seri[0]!.close) * 100)', 'seri.map((m) => (100 * m.close) / seri[0]!.close)', T),
    ('r09-sabit-seri-olculur', IK, "  return olcum ? { olcum, eksik: null } : { olcum: null, eksik: 'ikisi' }", "  return olcum ? { olcum, eksik: null } : { olcum: { r15: 0, r30: 0, r90: 0, r120: 0, ort: 0 }, eksik: null }", T),
    # kapılar (sözleşme §3 sırası)
    ('k01-b-listesi-yok', IK, "  if (!s.A_SYMS.includes(k.a) || !s.B_SYMS.includes(k.b)) return { tamam: false, neden: 'LISTE_DISI' }", "  if (!s.A_SYMS.includes(k.a)) return { tamam: false, neden: 'LISTE_DISI' }", T),
    ('k02-ayni-coin-yok', IK, "  if (k.a === k.b) return { tamam: false, neden: 'AYNI_COIN' }\n", '', T),
    ('k03-adim-ucu-red', IK, 'Math.abs(k.tahminAdim) > adimSiniri(s)', 'Math.abs(k.tahminAdim) >= adimSiniri(s)', T),
    ('k04-bekleyen-kapisi-yok', IK, "  if (bekleyenVar(tahminler)) return { tamam: false, neden: 'BEKLEYEN_VAR' }\n", '', T + TD),
    ('k05-pencere-omru-8', IK, 'k.pencereMs < bugun - s.PENCERE_OMRU_GUN * s.IVMS', 'k.pencereMs < bugun - (s.PENCERE_OMRU_GUN + 1) * s.IVMS', T),
    ('k06-pencere-ileri-kabul', IK, 'k.pencereMs % s.IVMS !== 0 || k.pencereMs > bugun ||', 'k.pencereMs % s.IVMS !== 0 ||', T),
    ('k07-tur-dolu-yok', IK, "  if (olculenler(tahminler).length >= s.ROUND) return { tamam: false, neden: 'TUR_DOLU' }\n", '', T),
    ('k08-tekrar-yeni-tahmin', IK, '    if (tur.durumVerisi.tahminler.some((x) => x.id === k.id)) return { durum: tur.durum, dolumlar: [], durumVerisi: tur.durumVerisi }\n', '', T + TD),
    # kaçan seri
    ('d01-bosluk-sayilir', IK, 'canliMs: x.canliMs + (ara > 0 && ara <= 2 * s.DENEME_MS ? ara : 0),', 'canliMs: x.canliMs + (ara > 0 ? ara : 0),', T + TD),
    ('d02-tavan-veya', IK, 'if (y.deneme >= s.DENEME_TAVANI && y.canliMs >= s.TAVAN_MS)', 'if (y.deneme >= s.DENEME_TAVANI || y.canliMs >= s.TAVAN_MS)', T + TD),
    ('d03-deneme-hemen', IK, "  x.st === 'bekliyor' && simdiMs - x.sonDenemeMs >= s.DENEME_MS", "  x.st === 'bekliyor' && simdiMs - x.sonDenemeMs >= 0", T + TD),
    ('d04-void-tur-sayilir', IK, "  return olculenler(t).length >= s.ROUND && !bekleyenVar(t) ? 'KAPANDI' : null", "  return t.filter((x) => x.st !== 'bekliyor').length >= s.ROUND && !bekleyenVar(t) ? 'KAPANDI' : null", T),
    ('d05-seri-gunu-olcum-ani', IK, '  return o.length >= s.ROUND ? o[s.ROUND - 1]!.kilitMs : null', '  return o.length >= s.ROUND ? o[s.ROUND - 1]!.sonucMs : null', T + TD),
    # karne
    ('c01-esitlik-kazanir', IK, '    kazandi: isabet > tembel,', '    kazandi: isabet >= tembel,', T),
    ('c02-kisa-r30', IK, 'kisaUzaklik: ort((x) => Math.abs(x.olcum!.r15 - x.olcum!.ort)),', 'kisaUzaklik: ort((x) => Math.abs(x.olcum!.r30 - x.olcum!.ort)),', T),
    ('c03-tablo-ilk-olcum', IK, '    son.delete(`${x.a}·${x.b}`) // satır sırası = son ölçümün sırası\n    son.set(`${x.a}·${x.b}`, x)\n', '    if (!son.has(`${x.a}·${x.b}`)) son.set(`${x.a}·${x.b}`, x)\n', T),
    ('c04-cumle-tembelsiz', SC, "    satir('tembel', { lazy: sayi(r.lazy) }),\n", '', TD),
    # kayıt: önizleme · görünür durum · zil · uç
    ('o01-tek-seri-offline', KY, "  const neden = eksik === 'ikisi' ? 'OFFLINE'", "  const neden = eksik !== null ? 'OFFLINE'", TD),
    ('o02-onizleme-kapisiz', KY, '  const kapi = ikiliKapisi(sb, tahminleri(acikTur?.durumVerisi), { a, b: ikinci, pencereMs, tahminAdim: 0 }, b.simdiMs);', '  const kapi = ikiliKapisi(sb, [], { a, b: ikinci, pencereMs, tahminAdim: 0 }, b.simdiMs);', TD),
    ('u01-on-kapi-yok', KY, '    if (!onKapi.tamam) throw ikiliReddi(onKapi, sb, b.simdiMs);\n', '', TD),
    ('u02-mum-sayisi-sabit', KY, 'sb.NMAX + Math.max(0, (gunSiniriMs(sb, simdiMs) - pencereMs) / sb.IVMS)', 'sb.NMAX + sb.PENCERE_OMRU_GUN', TD),
    ('u03-karar-gorunur-tam', KY, '  kararGorunur: (k) => ({ a: k.a, b: k.b, tahmin: k.tahmin }),', '  kararGorunur: (k) => ({ ...k }),', TD),
    ('z01-anlik-olay', KY, '  if (!x.gecikmeli) return null;\n  const degerler = { p1: sayi(x.n), p2: metinDegeri(ciftAdi(x)) };', '  const degerler = { p1: sayi(x.n), p2: metinDegeri(ciftAdi(x)) };', TD),
    ('z02-hep-isabet', KY, "`train:p10.olay.olculdu.${tahminSonucu(sb, x).isabet ? 'isabet' : 'iska'}`", '`train:p10.olay.olculdu.isabet`', TD),
    ('z03-void-cift-adi', KY, "degerler: { ...degerler, p3: metinDegeri(eksikCoin(x)) } };", "degerler: { ...degerler, p3: metinDegeri(ciftAdi(x)) } };", TD),
    ('z04-zil-tekrar', KY, "      .filter((x) => x.gecikmeli && x.st !== 'bekliyor' && eski.get(x.id) === 'bekliyor')\n", "      .filter((x) => x.gecikmeli && x.st !== 'bekliyor')\n", T + TD),
    # motor: tarama · süre kapısı · seri günü
    ('m01-tarama-yok', MS, '        await this.servis.bekleyenTara(simdi);\n', '', TD),
    ('m02-sure-kapisi-yok', TS, "    return !kalip.sureYalnizYayinda || this.o.icerik().dersler.get(dersId)?.durum === 'yayinda';", '    return true;', TD),
    ('m03-karar-ani-ilk-kilit', TS, '      if (kararAniMs !== null) veri.kararAni = new Date(kararAniMs);\n', '', TD),
    ('m04-kanca-hep-bos', KY, '  async bekleyenleriDene(b) {\n', '  async bekleyenleriDene(b) {\n    if (b.simdiMs > 0) return null;\n', TD),
    # d1 (DENETIM-INIS-SP10-2): D1 envanteri · Z2 tavan/zaman aşımı/memo · Z3 süzgeç · Z4 sıra · Z5 koşullu yazım · Z6 tek zil
    ('d1a-rejim-sure-kapisi', KY, '  canliGorunur: true,\n  onizleme: rejimOnizlemesi,', '  canliGorunur: true,\n  sureYalnizYayinda: true,\n  onizleme: rejimOnizlemesi,', TK),
    ('d1b-rejim-karar-ani', KY, '  canliGorunur: true,\n  onizleme: rejimOnizlemesi,', '  canliGorunur: true,\n  turKararAni: () => null,\n  onizleme: rejimOnizlemesi,', TK),
    ('z2a-butce-yok', KY, '    if (!x || !b.butce.al()) return null;', '    if (!x) return null;', TD),
    ('z2b-zaman-asimi-yok', TS, 'memo.set(k, zamanAsimli(ham.getir(sembol, aralik, bas, limit), BEKLEYEN_ZAMAN_ASIMI_MS));', 'memo.set(k, ham.getir(sembol, aralik, bas, limit));', TD),
    ('z2c-memo-yok', TS, '        if (!memo.has(k)) memo.set(k,', '        memo.set(k,', TD),
    ('z3a-suzgec-yok', TS, 'array_contains: k.bekleyenSuzgeci.icerir', 'array_contains: []', TD),
    ('z4a-sira-sabit', IK, 'yeniTahmin(s, k.id, onceki.tahminler.length + 1, k,', 'yeniTahmin(s, k.id, 1, k,', T + TD),
    ('z5a-ic-durum-korumasiz', TS, "          if (JSON.stringify(m2.durumVerisi) !== x.okunan) return null; // arada yazım: koşul tutmadı, sonraki tik\n", '', TD),
    ('z5b-durum-korumasiz', TS, "          if (t2.durum !== 'ACIK') return null;\n          const m2 = motorOku(t2.sonucJson);\n          if (JSON.stringify(m2.durumVerisi) !== x.okunan)", "          const m2 = motorOku(t2.sonucJson);\n          if (JSON.stringify(m2.durumVerisi) !== x.okunan)", TD),
    ('z5c-tur-sonu-bekleyenle', IK, "  return olculenler(t).length >= s.ROUND && !bekleyenVar(t) ? 'KAPANDI' : null", "  return olculenler(t).length >= s.ROUND ? 'KAPANDI' : null", T),
    # KUYRUK K3 (önizleme canlı fiyatı, seyrek işlem) · K10 (karne isabet sayısı)
    ('k3a-yalniz-taze', KY, '    (b.sonIslem ?? b.canli)(ikiliSembol(a)).catch(() => null),\n    (b.sonIslem ?? b.canli)(ikiliSembol(ikinci)).catch(() => null),', '    b.canli(ikiliSembol(a)).catch(() => null),\n    b.canli(ikiliSembol(ikinci)).catch(() => null),', TD),
    ('k3b-baglanti-sorulmaz', CF, '  return digerleri.some((x) => canliTazeMi(x, simdiMs, tazeMs)) ? c : null;', '  return c;', TD),
    ('k3c-omur-yok', CF, '  if (!canliTazeMi(c, simdiMs, SON_ISLEM_OMRU_MS)) return null;', '  if (!c) return null;', TD),
    ('k3d-baglanti-gevsek', CF, '  return digerleri.some((x) => canliTazeMi(x, simdiMs, tazeMs)) ? c : null;', '  return digerleri.some((x) => canliTazeMi(x, simdiMs, tazeMs + 1)) ? c : null;', TD),
    ('k3e-omur-11dk', CF, 'export const SON_ISLEM_OMRU_MS = 10 * 60_000;', 'export const SON_ISLEM_OMRU_MS = 11 * 60_000;', TD),
    ('k3f-servis-baglamaz', TS, '      sonIslem: (sembol) => sonIslemFiyati(this.o.canli, sembol, simdi, this.o.tazeMs),\n', '', TD),
    ('k10a-isabet-olculen', KY, '        isabet,\n', '        isabet: olc.length,\n', TD),
    ('z6a-cift-zil', TS, '      !(olayZili > 0 && this.kalip(tur.kalip)?.olayTurZiliniKarsilar === true);', '      true;', TD),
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
