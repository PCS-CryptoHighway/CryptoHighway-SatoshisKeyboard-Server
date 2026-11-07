#!/usr/bin/env python3
"""S-P17-2 · P17 `kabul-ret` kalıbı nöbeti (`sk-train-p17-vektor` + `sk-train-kalip-p17` + `sk-train-p17-db`) — elle mutasyon:
her mutant tek tek uygulanır, önce tsc (derlenmeyen sayılmaz), sonra nöbet `npm run test:file`; dosya geri yazılır.
Karne: `tools/nobet/p17-kalip-mutasyon-karnesi.txt`.
Kullanım: python3 tools/nobet/p17_kalip_mutasyon.py <Server kökü> [mutant-adı ...]
⚠ Server tam süit kilidi (`~/sk-data/log/server-tam-suit.lock`) çağıranın elinde olmalı; koşarken bu dosyalarda düzenleme yapma."""
import os, subprocess, sys

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
K = 'src/features/sk-train/kalip/kabul-ret.ts'
E = 'src/features/sk-train/kalip.kayit.ts'
NOBET = ['tests/sk/sk-train-p17-vektor.test.ts', 'tests/sk/sk-train-kalip-p17.test.ts', 'tests/sk/sk-train-p17-db.test.ts']

# (ad, dosya, çapa, mutant)
MUTANTLAR = [
    ('k01-hist-ziyaret-ardisik-kirilmaz', K, "    if (!hit) {\n      inRun = false\n      continue\n    }", "    if (!hit) {\n      continue\n    }"),
    ('k02-hist-govde-cikarilmaz', K, "wick: tot > 0 ? (tot - body) / tot : null", "wick: tot > 0 ? tot / tot : null"),
    ('k03-needs-destek-ust-uctan', K, "if (z.st === 'wait') return z.side === 'S' ? l <= z.y1 : h >= z.y0", "if (z.st === 'wait') return z.side === 'S' ? h <= z.y1 : h >= z.y0"),
    ('k04-needs-donme-esigi-away-yok', K, "if (z.st === 'eval') return z.side === 'S' ? h >= z.y1 + s.AWAY * z.atr : l <= z.y0 - s.AWAY * z.atr", "if (z.st === 'eval') return z.side === 'S' ? h >= z.y1 : l <= z.y0"),
    ('k05-needs-kilit-kesimi-yok', K, "    if (g + DAKIKA_MS - 1 <= z.lockT) return false\n    if (z.st === 'wait')", "    if (z.st === 'wait')"),
    ('k06-e2-gecikmeli-kapanis-yok', K, "  if (d.sonFiyat === null || d.sonFiyatMs === null) return\n  const saat", "  if (d.sonFiyat === null || d.sonFiyatMs === null || t > 0) return\n  const saat"),
    ('k07-best-mum-ucundan-guncellenmez', K, "      if (mv > z.best!) z.best = mv\n    }\n    fiyatKaydi(s, d, m.close, m.closeTime)", "      void mv\n    }\n    fiyatKaydi(s, d, m.close, m.closeTime)"),
    ('k08-kayit-eksiginde-hepsi-void', K, "const hedef = eksikMum ? kabulRetIhtiyaci(s, d.bolgeler, g, eksikMum.h, eksikMum.l) : d.bolgeler", "const hedef = eksikMum ? d.bolgeler.filter(aktifMi) : d.bolgeler"),
    ('k09-kabul-donunce-dogru', K, "return sinandiMi(z) ? (z.okuma === 'RET' ? z.st === 'held' : z.st !== 'held') : null", "return sinandiMi(z) ? (z.okuma === 'RET' ? z.st === 'held' : z.st === 'held') : null"),
    ('k10-tek-void-tur-void', K, "if (d.bolgeler.every((z) => z.st === 'void'))", "if (d.bolgeler.some((z) => z.st === 'void'))"),
    ('k11-ziyaret-yok-reddi-yok', K, "  if (!k.baglam.ol.inK) throw kararHatasi", "  if (k.baglam.ol.inK < 0) throw kararHatasi"),
    ('k12-atr-penceresi-120', K, "  const m1 = mumlar1h.slice(-s.NK)\n", "  const m1 = mumlar1h.slice(-(s.NK + 1))\n"),
    ('k13-4h-tazelik-yok', K, "&& mum4Ms + s.IVMS4 === Math.floor(zamanMs / s.IVMS4) * s.IVMS4", "&& mum4Ms === mum4Ms"),
    ('k14-ilk-mum-kilit-kaymaz', K, "  for (const z of d.bolgeler) if (z.lockT < g - 1) z.lockT = g - 1\n", ""),
    ('k15-sure-dolumu-dakika-basinda-yok', K, "  bekleyenKapanis(s, d, g)\n  sureDolumu(s, d.bolgeler, g)\n", "  bekleyenKapanis(s, d, g)\n"),
    ('k16-islem-kaydi-sorusu-dakika-basisiz', K, "  const d = durumKopyasi(durum)\n  dakikaBasi(s, d, mum.openTime)\n", "  const d = durumKopyasi(durum)\n"),
    ('k17-cumle-fitil-esigi-katı', K, "z.ol.fitil !== null && z.ol.fitil >= s.WICKY), B", "z.ol.fitil !== null && z.ol.fitil > s.WICKY), B"),
    ('k18-ders-karnesi-esik-2', K, "export const KABUL_RET_KARNE_ESIGI = 3", "export const KABUL_RET_KARNE_ESIGI = 2"),
    ('e01-atr-saat-kapisi-yok', E, "atr: d.kilitAtr && c && d.kilitAtr.saatMs + sb.IVMS === Math.floor(c.zamanMs / sb.IVMS) * sb.IVMS ? d.kilitAtr.deger : null", "atr: d.kilitAtr ? d.kilitAtr.deger : null"),
    ('e02-sayac-serbest-acikten', E, "serbest: Math.max(0, BOLGE_KURAL_LITERALLERI.TUR_BOYU.deger - bolgeler.length),", "serbest: Math.max(0, BOLGE_KURAL_LITERALLERI.TUR_BOYU.deger - aktif.length),"),
    ('e03-kart-kancasi-atar', E, "    try {\n      return { aralik: metin(s, 'IV'), enCok: tamsayi(s, 'MAXZ') };\n    } catch {\n      return null as unknown as { aralik: string; enCok: number };\n    }", "    return { aralik: metin(s, 'IV'), enCok: tamsayi(s, 'MAXZ') };"),
    ('e04-onizleme-tur-dolu-taslakta-yok', E, "ret: serbest === 0 ? 'TUR_DOLU' as const : t.neden", "ret: t.neden"),
    ('e05-sinanmadi-saati-K', E, "p2: sayi(Math.round(expireMs / 3_600_000))", "p2: sayi(puanMumu)"),
    ('e06-sure-yalniz-yayinda-degil', E, "  sureYalnizYayinda: true,\n  sureSonucu: (_s, dv) => ({ ...kabulRetTurKarnesi", "  sureYalnizYayinda: false,\n  sureSonucu: (_s, dv) => ({ ...kabulRetTurKarnesi"),
    ('e07-kayit-bekleniyor-payi-yok', E, "c.zamanMs > siradakiKapanis + MUM_GECIKME_MS + 60_000", "c.zamanMs > siradakiKapanis"),
    ('n01-onizleme-tazelik-kapisi-yok', E, "  if (seri && canli && !kabulRetTazeMi(s, seri.m1[seri.m1.length - 1]!.openTime, seri.m4[seri.m4.length - 1]!.openTime, canli.zamanMs)) seri = null;\n", ""),
    ('n02-onizleme-maxz-dali-yok', E, ": serbest === 0 ? 'TUR_DOLU' : aktif >= s.MAXZ ? 'MAXZ' : null;", ": serbest === 0 ? 'TUR_DOLU' : null;"),
    ('e08-olay-degdi-p17-anahtari', E, "case 'eval': return { anahtar: 'train:p04.olay.degdi'", "case 'eval': return { anahtar: 'train:p17.olay.degdi'"),
]


