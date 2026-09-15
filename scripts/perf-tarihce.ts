// ═══════════════════════════════════════════════════════════════════════════
// PERF TARİHÇESİ — "ESKİDEN KASMIYORDU" SORUSUNUN ÖLÇÜSÜ (2026-09-15)
// ═══════════════════════════════════════════════════════════════════════════
//
// Reader: *"oyun neden kasıyor, eskiden kasmıyordu?"*
//
// `perf-taban-oku` BUGÜNÜ yargılar, `perf-hitch-adresi` NEREDE olduğunu
// söyler. İkisi de ZAMANI söylemez. Bir gerilemenin en değerli bilgisi ise
// DOĞUM TARİHİDİR: hangi build'de bozuldu?
//
// 🔴 İLK SÜRÜM ÜÇ YERDEN YANLIŞTI — ÖNCE O YAZILIYOR:
//   ① `dbg` alanını hiç okumadı → DEBUG örnekleri hükme KARIŞTI.
//      (Filtre `config`/`konfig` arıyordu; gerçek alan adı `dbg`.)
//   ② `faz` alanını hiç okumadı → AÇILIŞ ISINMASI hükme KARIŞTI.
//      OLCUM.md açıkça diyor: "açılış ilk 60 sn ... tabana KATILMAZ".
//   ③ `hitchMsPerSec`i eşik metriği sandı. Kaynak (FPSCounterHUD:395)
//      onu `gonderimHitchMax` = EN KÖTÜ 0,5 sn PENCERESİ olarak yolluyor;
//      Apple'ın ≤5 eşiği `hitchOrt`a uygulanır (aynı dosya, satır 397).
//   ⇒ Üçü birden sayıları 4-10 kat şişiriyordu. Yanlış alanı okuyup
//     "hitch 133" demek ölçüm değil YANLIŞ BEYANDIR.
//
// ⚠ SALT OKUR. Yazma YOK. Bağlantı dizesi BASILMAZ.
// ═══════════════════════════════════════════════════════════════════════════
import prisma from '../src/core/config/db'

type Satir = { createdAt: Date; meta: any }

function sayi(x: any): number | null {
  if (x === undefined || x === null) return null
  const n = typeof x === 'number' ? x : parseFloat(String(x))
  return Number.isFinite(n) ? n : null
}

function medyan(v: number[]): number | null {
  if (!v.length) return null
  const s = [...v].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

async function main() {
  const kayitlar = (await prisma.uiErrorLog.findMany({
    where: { message: 'funnel perf_sample' },
    orderBy: { createdAt: 'desc' },
    take: 6000,
    select: { createdAt: true, meta: true },
  })) as unknown as Satir[]

  console.log('\n═══ PERF TARİHÇESİ — Release · açılış DIŞI · eşik metriği ═══\n')
  console.log(`   ham kayıt: ${kayitlar.length}`)

  type G = { gun: string; build: number; fps: number | null; ort: number | null; enKotu: number | null }
  const gecerli: G[] = []
  const elenen = { debug: 0, sim: 0, acilis: 0, alanYok: 0 }

  for (const k of kayitlar) {
    const p = (k.meta && (k.meta.props ?? k.meta)) || {}
    if (String(p.dbg ?? '') === '1') { elenen.debug++; continue }          // ① Debug
    if (String(p.sim ?? '') === '1') { elenen.sim++; continue }            // simülatör
    if (String(p.faz ?? '') === 'acilis') { elenen.acilis++; continue }    // ② ısınma
    const fps = sayi(p.minFps)
    const ort = sayi(p.hitchOrt)                                          // ③ EŞİK metriği
    const enKotu = sayi(p.hitchMsPerSec)                                  //    en kötü pencere
    if (fps === null && ort === null) { elenen.alanYok++; continue }
    const b = sayi(p.build)
    gecerli.push({ gun: k.createdAt.toISOString().slice(0, 10), build: b ?? -1, fps, ort, enKotu })
  }

  console.log(`   geçerli   : ${gecerli.length}`)
  console.log(`   elenen    : debug ${elenen.debug} · sim ${elenen.sim} · açılış ${elenen.acilis} · alan yok ${elenen.alanYok}`)
  if (!gecerli.length) {
    console.log('\n🔴 ÖLÇÜLEMEDİ — geçerli örnek yok. Bu bir "sorun yok" DEĞİLDİR.')
    return
  }

  const dok = (m: Map<string, G[]>, baslik: string) => {
    console.log(`\n── ${baslik}`)
    console.log('   ' + 'anahtar'.padEnd(12) + 'örnek'.padStart(6)
      + 'min fps'.padStart(10) + 'hitch ORT'.padStart(12) + 'en kötü pencere'.padStart(18))
    for (const [a, v] of m) {
      const f = medyan(v.map(x => x.fps).filter((x): x is number => x !== null))
      const o = medyan(v.map(x => x.ort).filter((x): x is number => x !== null))
      const w = medyan(v.map(x => x.enKotu).filter((x): x is number => x !== null))
      const kapi = (f !== null && f >= 110 && o !== null && o <= 5) ? '  ✅' : ''
      const az = v.length < 5 ? '  ⚠ az örnek' : ''
      console.log('   ' + a.padEnd(12) + String(v.length).padStart(6)
        + (f === null ? '—' : f.toFixed(0)).padStart(10)
        + (o === null ? '—' : o.toFixed(1)).padStart(12)
        + (w === null ? '—' : w.toFixed(0)).padStart(18) + kapi + az)
    }
  }

  const gunler = new Map<string, G[]>()
  for (const g of [...gecerli].sort((a, b) => (a.gun < b.gun ? -1 : 1))) {
    if (!gunler.has(g.gun)) gunler.set(g.gun, [])
    gunler.get(g.gun)!.push(g)
  }
  dok(gunler, 'GÜN BAZINDA')

  const buildler = new Map<string, G[]>()
  for (const g of [...gecerli].sort((a, b) => a.build - b.build)) {
    const a = 'build ' + (g.build < 0 ? '?' : g.build)
    if (!buildler.has(a)) buildler.set(a, [])
    buildler.get(a)!.push(g)
  }
  dok(buildler, 'BUILD BAZINDA (artan)')

  console.log('\n   KAPILAR: min fps ≥ 110 · hitch ORT ≤ 5 ms/s   (✅ = ikisi de geçti)')
  console.log('   ⚠ "en kötü pencere" bir EŞİK DEĞİLDİR, bilgidir (0,5 sn zirvesi).')
  console.log('   ⚠ Veri yalnız HUD AÇIKKEN düşer; boş gün "iyiydi" DEĞİL,')
  console.log('     "o gün HUD açık oynanmadı" demektir.')
}

main()
  .catch(e => { console.error('🔴 ÖLÇÜLEMEDİ:', e?.message ?? e); process.exitCode = 1 })
  .finally(async () => { await prisma.$disconnect() })
