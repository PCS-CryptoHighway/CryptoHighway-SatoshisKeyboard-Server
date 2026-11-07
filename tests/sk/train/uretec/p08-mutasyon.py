"""P08-perp mutasyonu (KARAR 40/41/39): her mutant tek çapa, ürün dosyasına uygulanır, P08 süitleri koşar, dosya geri yüklenir.
Kullanım (repo kökünden; önce `uptime`, kendi Redis'in + test DB'n açık):
  SK_TEST_DB=cryptohighway_sk_p08perp_test SK_TEST_REDIS=redis://127.0.0.1:6429/0 python3 tests/sk/train/uretec/p08-mutasyon.py
Ortam: SK_ENV_DOSYASI (varsayılan ../Server/.env.test), SK_TEST_DB, SK_TEST_REDIS (ortam.sh).
Sayılır: mutant DERLENİR (önce `tsc --noEmit`) ve en az bir iddia düşer (KIRMIZI). Derlenmeyen mutant sayılmaz (ayrı satır)."""
import hashlib, os, re, subprocess

BURA = os.path.dirname(os.path.abspath(__file__))
KOK = os.path.abspath(os.path.join(BURA, '..', '..', '..', '..'))
ENV = os.environ.get('SK_ENV_DOSYASI', '../Server/.env.test')
TESTLER = ['tests/sk/sk-train-kalip-p08.test.ts', 'tests/sk/sk-train-p08-perp.test.ts', 'tests/sk/sk-train-k.test.ts']
K = 'src/features/sk-train/kalip/tasfiye.ts'
P = 'src/features/sk-train/perp.kaynak.ts'
T = 'src/features/sk-train/tur.service.ts'
H = 'src/features/sk-train/mum.service.ts'
R = 'src/features/sk-train/kalip.kayit.ts'
MUT = [
 ('M1 funding yönü ters (long alır)', K, "const etkiP1x = isaretliP1x(d.yon === 'long' ? -tutar : tutar)", "const etkiP1x = isaretliP1x(d.yon === 'long' ? tutar : -tutar)"),
 ('M2 funding bakiyeyi atlayıp teminattan', K, "const teminattanP1x = etkiP1x < 0 ? Math.max(0, -etkiP1x - Math.max(0, serbestP1x(d))) : 0", "const teminattanP1x = etkiP1x < 0 ? Math.max(0, -etkiP1x) : 0"),
 ('M3 teminattan düşünce çizgi kaymaz', K, "  d.tasfiye = tasfiyeFiyatiTeminatla(d.yon, d.giris, d.adet, Math.max(0, d.teminat), sayiSabiti(sabitler, 'MMR'))\n", "  d.tasfiye = d.tasfiye + 0 * sayiSabiti(sabitler, 'MMR')\n"),
 ('M4 funding net\'e girmez', K, "- d.acilisUcretiP1x + d.fundingNetP1x\n", "- d.acilisUcretiP1x\n"),
 ('M5 funding kayıt markı yerine giriş fiyatı', K, "const tutar = d.adet * o.markPrice * o.oran", "const tutar = d.adet * d.giris * o.oran"),
 ('M6 tetik son işlem (canlı mark değil)', K, "    if (cizgiyeDegdi(d.yon, d.tasfiye, mark.fiyat)) {\n      return kapanisAdimi(", "    if (cizgiyeDegdi(d.yon, d.tasfiye, c.fiyat)) {\n      return kapanisAdimi("),
 ('M7 işlenmemiş dakikanın mark aralığı yok sayılır', K, "if (ar && ar.mumlar.length > 0) {", "if (ar && ar.mumlar.length > 99) {"),
 ('M8 oyuncu kapanışı mark fiyatından', K, "{ tasfiye: false, cikis: c.fiyat, zamanMs: c.zamanMs, kaynak: c.kaynak }", "{ tasfiye: false, cikis: mark.fiyat, zamanMs: c.zamanMs, kaynak: c.kaynak }"),
 ('M9 açılış mesafesi giriş fiyatından', K, "const acilisMesafesi = mesafe(yon, c.mark.fiyat, tasfiye, atr)", "const acilisMesafesi = mesafe(yon, E, tasfiye, atr)"),
 ('M10 spot/kimliksiz fiyat kabul', K, "if (!canli.kaynak || !canliAcilisMi(canli.kaynak) || !canli.mark", "if (!canli.mark"),
 ('M11 BITTI hiç yok', K, "ogrenildiMi(d) ? 'BITTI' as const : undefined", "false ? 'BITTI' as const : undefined"),
 ('M12 BITTI kaldıraç şartsız', K, "return canliAcilisMi(d.acilisKaynagi) && d.kaldiracDegisimleri.some((k) => k.onceki !== k.sonraki)", "return canliAcilisMi(d.acilisKaynagi) && d.kaldiracDegisimleri.length >= 0"),
 ('M13 funding bekliyorken karar geçer', K, "if (d.sonrakiFundingMs <= c.zamanMs) throw", "if (d.sonrakiFundingMs <= c.zamanMs - 1e15) throw"),
 ('M14 serbest bakiye funding\'i saymaz', K, "return d.seferBakiyeP1x - d.acilisUcretiP1x + d.fundingNetP1x - dolardanP1x(d.teminat)", "return d.seferBakiyeP1x - d.acilisUcretiP1x - dolardanP1x(d.teminat)"),
 ('M15 kayan çizgi markı geçse de tasfiye yok', K, "if (d.teminat <= 0 || cizgiyeDegdi(d.yon, d.tasfiye, o.markPrice)) {", "if (d.teminat <= 0) {"),
 ('M16 funding anı denetimi yok', K, "if (o.anMs !== d.sonrakiFundingMs || o.anMs < d.acilisMs) {", "if (o.anMs < 0) {"),
 ('M17 açılışta mark çizgi ötesi reddi yok', K, "if (cizgiyeDegdi(yon, tasfiye, c.mark.fiyat)) throw gecersiz('That leverage would liquidate you now'", "if (false && cizgiyeDegdi(yon, tasfiye, c.mark.fiyat)) throw gecersiz('That leverage would liquidate you now'"),
 ('M18 olay anı biten mumdan ÖNCE', P, "const ust = olayMs !== null ? Math.min(sonHazir, olayMs - DK) : sonHazir;", "const ust = olayMs !== null ? Math.min(sonHazir, olayMs - 2 * DK) : sonHazir;"),
 ('M19 kayıt yoksa sessizce geç', P, "return { girdi, eksikMs: null, fundingBekliyorMs: olayMs, eksikKaynak: 'fundingRate' };", "return { girdi, eksikMs: null, fundingBekliyorMs: null, eksikKaynak: 'fundingRate' };"),
 # X50: P08 mark mum ucu bütçe argümanı aldı; anlam aynı (mark mumu yerine son işlem mumu)
 ('M20 mark mumu yerine son işlem mumu', P, "markMumlari: binanceMumKaynagi(`${PERP_REST}/markPriceKlines`, {", "markMumlari: binanceMumKaynagi(`${PERP_REST}/klines`, {"),
 ('M21 bayat mark kabul', T, "if (!canliTazeMi(c, simdi, this.o.tazeMs) || !canliTazeMi(m, simdi, this.o.tazeMs)) {", "if (!canliTazeMi(c, simdi, this.o.tazeMs) || !m) {"),
 ('M22 karar öncesi funding döngüsü tek adım', T, "      if (g.girdi.length === 0 || !g.girdi.some((x) => (x as { olay?: unknown }).olay === 'funding')) return;\n", "      return;\n"),
 # X48: çapa S-P15-M'de (c18a99b8) `baglamMumKaynagi`ye taşındı (önizleme + açılış bağlamı aynı yol); anlam aynı (P08 ATR bağlamı spot mumdan)
 ('M23 ATR bağlamı spot mumdan', T, "    if (piyasa === 'usdm-perp') return this.perp().markMumlari;\n", ""),
 ('M24 hat P08\'i genel (spot) yoldan yürütür', H, "      if (tur.piyasa === 'usdm-perp') {\n", "      if (tur.piyasa === ('-' as string)) {\n"),
 ('M25 saat başı +5 sn kontrolü yok', R, "    if (olusan && olusan.openTime !== kapanmis[kapanmis.length - 1]!.closeTime + 1) throw", "    if (olusan && olusan.openTime < 0) throw"),
 ('M26 P08 piyasası perp değil', R, "  piyasa: 'usdm-perp',\n  siradakiOlayMs", "  siradakiOlayMs"),
]

