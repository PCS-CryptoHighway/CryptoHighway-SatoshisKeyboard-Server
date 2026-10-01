/**
 * DAVET — saf kural (M3-E, 2026-09-28, dal `sk-m3-buyume`)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * M3-MIMARI-NOTU §5.9 · §9 D10. Aşama GERÇEK olgulardan hesaplanır:
 *  · SENT    — davetli kodu kabul etti (satır doğdu).
 *  · JOINED  — davetlinin hesabı gerçekten bağlı: SK'nin tek "bağlı" tanımı
 *              (KARAR 36, `sk-ilerleme/hesap.ts` — Apple/Google kanıtı;
 *              e-posta değil). Servis olguyu verir.
 *  · PLAYING — bağlı davetli, KABULDEN SONRA gerçek ilk oyununu oynadı
 *              (arcade girişi · strike · pozisyon). Ödül YALNIZ burada.
 *
 * ⚠ DEMO ZAMANLARI GİRMEZ: prototipin `inviteStage(createdAt, now)`u aşamayı
 *   `joinAfterMs 6 s / playAfterMs 14 s` saatinden UYDURUR (`growth.rules`).
 *   Burada saat yoktur; aşama olgudan gelir. Kabul ölçütü:
 *   `tests/sk/sk-buyume.test.ts` I6 kaynak metni denetler.
 *
 * Ödül 100/100 gold: sayılar prototipin (`DEMO.invite.inviterGold/inviteeGold`,
 * `sk.config.ts`), zamanı KARAR (D10): *"ödül yalnız davetlinin gerçek ilk
 * oyununda; ödeme/IAP şartı yok"* — dayanak
 * `/Users/Shared/Masters/strategic-marketing/Live-Captions&Screens/Strategic Marketing/Live Call Recordings /DOJO CALLS/DOJO CALL ARCHIVE/DOJO CALL - Case #0015 - Data Drive Debate/02-ALTYAZI.md`
 * L250–254 (arkadaşı ödemeye zorlayan referans dostluğu çürütür).
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 *   (`tools/nobet/sk_saf_kural_guard.py`). Saat parametreyle gelir.
 */

import { DEMO } from '../sk-cekirdek/sk.config'
import { inviteCode } from '../sk-ilerleme/growth.rules'

export type DavetAsamasi = 'SENT' | 'JOINED' | 'PLAYING'

/** Ödül — iki tarafa ayrı ayrı, yalnız PLAYING'de, bir kez. */
export const DAVET_ODULU = {
  davetEden: DEMO.invite.inviterGold,
  davetli: DEMO.invite.inviteeGold,
} as const

/** Deep link — iOS `DeepLinkRouter` `/invite` (M3 I4-K) aynı biçimi açar. */
export const DAVET_SEMASI = 'cryptohighway://invite/'
export const davetBaglantisi = (kod: string): string => `${DAVET_SEMASI}${kod}`

/** `inviteCode` base58 alfabesi, 8 hane. */
const KOD_DESENI = /^[1-9A-HJ-NP-Za-km-z]{8}$/
export const kodBicimiGecerli = (kod: string): boolean => KOD_DESENI.test(kod)

/**
 * Oyuncunun davet kodu. `deneme` > 0 yalnız çakışmada (58^8 olasılıkta iki
 * kimliğin aynı koda düşmesi) kullanılır; kod yine kimlikten türer.
 */
export function davetKodu(uid: string, deneme = 0): string {
  return inviteCode(deneme === 0 ? uid : `${uid}:${deneme}`)
}

export type DavetOlgulari = {
  /** Davetli hesabı gerçekten bağlı mı (misafir değil). */
  hesapBagli: boolean
  /** Kabul anı (ms). */
  kabulAni: number
  /** Davetlinin kabulden SONRAKİ ilk gerçek oyununun anı (ms); yoksa null. */
  ilkOyunAni: number | null
}

export function davetAsamasi(o: DavetOlgulari): DavetAsamasi {
  if (!o.hesapBagli) return 'SENT'
  if (o.ilkOyunAni !== null && o.ilkOyunAni >= o.kabulAni) return 'PLAYING'
  return 'JOINED'
}

const SIRA: Record<DavetAsamasi, number> = { SENT: 0, JOINED: 1, PLAYING: 2 }

/** Aşama yalnız İLERİ gider: bağlı hesap sonradan misafire dönse de geri düşmez. */
export function ileriAsama(simdiki: DavetAsamasi, hesaplanan: DavetAsamasi): DavetAsamasi {
  return SIRA[hesaplanan] > SIRA[simdiki] ? hesaplanan : simdiki
}
