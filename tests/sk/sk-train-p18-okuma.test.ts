/**
 * S-P18-2 · P18 okuyucuları (`p18.okuma.ts`) + kayıt eki süre tavanı, DB'siz. Piyasa okuması kapanış başına BİR kez (bellek
 * anahtarı hazır pencere), okunamayan (null) bellekte kalmaz; süre tavanı etkin kart varken işlemez (ikili / P09 EXPIRE emsali).
 */
import fs from 'fs'
import path from 'path'

import { trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit'
import { akisSabitleri, type AkisKarti } from '../../src/features/sk-train/kalip/akis'
import type { FarkMumu } from '../../src/features/sk-train/mum.service'
import { akisPiyasa, akisPiyasaMemoSifirla } from '../../src/features/sk-train/p18.okuma'

const V = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p18.json'), 'utf8'))
const DERS = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/sk/train/dersler/p18.json'), 'utf8'))
const C = akisSabitleri(DERS.sabitler)
const WIN = 900_000
const rows = V.piyasaKline.BTCUSDT as Array<[number, string, string, string, string, string, string]>
const mumlar: FarkMumu[] = rows.map(([t, o, h, l, c, v, tb]) => ({ acilisMs: t, o, h, l, c, hacim: v, takerAlis: tb }))
const sonW = Math.max(...rows.map((r) => r[0]))

describe('S-P18-2 · p18 okuyucuları', () => {
  beforeEach(() => akisPiyasaMemoSifirla())

  it('piyasa: kapanış başına bir okuma (aynı hazır pencerede ikinci istek ağa gitmez); null bellekte kalmaz; yeni kapanış yeniden okur', async () => {
    let n = 0
    let bozuk = true
    const fark = { fark: async (_s: string, _a: string, bas: number, k: number) => (n++, bozuk ? null : mumlar.filter((m) => m.acilisMs >= bas && m.acilisMs < bas + k * WIN)) }
    const t = sonW + WIN + 20_000
    expect(await akisPiyasa(C, fark, 'BTCUSDT', t)).toBeNull()
    await new Promise((r) => setImmediate(r))
    bozuk = false
    const a = await akisPiyasa(C, fark, 'BTCUSDT', t)
    const b = await akisPiyasa(C, fark, 'BTCUSDT', t + 60_000)
    expect([n, a!.hazirW, a!.satirlar.length, b === a]).toEqual([2, sonW, 672, true])
    await akisPiyasa(C, fark, 'BTCUSDT', t + WIN)
    expect(n).toBe(3)
  })

  it('kayıt eki süre tavanı: etkin kart varken yok; son kart bitiminden 7 gün dönüş zili, 14 gün SURESI_DOLDU (`p18.sure.*`, sayılan kart sayısı)', () => {
    const ek = trainKalipKaydi().find((k) => k.id === 'akis')!
    const S = DERS.sabitler
    const kart = (n: number, durum: AkisKarti['durum'], bitisMs: number | null): AkisKarti => ({
      n, sym: 'BTCUSDT', W: 0, acilisMs: 1_000, durum, ol: null, sonKararMs: null, deneme: 0, ilkDenemeMs: null, sonDenemeMs: null,
      secim: null, kilitMs: bitisMs, isabet: null, voidNeden: null, bitisMs, etkin: durum === 'PENCERE' || durum === 'KAYIT' || durum === 'CAGRI', anahtar: null, secimAnahtari: null,
    })
    const GUN = 86_400_000
    const T = 10 * GUN
    expect(ek.sureTavani!(S, { kartlar: [kart(1, 'KILITLI', T), kart(2, 'KAYIT', null)] }, T + 20 * GUN)).toBeNull()
    expect(ek.sureTavani!(S, { kartlar: [kart(1, 'KILITLI', T)] }, T + 7 * GUN - 1)).toBeNull()
    const zil = ek.sureTavani!(S, { kartlar: [kart(1, 'KILITLI', T), kart(2, 'SECILMEDI', T - GUN)] }, T + 7 * GUN)!
    expect([zil.zil?.cumle.anahtar, zil.zil?.cumle.degerler.p1, zil.kapanis]).toEqual(['train:p18.sure.hatirlat', { tur: 'sayi', deger: 1, ondalik: 0 }, null])
    const kap = ek.sureTavani!(S, { kartlar: [kart(1, 'KILITLI', T)] }, T + 14 * GUN)!
    expect([kap.zil, kap.kapanis?.cumle.anahtar]).toEqual([null, 'train:p18.sure.kapandi'])
  })
})
