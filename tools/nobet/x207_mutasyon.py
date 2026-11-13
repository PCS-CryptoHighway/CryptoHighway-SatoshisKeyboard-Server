#!/usr/bin/env python3
"""X207 · worker süreci tek ortak kapanış mutasyonu. X80 deseni: her mutant tek çapayı değiştirir, hedef testler izole DB'de
koşar; ÖLDÜ yalnız «Tests: n failed» ile (derlenmeyen mutant KOŞU HATASI).
Hedef: tests/workers/x207-surec-kapanisi.test.ts + tests/workers/lfa-redis-kaynak-nobeti.test.ts (saf; tam süit değil).
Kullanım: python3 tools/nobet/x207_mutasyon.py <Server kökü> [ön ek ...]"""
import os, re, subprocess, sys, time

KOK = sys.argv[1]
SEC = sys.argv[2:]
SK = 'src/core/process/surec-kapanisi.ts'
RW = 'src/workers/run-worker.ts'
TESTLER = ['tests/workers/x207-surec-kapanisi.test.ts', 'tests/workers/lfa-redis-kaynak-nobeti.test.ts']
MUTANTLAR = [
    # ── kapanış kuralı ──
    ('s01-hep-sifir', SK, "      const kod = bitmeyen.length === 0 ? 0 : 1;", "      const kod = 0;"),
    ('s02-son-tarih-yok', SK, "  await Promise.race([hepsi, sonTarih]);", "  await hepsi;"),
    ('s03-ucustaki-beklenmez', SK, "await hepsiniDurdur(a.isciler, sonTarih, a.logger, ucustakilerBitsin);", "await hepsiniDurdur(a.isciler, sonTarih, a.logger);"),
    ('s04-kaynak-once', SK, "      const bitmeyen = await hepsiniDurdur(a.isciler, sonTarih, a.logger, ucustakilerBitsin);\n      bitmeyen.push(...(await hepsiniDurdur(a.kaynaklar, sonTarih, a.logger)));",
        "      const bitmeyen = await hepsiniDurdur(a.kaynaklar, sonTarih, a.logger);\n      bitmeyen.push(...(await hepsiniDurdur(a.isciler, sonTarih, a.logger, ucustakilerBitsin)));"),
    ('s05-ikinci-sinyal-yutulur', SK, "      cik(1);\n      return suruyor;", "      return suruyor;"),
    ('s06-sinyal-baglanmaz', SK, "    surec.on(s, () => void kapat(s));", "    void s;"),
    ('s07-kayit-yok', SK, "  ucusta.add(izlenen);", "  void izlenen;"),
    ('s08-tek-gecis', SK, "  while (ucusta.size > 0) await Promise.all([...ucusta]);", "  await Promise.all([...ucusta]);"),
    ('s09-hata-kapanisi-durdurur', SK, "    } catch (e) {\n      logger.error('[Kapanis] durdurma hatası'", "    } catch (e) {\n      throw e;\n      logger.error('[Kapanis] durdurma hatası'"),
    ('s10-cikis-cagrilmaz', SK, "      cik(kod);\n      return kod;", "      return kod;"),
    # ── bağlantılar ──
    ('w01-train-izlenmez', 'src/workers/sk-train.worker.ts', "    ucustakiIs(tikle(hat, new Date(), isler))", "    (tikle(hat, new Date(), isler))"),
    ('w02-kosucu-kurmaz', RW, "surecKapanisiKur({\n  isciler,", "void ({\n  isciler,"),
    ('w03-sinif-kendi-sinyali', 'src/workers/push.worker.ts', "    this.runPollLoop();\n", "    this.runPollLoop();\n    process.once('SIGTERM', () => this.stop());\n"),
    ('w04-isci-kaydi-eksik', RW, "  isci('skArena', startSkArenaWorker()); //", "  startSkArenaWorker(); //"),
    ('w05-lfa-fire-soz-yutulur', 'src/workers/lfa-fire.worker.ts', "setInterval(() => ucustakiIs((async () => {", "setInterval(() => void ucustakiIs((async () => {"),
    ('w06-sinif-durdurucu-eksik', RW, "  isci('push', () => pushWorker.stop());\n", ""),
]


def kos():
    r = subprocess.run(['bash', 'scripts/test-izole.sh'] + TESTLER, cwd=KOK, capture_output=True, text=True, env=dict(os.environ))
    cikti = r.stdout + r.stderr
    if r.returncode != 0 and not re.search(r'^Tests:\s+\d+ failed', cikti, re.M):
        return None, cikti[-1500:]
    return r.returncode, cikti[-1500:]


sonuc = []
for ad, dosya, capa, mutant in MUTANTLAR:
    if SEC and not any(ad.startswith(x) for x in SEC):
        continue
    yol = os.path.join(KOK, dosya)
    asil = open(yol, encoding='utf-8').read()
    if asil.count(capa) != 1:
        sonuc.append((ad, f'ÇAPA {asil.count(capa)}'))
        print(ad, 'ÇAPA', asil.count(capa), flush=True)
        continue
    bas = time.time()
    try:
        open(yol, 'w', encoding='utf-8').write(asil.replace(capa, mutant))
        rc, cikti = kos()
        hk = 'KOŞU HATASI' if rc is None else ('ÖLDÜ' if rc != 0 else 'SAĞ KALDI')
        print(ad, hk, f'{time.time() - bas:.0f}s', flush=True)
        if rc is None:
            print(cikti, flush=True)
        sonuc.append((ad, hk))
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
