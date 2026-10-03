/* Kaynak izi KOD ARACI — kayıt kuralından (src/content/sk/kaynak-izi/kayit.json › kod_kurali) kod üretir.
 * Kod anahtardan türer, değerden değil: ÖNEK[kategori] + Crockford32(SHA-256('kaynak-izi/v1|' + anahtar) ilk 30 bit).
 * Kullanım: node tools/kaynak-izi/kod-uret.cjs <kategori> <anahtar> [<kategori> <anahtar> …]
 * Çıktı: kod · çakışma denetimi (aynı kod / aynı anahtar kayıtta var mı). Kayda yazmaz. */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const KAYIT = path.join(__dirname, '../../src/content/sk/kaynak-izi/kayit.json')
const ALFABE = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const d = JSON.parse(fs.readFileSync(KAYIT, 'utf8'))
function kod(anahtar, kategori) {
  const onek = d.kod_kurali.onekler[kategori]
  if (!onek) throw new Error(`bilinmeyen kategori: ${kategori}`)
  const deger = crypto.createHash('sha256').update('kaynak-izi/v1|' + anahtar).digest().readUInt32BE(0) >>> 2
  let g = ''
  for (let i = 5; i >= 0; i--) g += ALFABE[(deger >>> (5 * i)) & 31]
  return onek + g
}
const a = process.argv.slice(2)
if (a.length === 0 || a.length % 2) { console.error('kullanım: <kategori> <anahtar> …'); process.exit(2) }
let kotu = 0
for (let i = 0; i < a.length; i += 2) {
  const k = kod(a[i + 1], a[i])
  const ayniKod = d.kayitlar.find((x) => x.kod === k)
  const ayniAnahtar = d.kayitlar.find((x) => x.anahtar === a[i + 1])
  const govde = d.kayitlar.find((x) => x.kod.slice(2) === k.slice(2))
  if (ayniKod || ayniAnahtar || govde) kotu++
  console.log(JSON.stringify({ kategori: a[i], anahtar: a[i + 1], kod: k, kayittaKod: !!ayniKod, kayittaAnahtar: !!ayniAnahtar, govdeCakismasi: !!govde && !ayniKod }))
}
process.exit(kotu ? 1 : 0)
