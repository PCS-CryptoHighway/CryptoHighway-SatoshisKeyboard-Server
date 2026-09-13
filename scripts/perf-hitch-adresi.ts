/**
 * TAKILMANIN ADRESİ — prod `perf_sample` kayıtlarından (2026-09-14).
 *
 * ═══ NİYE VAR ═════════════════════════════════════════════════════════════
 * `perf-taban-oku.ts` KAPI-1'i yargılar: *"min fps 77, hitch 5.7 — kapalı."*
 * Ama bu bir ALARMDIR, bir ADRES değil. Oysa istemci adresi ZATEN gönderiyor:
 * `FPSCounterHUD` her 30 sn'de takılmanın olduğu EN KÖTÜ ÜÇ yüzeyi
 * `hnA/hnB/hnC` (+ `…ms`, `…n`) alanlarıyla yolluyor. HUD'un kendi cümlesi:
 * *"Hitch'in NEREDE olduğunu söyleyen tek alan. Bu olmadan ölçüm bir alarm,
 * ama bir adres değildir."*
 *
 * ⇒ Sebep ölçülmüştü, yalnız OKUNMUYORDU.
 *
 * ⚠ SALT OKUR. Debug/simülatör örnekleri HÜKÜMDEN DÜŞER.
 * ⚠ VAKUM: örnek yoksa "adres yok" demek YALANDIR — "hiç bakamadım"dır ve
 *   çıkış kodu 1 olur.
 */
import prisma from '../src/core/config/db';

/** Release + GERÇEK cihaz. Debug'da optimizasyon kapalı, simülatörde fps anlamsız.
 *  ⚠ ALAN ADLARI EMSALDEN ALINDI (`perf-taban-oku.ts`): `dbg` / `sim`.
 *  İlk yazımda `isDebug`/`isSimulator` tahmin edilmişti ve HİÇBİR örneği
 *  düşürmezdi — yani filtre sessizce hiçbir şey yapmazdı. */
const gecerli = (p: Record<string, string>): boolean =>
  p.dbg !== '1' && p.sim !== '1';

type Kayit = { ms: number; n: number; ornek: number; ekran: Set<string> };

async function main(): Promise<number> {
  // `FunnelTelemetry` → `POST /logs/error` → `UiErrorLog`.
  // `message` = "funnel <olay>", `meta` = props. Emsal: `perf-taban-oku.ts`.
  const olaylar = await prisma.uiErrorLog.findMany({
    where: { message: 'funnel perf_sample' },
    orderBy: { createdAt: 'desc' },
    take: 400,
    select: { createdAt: true, meta: true },
  });

  const adresler = new Map<string, Kayit>();
  let sayilan = 0;
  let adresAlaniTasiyan = 0;

  for (const o of olaylar) {
    const p = (o.meta ?? {}) as Record<string, string>;
    if (!gecerli(p)) continue;
    sayilan += 1;
    if (p.hitchYuzeySay !== undefined) adresAlaniTasiyan += 1;

    const ekran = p.ekran ?? 'kok';
    for (const harf of ['A', 'B', 'C']) {
      const ad = p['hn' + harf];
      if (!ad) continue;
      const ms = Number(p['hn' + harf + 'ms'] ?? 0);
      const n = Number(p['hn' + harf + 'n'] ?? 0);
      const k: Kayit = adresler.get(ad) ?? { ms: 0, n: 0, ornek: 0, ekran: new Set<string>() };
      k.ms += Number.isFinite(ms) ? ms : 0;
      k.n += Number.isFinite(n) ? n : 0;
      k.ornek += 1;
      k.ekran.add(ekran);
      adresler.set(ad, k);
    }
  }

  console.log('');
  console.log('═══ TAKILMANIN ADRESİ — Release + gerçek cihaz ═══');
  console.log('');
  console.log(`   geçerli örnek : ${sayilan} (son 400 kaydın içinden)`);

  // 🔴 VAKUM — sıfır örnek "temiz" DEĞİLDİR.
  if (sayilan === 0) {
    console.log('');
    console.log('🔴 ÖLÇÜLEMEDİ: hiç Release/cihaz örneği yok.');
    console.log('   Bu, takılma olmadığı anlamına GELMEZ — hiç bakılamadı demektir.');
    return 1;
  }

  if (adresler.size === 0) {
    console.log('');
    console.log('ⓘ ADRES ALANI BOŞ: örnekler var ama hiçbiri hnA/hnB/hnC taşımıyor.');
    console.log('   İki ihtimal AYRI tutulur:');
    console.log('     (a) hiç takılma olmadı → alan haklı olarak boş');
    console.log('     (b) o build alanı hiç göndermiyor → ölçüm kör');
    console.log(`   hitchYuzeySay taşıyan örnek: ${adresAlaniTasiyan}/${sayilan}`);
    console.log('   Taşıyan 0 ise (b) demektir ve bu bir ÖLÇÜM BOŞLUĞUDUR.');
    return adresAlaniTasiyan === 0 ? 1 : 0;
  }

  const sirali = [...adresler.entries()].sort((a, b) => b[1].ms - a[1].ms);
  console.log('');
  console.log('   ── en çok takılan yüzeyler (toplam ms, en kötüden) ──');
  for (const [ad, k] of sirali.slice(0, 15)) {
    const ekranlar = [...k.ekran].join(',');
    console.log(
      `   ${ad.padEnd(28)} ms=${String(Math.round(k.ms)).padStart(7)} · ` +
      `takılma=${String(k.n).padStart(4)} · örnek=${String(k.ornek).padStart(3)} · ${ekranlar}`,
    );
  }
  console.log('');
  console.log('   Bu liste bir ADRESTİR, bir SUÇLAMA değil: bir yüzeyin üstte');
  console.log('   olması onun PAHALI olduğunu söyler, YANLIŞ olduğunu değil.');
  return 0;
}

main()
  .then(async (kod) => {
    await prisma.$disconnect();
    process.exit(kod);
  })
  .catch(async (e) => {
    console.error('🔴 OKUNAMADI:', e instanceof Error ? e.message : String(e));
    await prisma.$disconnect();
    process.exit(1);
  });
