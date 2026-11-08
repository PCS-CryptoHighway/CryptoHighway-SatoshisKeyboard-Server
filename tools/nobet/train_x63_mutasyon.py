#!/usr/bin/env python3
"""X63 (orkestra 11-08) elle mutasyon: `etiket` değer türü (şema · zil çizimi · P16/P18 tembel), P18 olay zilleri.
Her mutant tek tek uygulanır, `tsc` ile derlenir (derlenmeyen ÖLDÜ sayılmaz), hedef testler koşar, dosya geri yazılır.
Kullanım: python3 train_x63_mutasyon.py <Server kökü (.env.test olan)> [mutant-adı ...]"""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
SC = 'src/features/sk-train/sonuc.cumlesi.ts'
SM = 'src/features/sk-train/train.schema.ts'
ZM = 'src/features/sk-train/zil.metni.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
TEST = ['tests/sk/sk-train-x63.test.ts', 'tests/sk/sk-train-p18-db.test.ts', 'tests/sk/sk-train-p16-vektor.test.ts']

MUTANTLAR = [
    # ── etiket türü ──
    ('e01-p18-tembel-ham-kod', SC, "read: etiketDegeri(`train:p18.okuma.${s.tembel.okuma}`)", "read: metinDegeri(s.tembel.okuma)"),
    ('e02-p16-yol-ham-kod', SC, "path: etiketDegeri(`train:p16.yolKisa.${s.tembel.yol}`)", "path: metinDegeri(s.tembel.yol)"),
    ('e03-p16-uzun-yol-adi', SC, "path: etiketDegeri(`train:p16.yolKisa.${s.tembel.yol}`)", "path: etiketDegeri(`train:p16.yol.${s.tembel.yol}`)"),
    ('e04-sema-oneksiz-kabul', SM, "/^train:[a-z][a-zA-Z0-9._]*$/.test(v.deger)", "/^(?:train:)?[a-zA-Z][a-zA-Z0-9._]*$/.test(v.deger)"),
    ('e05-sema-etiket-denetimsiz', SM, "v.tur !== 'etiket' ||", "v.tur === v.tur ||"),
    ('e06-zil-etiket-ham', ZM, "    case 'etiket': return typeof d.deger === 'string' ? katalogMetni(d.deger, dil) : null;", "    case 'etiket': return typeof d.deger === 'string' ? katalogMetni(d.deger, dil) ?? d.deger : null;"),
    ('e07-zil-etiket-tek-dil', ZM, "  anahtar.startsWith(TRAIN_ONEKI) ? TRAIN_KATALOGU[dil][anahtar.slice(TRAIN_ONEKI.length)] ?? null : null;", "  anahtar.startsWith(TRAIN_ONEKI) ? TRAIN_KATALOGU.en[anahtar.slice(TRAIN_ONEKI.length)] ?? null : null;"),
    # ── onEtiket (orkestra 11-08 koşul b) ──
    ('n01-onetiket-duser', SC, "  const okumaKisa = (v: string): CumleDegeri => ({ ...metinDegeri(v), onEtiket: 'train:p18.okumaKisa' });", "  const okumaKisa = (v: string): CumleDegeri => metinDegeri(v);"),
    ('n02-onetiket-yanlis-anahtar', SC, "onEtiket: 'train:p18.okumaKisa' });", "onEtiket: 'train:p18.okumaKisaltma' });"),
    ('n03-onetiket-yalniz-picked', SC, "{ picked: okumaKisa(s.secilen), market: okumaKisa(s.piyasa) }", "{ picked: okumaKisa(s.secilen), market: metinDegeri(s.piyasa) }"),
    ('n04-zil-onetiket-yok-sayilir', ZM, "  if (m === null || d.onEtiket === undefined) return m;", "  if (m === null || d.onEtiket !== null) return m;"),
    ('n05-zil-onetiket-ham-anahtar', ZM, "  return ad === null ? null : `${ad} ${m}`;", "  return `${ad ?? d.onEtiket} ${m}`;"),
    ('n06-sema-onetiket-serbest', SM, "          onEtiket: z.string().regex(/^train:[a-z][a-zA-Z0-9._]*$/).optional(),", "          onEtiket: z.string().optional(),"),
    ('n07-zil-onetiket-bosluksuz', ZM, "  return ad === null ? null : `${ad} ${m}`;", "  return ad === null ? null : `${ad}${m}`;"),
    # ── P18 olay zilleri ──
    ('o01-kanca-yok', KY, "    olayZilleri: (_s, onceki, sonraki) => akisOlayZilleri(onceki, sonraki),\n", ""),
    ('o02-kilitli-de-zil', KY, "  if (k.durum === 'SECILMEDI') return", "  if (k.durum === 'KILITLI') return { anahtar: 'train:p18.olay.secilmedi', degerler }\n  if (k.durum === 'SECILMEDI') return"),
    ('o03-secilmedi-zilsiz', KY, "  if (k.durum === 'SECILMEDI') return { anahtar: 'train:p18.olay.secilmedi', degerler };", "  if (k.durum === 'SECILMEDI') return null;"),
    ('o04-void-neden-sabit', KY, "return { anahtar: `train:p18.olay.${k.voidNeden}`, degerler };", "return { anahtar: 'train:p18.olay.nodata', degerler };"),
    ('o05-gecis-sartsiz', KY, "return e === 'PENCERE' || e === 'KAYIT' || e === 'CAGRI'; })", "return e !== undefined; })"),
    ('o06-yeni-kart-da-zil', KY, "return e === 'PENCERE' || e === 'KAYIT' || e === 'CAGRI'; })", "return e !== 'KILITLI' && e !== 'SECILMEDI' && e !== 'VOID'; })"),
    ('o07-kayit-gecisi-yok', KY, "return e === 'PENCERE' || e === 'KAYIT' || e === 'CAGRI'; })", "return e === 'PENCERE' || e === 'CAGRI'; })"),
    ('o08-an-sirasiz', KY, "    .sort((p, q) => (p.bitisMs ?? 0) - (q.bitisMs ?? 0) || p.n - q.n)\n    .flatMap((k) => {\n      const cumle = akisOlayCumlesi(k);", "    .flatMap((k) => {\n      const cumle = akisOlayCumlesi(k);"),
    ('o09-olay-anahtari-durumsuz', KY, "olay: `akis:${k.n}:${k.durum}`", "olay: `akis:${k.n}`"),
    ('o10-ansiz', KY, "...(k.bitisMs === null ? {} : { anMs: k.bitisMs }), veri: { kartN", "veri: { kartN"),
    ('o11-p2-sembolsuz', KY, "  const degerler = { p1: sayi(k.n), p2: metinDegeri(k.sym) };", "  const degerler = { p1: sayi(k.n), p2: metinDegeri('—') };"),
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