def jest():
    cmd = ['perl', '-e', 'alarm 900; exec @ARGV', 'npx', 'dotenv', '-e', ENV, '--', 'bash', os.path.join(BURA, 'ortam.sh'),
           'node', '--max-old-space-size=4096', './node_modules/jest/bin/jest.js', '--runInBand', *TESTLER]
    r = subprocess.run(cmd, cwd=KOK, capture_output=True, text=True, stdin=subprocess.DEVNULL)
    return r.returncode, r.stdout + r.stderr

def tsc():
    r = subprocess.run(['perl', '-e', 'alarm 600; exec @ARGV', 'node', '--max-old-space-size=4096', './node_modules/typescript/bin/tsc', '--noEmit', '-p', '.'],
                       cwd=KOK, capture_output=True, text=True, stdin=subprocess.DEVNULL)
    return r.returncode == 0

orijinal = {}
for _, f, _, _ in MUT:
    if f not in orijinal:
        orijinal[f] = open(os.path.join(KOK, f)).read()
h0 = {f: hashlib.sha256(s.encode()).hexdigest() for f, s in orijinal.items()}
rc0, out0 = jest()
m0 = re.search(r'Tests:\s+(.*)', out0)
print('M0 (dokunulmamış ağaç):', 'YEŞİL' if rc0 == 0 else 'KIRMIZI', m0.group(1) if m0 else '-', flush=True)
if rc0 != 0:
    raise SystemExit('M0 yeşil değil — mutasyon anlamsız, önce testi düzelt')
