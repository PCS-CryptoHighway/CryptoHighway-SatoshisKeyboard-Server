#!/usr/bin/env python3
"""S-P18-2 (P18-PLAN §3 kabul S-P18-2 k) elle mutasyon: `akis` kart durum makinesi, kayıt eki (`akisEki`), P18 okuyucuları.
Her mutant tek tek uygulanır, `tsc` ile derlenir (derlenmeyen ÖLDÜ sayılmaz), hedef testler koşar, dosya geri yazılır.
Kullanım: python3 train_p18_2_mutasyon.py <Server kökü (.env.test olan)> [mutant-adı ...]
Bilinçli olarak dışarıda: «tur sonu etkin kart varken» (6. kilitten sonra etkin kart olamaz → eşdeğer mutant)."""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
KL = 'src/features/sk-train/kalip/akis.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
OK = 'src/features/sk-train/p18.okuma.ts'
TEST = ['tests/sk/sk-train-p18-kart.test.ts', 'tests/sk/sk-train-p18-db.test.ts', 'tests/sk/sk-train-p18-okuma.test.ts', 'tests/sk/sk-train-p18-vektor.test.ts', 'tests/sk/sk-train-kalip-p18.test.ts', 'tests/sk/sk-train-k.test.ts']

MUTANTLAR = [
    # ── kart durum makinesi (akis.ts) ──
    ('a01-acilis-sinir-dahil-degil', KL, "return simdiMs - F <= c.dueMs ?", "return simdiMs - F < c.dueMs ?"),
    ('a02-tek-etkin-kart-yok', KL, "  if (etkin) throw new TrainHatasi('KART_ACIK'", "  if (etkin && etkin.n < 0) throw new TrainHatasi('KART_ACIK'"),
    ('a03-pencere-sembol-basina', KL, "  if (kartlar.some((k) => k.W === W)) throw", "  if (kartlar.some((k) => k.W === W && k.sym === sym)) throw"),
    ('a04-ilk-deneme-gecikmesiz', KL, "  const ilk = k.W + c.winMs + hazirGecikmeMs", "  const ilk = k.W + c.winMs + hazirGecikmeMs * 0"),
    ('a05-deneme-araliksiz', KL, "simdiMs - k.sonDenemeMs < c.retryMs) return null", "simdiMs - k.sonDenemeMs < 0) return null"),
    ('a06-n3-terminal-yeniden-okunur', KL, "      return null // terminal: bir daha okunmaz (N3)", "      return k.durum === 'VOID' ? 'olc' : null // terminal: bir daha okunmaz (N3)"),
    ('a07-tavan-ya-da', KL, "if (y.deneme >= c.tryMax && simdiMs - y.ilkDenemeMs >= c.tryMs)", "if (y.deneme >= c.tryMax || simdiMs - y.ilkDenemeMs >= c.tryMs)"),
    ('a08-void-neden-hep-nodata', KL, "voidNeden: y.ol ? 'offline' : 'nodata', bitisMs: simdiMs })", "voidNeden: 'nodata', bitisMs: simdiMs })"),
    ('a09-bayat-canlida-cagri', KL, "  if (y.ol && girdi.canli) return damgala({ ...y, durum: 'CAGRI', sonKararMs: girdi.canli.zamanMs + c.kararMs })", "  if (y.ol) return damgala({ ...y, durum: 'CAGRI', sonKararMs: (girdi.canli?.zamanMs ?? simdiMs) + c.kararMs })"),
    ('a10-sure-dolumu-hep-secilmedi', KL, "    return damgala(girdi.canli ? { ...y, durum: 'SECILMEDI'", "    return damgala(girdi.canli || simdiMs > 0 ? { ...y, durum: 'SECILMEDI'"),
    ('a11-secim-sinir', KL, "  if (simdiMs > k.sonKararMs!) throw new TrainHatasi('WINDOW_CLOSED', 'Reading call closed'", "  if (simdiMs >= k.sonKararMs!) throw new TrainHatasi('WINDOW_CLOSED', 'Reading call closed'"),
    ('a12-isabet-ters', KL, "isabet: okuma === k.ol!.okuma, bitisMs", "isabet: okuma !== k.ol!.okuma, bitisMs"),
    ('a13-seri-gunu-ilk-kilit', KL, "return s.length >= c.tur ? s[c.tur - 1]!.kilitMs : null", "return s.length >= c.tur ? s[0]!.kilitMs : null"),
    ('a14-tembel-esitlik', KL, "(n[b] > n[a] ? b : a)", "(n[b] >= n[a] ? b : a)"),
    ('a15-kazandi-esit', KL, "kazandi: tembel ? isabet > tembel.isabet : null,", "kazandi: tembel ? isabet >= tembel.isabet : null,"),
    ('a16-defter-hukum-sizar', KL, "okuma: t && k.ol ? k.ol.okuma : null,", "okuma: k.ol ? k.ol.okuma : null,"),
    ('a17-hukum-due-yok', KL, "return simdiMs >= W + c.winMs + c.dueMs && !etkinKartPencereleri.has(W)", "return simdiMs >= W + c.winMs && !etkinKartPencereleri.has(W)"),
    ('a18-hukum-etkin-kart-yok', KL, "return simdiMs >= W + c.winMs + c.dueMs && !etkinKartPencereleri.has(W)", "return simdiMs >= W + c.winMs + c.dueMs"),
    ('a19-piyasa-payda-hacim', KL, "  const dX = (alinan - satilan) / (alinan + satilan) // `akisOlc` ile aynı", "  const dX = (alinan - satilan) / v // `akisOlc` ile aynı"),
    ('a20-bant-kayik', KL, "return { fiyatAlt: o.o - c.pFlat * o.atr,", "return { fiyatAlt: o.o - c.pFlat * o.atr * 2,"),  # ilk biçim (o.c) derlenmedi: bant girdisi kapanış taşımaz
    ('a21-deneme-sayilmaz', KL, "  y.deneme += 1\n", "  y.deneme += 0\n"),
    ('a22-son-an-yazim-saati', KL, "sonKararMs: girdi.canli.zamanMs + c.kararMs })", "sonKararMs: simdiMs + c.kararMs })"),
    ('a23-kart-tekrari-noop-yok', KL, "  if (k.anahtar && d.kartlar.some((x) => x.anahtar === k.anahtar)) return d", "  if (k.anahtar && k.anahtar.length < 0) return d"),
    ('a24-secim-tekrari-noop-yok', KL, "  if (anahtar && d.kartlar.some((x) => x.secimAnahtari === anahtar)) return d", "  if (anahtar && anahtar.length < 0) return d"),
    # X132 (pilot kare 4 PAY)
    ('a25-pay-kesik-paydada', KL, "  for (const x of satirlar) if ('okuma' in x) n[x.okuma] += 1\n  const tam = n.H + n.A + n.D + n.B\n", "  for (const x of satirlar) if ('okuma' in x) n[x.okuma] += 1\n  const tam = satirlar.length\n"),
    ('a26-pay-bos-sifir', KL, "[k, tam > 0 ? n[k] / tam : null]", "[k, tam > 0 ? n[k] / tam : 0]"),
    ('a27-pay-yuzde', KL, "[k, tam > 0 ? n[k] / tam : null]", "[k, tam > 0 ? (100 * n[k]) / tam : null]"),
    ('b21-pay-gizlisiz', KY, "piyasaPayi: piyasa ? akisPiyasaPayi(piyasa) : null", "piyasaPayi: okumalar.every((x) => x !== null) ? akisPiyasaPayi(okumalar.flatMap((x) => x!.satirlar)) : null"),
    # ── kayıt eki (kalip.kayit.ts) ──
    ('b01-kart-canli-sorulmaz', KY, "        if (!(await o.canli(sym, b.simdiMs))) throw", "        if (!(await o.canli(sym, b.simdiMs)) && sym === '') throw"),
    ('b02-secim-canli-tur-sembolu', KY, "      await canliKapisi(cagri.sym);", "      await canliKapisi(son.sembol);"),
    ('b03-bekleyen-canli-tur-sembolu', KY, "      const canli = await o.canli(k.sym, b.simdiMs).catch(() => null);", "      const canli = await o.canli(b.tur.sembol, b.simdiMs).catch(() => null);"),
    ('b04-tik-butcesi-sorulmaz', KY, "          if (!b.butce.al()) return null;", "          if (b.simdiMs < 0) return null;"),
    ('b05-idem-sembollu', KY, "idemKey: `p18:${b.seferId}:${W}:${b.anahtar ?? randomUUID()}` };", "idemKey: `p18:${b.seferId}:${W}:${g.data.sym}:${b.anahtar ?? randomUUID()}` };"),
    ('b14-idem-istemci-anahtarsiz', KY, "idemKey: `p18:${b.seferId}:${W}:${b.anahtar ?? randomUUID()}` };", "idemKey: `p18:${b.seferId}:${W}` };"),  # İ2 (1): ikiz 200
    ('b15-anlik-imzasi-yok', KY, "    anlikImzasi: (turlar) => turlar.map((t) => [t.id, t.durum, ...akisKartlari(t.durumVerisi).map((k) => `${k.n}|${k.W}|${k.durum}`)].join(' ')).join('\\n'),\n", ""),  # İ2 (2): CAMPAIGN_CLOSED
    ('b16-sure-rozetsiz', KY, "        : g.durum === 'SURESI_DOLDU'\n", "        : g.durum === ('X_YOK' as string)\n"),  # İ1

    ('b06-suzgec-ters', KY, "icerir: [{ etkin: true }] },", "icerir: [{ etkin: false }] },"),
    ('b07-sure-etkin-sayilmaz', KY, "aktif: akisEtkinMi(k) })), simdi);", "aktif: false })), simdi);"),
    ('b08-kart-sayi-kayik', KY, "      return { sayi: c.tur, sembolSayisi: c.semboller.length, aralik: c.aralik };", "      return { sayi: c.tur + 1, sembolSayisi: c.semboller.length, aralik: c.aralik };"),
    ('b09-acik-karne-cumlesiz', KY, "        ? { ...tk, cumle: p18TurBitmedi(c.tur), puan: null }", "        ? { ...tk, cumle: null, puan: null }"),
    ('b10-onizleme-gizliliksiz', KY, "okumalar.flatMap((x) => x!.satirlar.filter(acikSatir(c, b.simdiMs, etkin)))", "okumalar.flatMap((x) => x!.satirlar)"),
    ('b11-nobet-gizliliksiz', KY, "hukumler: p ? p.satirlar.filter(acikSatir(c, b.simdiMs, etkin)).slice(-5) : [],", "hukumler: p ? p.satirlar.slice(-5) : [],"),
    ('b12-tik-paylasimi-yok', KY, "        let p = tikOlcu.olcu.get(anahtar);", "        let p = tikOlcu.olcu.get(`${anahtar}#paylasilmaz`);"),  # K1 kararı (orkestra 11-08 b)
    ('b13-paylasim-anahtari-sembolsuz', KY, "        const anahtar = `${k.sym}|${k.W}`;", "        const anahtar = `${k.W}`;"),  # (a): kart başka sembolün ölçüsünü alır
    # N1 (DENETIM-INIS-IP18, Blok 565): tekrar AYNI eylemdir
    ('b18-tekrar-eylemden-bagimsiz', KY, "        ? kartlar.find((k) => (g.data.islem === 'kart' ? k.anahtar : k.secimAnahtari) === b.anahtar)", "        ? kartlar.find((k) => k.anahtar === b.anahtar || k.secimAnahtari === b.anahtar)"),  # seçim kart tekrarı sayılır
    ('b19-kart-secim-anahtarini-yutar', KY, "        ? kartlar.find((k) => (g.data.islem === 'kart' ? k.anahtar : k.secimAnahtari) === b.anahtar)", "        ? kartlar.find((k) => (g.data.islem === 'kart' ? k.anahtar === b.anahtar || k.secimAnahtari === b.anahtar : k.secimAnahtari === b.anahtar))"),  # yalnız yön 2
    ('b20-secim-kart-anahtarini-yutar', KY, "        ? kartlar.find((k) => (g.data.islem === 'kart' ? k.anahtar : k.secimAnahtari) === b.anahtar)", "        ? kartlar.find((k) => (g.data.islem === 'kart' ? k.anahtar === b.anahtar : k.anahtar === b.anahtar || k.secimAnahtari === b.anahtar))"),  # yalnız yön 1
    ('b17-ders-karnesi-tur-turlarindan', KY, "      const dk = akisTurKarnesi(c, g.dersTurlari.flatMap(kartlar));", "      const dk = akisTurKarnesi(c, g.turlar.flatMap(kartlar));"),  # T1
    # ── okuyucular (p18.okuma.ts) ──
    ('c01-null-bellekte-kalir', OK, "  void p.then((r) => { if (!r) piyasaMemo.delete(anahtar) })", "  void p.then((r) => { if (r === undefined) piyasaMemo.delete(anahtar) })"),
    ('c02-bellek-kapanissiz', OK, "  const anahtar = `${sym}|${hazirW}|${c.piyasaPenceresi}|${c.atrLook}`", "  const anahtar = `${sym}|${c.piyasaPenceresi}|${c.atrLook}`"),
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