def kos() -> bool:
    r = subprocess.run(['npm', 'run', '-s', 'test:file', '--', *NOBET], capture_output=True, text=True)
    return r.returncode != 0


def derlenir() -> bool:
    return subprocess.run(['npx', 'tsc', '--noEmit', '-p', '.'], capture_output=True).returncode == 0


def main() -> int:
    os.chdir(KOK)
    if kos():
        print('TABAN KIRMIZI — mutasyon koşulmadı')
        return 1
    sonuc = []
    for ad, dosya, capa, mutant in MUTANTLAR:
        if SEC and ad not in SEC:
            continue
        asil = open(dosya, encoding='utf-8').read()
        if asil.count(capa) != 1:
            print(f'{ad}\tÇAPA {asil.count(capa)}', flush=True)
            sonuc.append(False)
            continue
        try:
            open(dosya, 'w', encoding='utf-8').write(asil.replace(capa, mutant, 1))
            if not derlenir():
                print(f'{ad}\tDERLENMEDİ (sayılmaz)', flush=True)
                continue
            olu = kos()
        finally:
            open(dosya, 'w', encoding='utf-8').write(asil)
        print(f"{ad}\t{'ÖLDÜ' if olu else 'YAŞADI'}", flush=True)
        sonuc.append(olu)
    print(f'öldü {sum(sonuc)} / {len(sonuc)}')
    return 0 if sonuc and all(sonuc) else 1


if __name__ == '__main__':
    sys.exit(main())
