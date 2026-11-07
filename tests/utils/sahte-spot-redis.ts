/**
 * X52: ortak spot kapısı (`market/spot.butce.ts`) için bellek içi Redis — testler paylaşılan Redis'teki
 * `market:spot:bekle` / sayaçla birbirini etkilemesin (sahte saatli 429 testleri gerçek beklemeye yazmaz).
 */
import type { SpotRedisi } from '../../src/features/market/spot.butce'

export function sahteSpotRedis() {
  const depo = new Map<string, string>()
  const omur: Record<string, number> = {}
  const cagri: string[] = []
  const art = async (k: string, n: number) => {
    const v = Number(depo.get(k) ?? 0) + n
    depo.set(k, String(v))
    return v
  }
  const r = {
    get: async (k: string) => depo.get(k) ?? null,
    set: async (k: string, v: string) => (cagri.push(`set ${k}`), depo.set(k, v), 'OK'),
    incrBy: async (k: string, n: number) => (cagri.push(`incrBy ${k} ${n}`), art(k, n)),
    decrBy: async (k: string, n: number) => (cagri.push(`decrBy ${k} ${n}`), art(k, -n)),
    pExpire: async (k: string, ms: number) => ((omur[k] = ms), true),
  }
  return { r: r as never as SpotRedisi, depo, omur, cagri }
}
