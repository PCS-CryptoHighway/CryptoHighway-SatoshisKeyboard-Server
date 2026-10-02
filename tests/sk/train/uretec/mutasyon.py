"""TS-2a kalıp mutasyonu: her mutant tp-sl-tur.ts'e uygulanır, kalıp testi koşar, dosya geri yüklenir.
Kullanım (repo kökünden; önce `uptime` < 200, kendi Redis'in açık):
  python3 tests/sk/train/uretec/mutasyon.py
Ortam: SK_ENV_DOSYASI (varsayılan ../Server/.env.test), SK_TEST_DB, SK_TEST_REDIS (ortam.sh).
Sayılır: mutant DERLENİR ve en az bir iddia düşer (KIRMIZI). Derlenmeyen mutant sayılmaz."""
import hashlib, os, re, subprocess

BURA = os.path.dirname(os.path.abspath(__file__))
KOK = os.path.abspath(os.path.join(BURA, '..', '..', '..', '..'))
F = os.path.join(KOK, 'src/features/sk-train/kalip/tp-sl-tur.ts')
TEST = 'tests/sk/sk-train-kalip-p01p05.test.ts'
ENV = os.environ.get('SK_ENV_DOSYASI', '../Server/.env.test')
MUT = [
 ('M1 ücret kaldır (P01 kapanış)', "  const fee = FEE * o.qty * (o.entry + p)\n", "  const fee = 0 * o.qty * (o.entry + p)\n"),
 ('M2 kapanmamış mum ATR\'ye girer', ".filter((m) => m.closeTime < simdiMs).slice(-TP_SL_ATR_GECMISI)", ".filter((m) => m.closeTime < simdiMs + 900_000).slice(-TP_SL_ATR_GECMISI)"),
 ('M3 aynı mumda iki seviye VOID değil', "    if (girisiKapsar || bitisiKapsar || (slDegdi && tpDegdi)) {", "    if (girisiKapsar || bitisiKapsar) {"),
 ('M4 girişi kapsayan mum tam sayılır', "    const girisiKapsar = m.openTime <= d.girisMs\n    const bitisiKapsar", "    const girisiKapsar = m.openTime < 0\n    const bitisiKapsar"),
 ('M5 mum açılış boşluğunda seviyeden dolum', "      if (tpOtesi(m.open)) { kat(m.open); return bitti('TP', m.open, m, 'acilis', m.openTime) }", "      if (tpOtesi(m.open)) { kat(m.open); return bitti('TP', d.tp, m, 'acilis', m.openTime) }"),
 ('M6 P05 karar penceresi denetimi yok', "    if (simdiMs - i.flagT >= sayiSabiti(s, 'FLAG_MS')) throw", "    if (simdiMs - i.flagT >= 10 * sayiSabiti(s, 'FLAG_MS')) throw"),
 ('M7 işaret turu oyuncu kararı sayılır', "    idemKey: `p05:${seferId}:${r.isaret.sembol}:${r.isaret.flagT}`, oyuncuKarari: false,", "    idemKey: `p05:${seferId}:${r.isaret.sembol}:${r.isaret.flagT}`, oyuncuKarari: true,"),
 ('M8 yeniden kurulma (armed) yok sayılır', "  if (!ust || !(ust.ratio >= TH) || !kurulum[ust.sembol]) return", "  if (!ust || !(ust.ratio >= TH)) return"),
 ('M9 Wilder yerine pilot SMA14', "    return wilderAtr(mumlar, n)\n", "    { const k = mumlar.slice(-(n + 1)); let t = 0; for (let i = 1; i < k.length; i++) t += Math.max(k[i]!.high - k[i]!.low, Math.abs(k[i]!.high - k[i - 1]!.close), Math.abs(k[i]!.low - k[i - 1]!.close)); return wilderAtr(mumlar, n) === null ? null : t / n }\n"),
 ('M10 başlangıca dönen fiyatla giriş kabul', "    if (i.dir * (p - i.origin) <= 0) throw new TrainHatasi('WINDOW_CLOSED'", "    if (i.dir * (p - i.origin) < -1e18) throw new TrainHatasi('WINDOW_CLOSED'"),
 ('M11 P05 hedef 1:1 değil (2:1)', "tp: p + i.dir * dist, sl: i.origin", "tp: p + i.dir * 2 * dist, sl: i.origin"),
 ('M12 kaçırılan işaret seriye sayılır (KAPANDI)', "      durum: 'KACIRILDI_GECERLI', dolumlar: [], durumVerisi: { ...d, zirve, yaklasik },", "      durum: 'KAPANDI', netP1x: 0, dolumlar: [], durumVerisi: { ...d, zirve, yaklasik },"),
 ('M13 işaretin ötesi eşikten (pilot :425)', "    const pastATR = Math.max(0, (d * (iz.decP - isaret.flagP)) / isaret.atr)\n", "    const pastATR = Math.max(0, stopATR - isaret.th)\n"),
 ('M14 örnek fiyatı yerine seviyeden dolum (kayma gizlenir)', "      if (slOtesi(p)) return bitti('SL', p, k, 'ornek', t)", "      if (slOtesi(p)) return bitti('SL', d.sl, k, 'ornek', t)"),
 ('M15 aynı ms\'de aggTrade sırası ters', "    if (ornekMi(a) && ornekMi(b)) return a.sira - b.sira", "    if (ornekMi(a) && ornekMi(b)) return b.sira - a.sira"),
 ('M16 canlı boşluk eşiği gevşer', "if (noktalar[i]! - noktalar[i - 1]! > esikMs)", "if (noktalar[i]! - noktalar[i - 1]! > esikMs * 100)"),
 ('M17 işlem kaydı sorusu hep hayır', "  if (d.faz === 'birak') return false\n  if (d.faz === 'isaret')", "  if (d.faz === 'birak' || m.openTime >= 0) return false\n  if (d.faz === 'isaret')"),
 ('M18 dolum kaynağı aggTrade kimliğini düşürür', "  return m.ornek === 'canli-1s' ? 'canli-1s' : `gecmis-aggTrades:${m.sira}`", "  return m.ornek === 'canli-1s' ? 'canli-1s' : 'gecmis-aggTrades'"),
]

