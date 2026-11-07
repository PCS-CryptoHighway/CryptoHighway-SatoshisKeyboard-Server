/**
 * X42 · CLAUDE.md 5b (Reader 2026-11-06): Prisma'nın yapay zekâ onay kapısını hiçbir oturum kendi yazdığı rıza dizesiyle
 * geçmez; test DB'sine yalnız `prisma migrate deploy` uygulanır, reset Reader'a sorulur.
 *   P1 · depoda (git'teki her dosya) Prisma rıza ortam değişkeninin adı geçmez — betik, belge, test hiçbiri taşımaz.
 *   P2 · `scripts/` ve `tools/` altındaki hiçbir betik `prisma migrate reset` çağırmaz (yorum satırları sayılmaz).
 *        `package.json › test:prepare` Reader'ın kendi komutudur (Claude çağırınca kapıda durur) — bu nöbetin dışında.
 *   P3 · `scripts/test-izole.sh` kutuyu `createdb` + `migrate deploy` ile kurar; kutu varsa sıfırlamaz, açık hatayla durur.
 * Mutasyon: `tools/nobet/prisma_onay_mutasyon.py`.
 */
import { execFileSync } from 'child_process'
import fs from 'fs'
import path from 'path'

const KOK = path.join(__dirname, '../..')
const BU = path.relative(KOK, __filename)
// Adı parçalı kur: nöbetin kendisi P1'i kırmasın.
const RIZA = ['PRISMA', 'USER', 'CONSENT', 'FOR', 'DANGEROUS', 'AI', 'ACTION'].join('_')
const RIZA_KOKU = ['PRISMA', 'USER', 'CONSENT'].join('_')

const izlenen = (): string[] => execFileSync('git', ['ls-files', '-z'], { cwd: KOK, encoding: 'utf8', maxBuffer: 64 << 20 }).split('\0').filter(Boolean)
function metin(yol: string): string | null {
  const tam = path.join(KOK, yol)
  if (!fs.existsSync(tam) || !fs.statSync(tam).isFile()) return null
  const b = fs.readFileSync(tam)
  return b.includes(0) ? null : b.toString('utf8')
}
const BETIK_UZANTI = /\.(sh|bash|zsh|py|ts|js|mjs|cjs)$/
/** Yorum satırlarını at (# · // · blok yorum); kalan kod gövdesi. */
function yorumsuz(yol: string, kod: string): string {
  const k = /\.(sh|bash|zsh|py)$/.test(yol) || !/\.[a-z]+$/.test(yol) ? kod.replace(/^\s*#.*$/gm, '') : kod.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  return k
}
const RESET_CAGRISI = /prisma\s+migrate\s+reset|['"]migrate['"]\s*,\s*['"]reset['"]/

describe('X42 · Prisma AI onay kapısı kendi dizesiyle geçilmez (CLAUDE.md 5b)', () => {
  it('P1 · depoda rıza ortam değişkeninin adı geçmez', () => {
    const isabet = izlenen().filter((y) => y !== BU).filter((y) => metin(y)?.includes(RIZA_KOKU))
    expect(isabet).toEqual([])
  })

  it('P2 · scripts/ ve tools/ betikleri `prisma migrate reset` çağırmaz (yorum hariç)', () => {
    const betikler = izlenen().filter((y) => /^(scripts|tools)\//.test(y) && (BETIK_UZANTI.test(y) || y.startsWith('tools/hooks/')))
    expect(betikler.length).toBeGreaterThan(50)
    const isabet = betikler.filter((y) => { const m = metin(y); return m !== null && RESET_CAGRISI.test(yorumsuz(y, m)) })
    expect(isabet).toEqual([])
  })

  it('P3 · test-izole.sh: yeni kutu createdb + migrate deploy; varsa sıfırlamaz, 5b hatası; düşürme chw-test- önekiyle', () => {
    const kod = yorumsuz('x.sh', fs.readFileSync(path.join(KOK, 'scripts/test-izole.sh'), 'utf8'))
    expect(kod).toMatch(/^pg_kutu createdb \\\n\s*\|\| \{ echo "🔴 izole kutu kurulamadı: createdb düştü \([^)]*reset Reader onayı ister, CLAUDE\.md 5b\)" >&2; exit 1; \}$/m)
    expect(kod).toMatch(/npx dotenv -e \.env\.test -- npx prisma migrate deploy /)
    expect(kod).not.toMatch(RESET_CAGRISI)
    expect(kod).not.toMatch(/--force/)
    expect(kod).toMatch(/if \(!db\.startsWith\("chw-test-"\)\)/)
    // createdb, migrate deploy'dan ÖNCE
    expect(kod.indexOf('pg_kutu createdb')).toBeLessThan(kod.indexOf('prisma migrate deploy'))
  })

  it('P0 · nöbetin kendisi: kural cümlesini yakalar (yorum içindeki söz sayılmaz, çağrı sayılır)', () => {
    expect(RESET_CAGRISI.test(yorumsuz('a.sh', '# eskiden `prisma migrate reset --force`\nnpx prisma migrate deploy'))).toBe(false)
    expect(RESET_CAGRISI.test(yorumsuz('a.sh', 'npx prisma migrate reset --force'))).toBe(true)
    expect(RESET_CAGRISI.test(yorumsuz('a.py', "subprocess.run(['npx', 'prisma', 'migrate', 'reset'])"))).toBe(true)
    expect(RESET_CAGRISI.test(yorumsuz('a.ts', "// prisma migrate reset\nconst a = ['migrate', 'deploy']"))).toBe(false)
    expect(RIZA.startsWith(RIZA_KOKU)).toBe(true)
  })
})