sonuc = []
try:
    for ad, f, a, b in MUT:
        yol = os.path.join(KOK, f)
        s = orijinal[f]
        if s.count(a) != 1:
            sonuc.append((ad, 'ÇAPA YOK (%d)' % s.count(a), '-')); print(ad, '→ ÇAPA YOK', s.count(a), flush=True); continue
        open(yol, 'w').write(s.replace(a, b))
        try:
            if not tsc():
                sonuc.append((ad, 'DERLENMEDİ', '-')); print(ad, '→ DERLENMEDİ (sayılmaz)', flush=True); continue
            rc, out = jest()
            m = re.search(r'Tests:\s+(.*)', out)
            # çok dosyalı koşu ✕ satırı basmaz: düşen test = "Tests: N failed"; düşen başlık = "● <süit> › <test>"
            dusen = [l.strip() for l in out.splitlines() if l.strip().startswith('● ') and ' › ' in l]
            durum = 'KIRMIZI' if rc != 0 and m and 'failed' in m.group(1) else ('YEŞİL (yaşadı)' if rc == 0 else 'BELİRSİZ rc=%d' % rc)
            sonuc.append((ad, durum, m.group(1) if m else '-'))
            print(ad, '→', durum, m.group(1) if m else '-', ('| ' + dusen[0][:110]) if dusen else '', flush=True)
        finally:
            open(yol, 'w').write(s)
finally:
    for f, s in orijinal.items():
        open(os.path.join(KOK, f), 'w').write(s)
for f, s in orijinal.items():
    assert hashlib.sha256(open(os.path.join(KOK, f)).read().encode()).hexdigest() == h0[f], f'{f} geri yüklenemedi'
olen = sum(1 for _, d, _ in sonuc if d == 'KIRMIZI')
sayilan = sum(1 for _, d, _ in sonuc if d in ('KIRMIZI', 'YEŞİL (yaşadı)'))
print(f'\nSONUÇ: {olen}/{sayilan} öldü (derlenmeyen/çapasız sayılmadı: {len(sonuc) - sayilan}); kaynaklar geri yüklendi (sha256 aynı)')