def kos():
    cmd = ['perl', '-e', 'alarm 600; exec @ARGV', 'npx', 'dotenv', '-e', ENV, '--', 'bash', os.path.join(BURA, 'ortam.sh'),
           'node', '--max-old-space-size=4096', './node_modules/jest/bin/jest.js', TEST]
    r = subprocess.run(cmd, cwd=KOK, capture_output=True, text=True, stdin=subprocess.DEVNULL)
    return r.returncode, r.stdout + r.stderr

orig = open(F).read()
h0 = hashlib.sha256(orig.encode()).hexdigest()
rc0, out0 = kos()
m0 = re.search(r'Tests:\s+(.*)', out0)
print('M0 (dokunulmamış ağaç):', 'YEŞİL' if rc0 == 0 else 'KIRMIZI', m0.group(1) if m0 else '-', flush=True)
if rc0 != 0:
    raise SystemExit('M0 yeşil değil — mutasyon anlamsız, önce testi düzelt')
sonuc = []
try:
    for ad, a, b in MUT:
        if orig.count(a) != 1:
            sonuc.append((ad, 'ÇAPA YOK (%d)' % orig.count(a), '-')); print(ad, '→ ÇAPA YOK', flush=True); continue
        open(F, 'w').write(orig.replace(a, b))
        rc, out = kos()
        m = re.search(r'Tests:\s+(.*)', out)
        dusen = [l.strip() for l in out.splitlines() if l.strip().startswith('✕')]
        durum = 'DERLENMEDİ' if 'Test suite failed to run' in out else ('KIRMIZI' if rc != 0 and dusen else ('YEŞİL (yaşadı)' if rc == 0 else 'BELİRSİZ rc=%d' % rc))
        sonuc.append((ad, durum, m.group(1) if m else '-'))
        print(ad, '→', durum, m.group(1) if m else '-', flush=True)
finally:
    open(F, 'w').write(orig)
assert hashlib.sha256(open(F).read().encode()).hexdigest() == h0
rc, out = kos()
m = re.search(r'Tests:\s+(.*)', out)
kirmizi = sum(1 for x in sonuc if x[1] == 'KIRMIZI')
print('KONTROL (geri yüklenmiş ağaç):', 'YEŞİL' if rc == 0 else 'KIRMIZI', m.group(1) if m else '-')
print('SONUÇ: %d/%d kırmızı' % (kirmizi, len(MUT)))
