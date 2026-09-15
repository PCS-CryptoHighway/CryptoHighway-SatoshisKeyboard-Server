// ALAN SÖZLÜĞÜ — hangi sayıyı okuduğumu ÖNCE doğrula (salt okur).
// ⚠ Yanlış alanı okuyup "hitch 133" demek, ölçüm değil YANLIŞ BEYANDIR.
import prisma from '../src/core/config/db'

async function main() {
  const k = await prisma.uiErrorLog.findMany({
    where: { message: 'funnel perf_sample' },
    orderBy: { createdAt: 'desc' },
    take: 3,
    select: { createdAt: true, meta: true },
  })
  for (const r of k as any[]) {
    const p = (r.meta && (r.meta.props ?? r.meta)) || {}
    console.log('\n── ' + r.createdAt.toISOString())
    for (const [a, d] of Object.entries(p)) {
      console.log('   ' + a.padEnd(22) + String(d).slice(0, 40))
    }
  }
}
main()
  .catch(e => { console.error('🔴 ÖLÇÜLEMEDİ:', e?.message ?? e); process.exitCode = 1 })
  .finally(async () => { await prisma.$disconnect() })
