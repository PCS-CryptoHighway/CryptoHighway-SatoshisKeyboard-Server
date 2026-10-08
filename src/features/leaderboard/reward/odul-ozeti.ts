import { sanalDolarMetni, type ParaDili } from '../../sk-cekirdek/para.rules';
import { carpanMetni, sayiMetni } from '../../sk-cekirdek/sayi.rules';

/** Özetin kendi sözcükleri, oyuncunun dilinde (KARAR 52 h). */
const SOZ: Readonly<Record<ParaDili, { tanimsiz: string; bilinmeyenTutar: string; bilinmeyenTip: string }>> = {
  en: { tanimsiz: 'REWARD UNDEFINED', bilinmeyenTutar: '? virtual $', bilinmeyenTip: 'UNKNOWN' },
  tr: { tanimsiz: 'ÖDÜL TANIMSIZ', bilinmeyenTutar: '? sanal $', bilinmeyenTip: 'BİLİNMEYEN' },
};

/**
 * Ödül `Json`unu OKUNUR tek satıra çevirir — bildirimin gövdesi budur.
 *
 * 🔴 NEDEN VAR — CANLI ŞİKÂYET (The Reader, 2026-08-31):
 * *"ödül geldi diye bildirim geliyor, ne ödül geldiğini göstermiyor."*
 * Ve haklıydı: ödül `tier.rewards` içinde `[{type, amount, itemCode?}]`
 * biçiminde **tam o satırda ELDEYDİ** ve gövdeye hiç konmuyordu.
 *
 * ⚠ NEDEN AYRI DOSYA: servisin kendisi Prisma + bildirim kuyruğu (Redis)
 * açıyor. Saf bir formatter'ı oradan import etmek, testi canlı bir bağlantıya
 * bağımlı kılar ve süit asılı kalır — kayıtlı ders: **kararı çalışma-anı
 * ortamından KOPAR** ([[feedback_vakum_basari]]). Bu dosyanın hiçbir yan
 * etkisi yoktur; her ortamda koşar.
 *
 * ⚠ BİLİNMEYEN TİP SESSİZCE DÜŞÜRÜLMEZ. `type` tanınmıyorsa ham hâliyle
 * yazılır: sessizce boş bırakmak, bildirimi tam da düzelttiğimiz hâline
 * (*"bir ödül aldın"*) geri döndürürdü.
 * ⚠ Ve boş liste bir HATADIR, bir ödül değil: `—` yazmak yerine açıkça
 * söylenir ki operasyon görsün.
 *
 * 🔴 F25.14 (2026-09-04): ilk gerçek bildirim *"#1-1 · APS_MASTER is in your
 * inventory."* diye çıktı ve önizleme *"NE KAZANIRSIN · 1 APS_MASTER"*
 * yazıyordu — oyuncuya İÇ KOD gösteriliyordu, nesnenin adı değil. Bu dosya
 * saf kalır (DB açmaz); adı ÇAĞIRAN getirir (`itemAdlari`, servis) ve
 * `adlar` haritasıyla verir. Haritada olmayan kod SESSİZCE boş kalmaz: kod
 * basılır (görünür kalır) ve çağıran onu loglar.
 *
 * ⚠ F3.1 YASASI: `Item.name` [K] — oyuncunun kazandığı ad TEK dildedir,
 * çevrilmez (`content-hydrate.ts` başlığı). Bu yüzden harita `kod → ad`dır,
 * `kod → {tr,en}` değil; TR ikizi ÜRETİLMEZ.
 *
 * ⚠ KARAR 52 (h · 2026-10-02): özet OYUNCUNUN DİLİNDE kurulur — `dil`
 * zorunlu. Önceden tek dize iki dile gidiyordu: tutar en-US, boş liste TR
 * (`ÖDÜL TANIMSIZ`), bilinmeyen tutar EN (`? virtual $`) — aynı satırda iki
 * dil. Bildirim iki dili birden taşır (`odulOzetiYerel`), uç `req.locale` ile.
 */
export function odulOzeti(rewards: unknown, dil: ParaDili, adlar?: ReadonlyMap<string, string>): string {
  const soz = SOZ[dil];
  if (!Array.isArray(rewards) || rewards.length === 0) return soz.tanimsiz;
  const parcalar = rewards.map(r => {
    const o = (r ?? {}) as { type?: unknown; amount?: unknown; itemCode?: unknown };
    // ⚠ `adet` YALNIZ item'a: para birimlerinde miktar zaten SATIRIN KENDİSİ.
    // İlk yazımda ikisine de uygulanmıştı → "500× 500 Gold". M0 yakaladı.
    // Sayılar oyuncunun dilinde (KARAR 52 i): TR `1.000 Gold` · adet `1.200x …` (KARAR 62 c).
    const adet = typeof o.amount === 'number' && o.amount > 1 ? `${carpanMetni(o.amount, dil)} ` : '';
    if (o.type === 'ITEM' && typeof o.itemCode === 'string') {
      const ad = adlar?.get(o.itemCode);
      return `${adet}${ad && ad.trim() ? ad : o.itemCode}`;
    }
    if (o.type === 'GOLD') return `${typeof o.amount === 'number' ? sayiMetni(o.amount, dil) : (o.amount ?? '?')} Gold`;
    // P1X adı oyuncuya görünmez (h.34): tutar sanal $ olarak yazılır (÷100).
    if (o.type === 'P1X' || o.type === 'PCS') {
      const p1x = o.amount == null ? NaN : Number(o.amount);
      return Number.isFinite(p1x) ? sanalDolarMetni(p1x, dil) : soz.bilinmeyenTutar;
    }
    // Tanınmayan tip: SÖYLENİR, yutulmaz.
    return `${adet}${String(o.type ?? soz.bilinmeyenTip)}`;
  });
  return parcalar.join(' + ');
}

/**
 * Bildirim yuvası için iki dilli özet (`periyotEtiketi` deseni): değer yerel
 * haritasıdır, `renderString` cihazın diline göre çözer.
 */
export function odulOzetiYerel(rewards: unknown, adlar?: ReadonlyMap<string, string>): Readonly<Record<string, string>> {
  return { 'tr-TR': odulOzeti(rewards, 'tr', adlar), 'en-US': odulOzeti(rewards, 'en', adlar) };
}

/**
 * Ödül listesindeki ITEM kodlarını toplar — çağıran TEK sorguyla adları
 * getirsin diye (kademe başına sorgu değil; N+1 dersi `getOfferRail`).
 */
export function odulItemKodlari(rewards: unknown): string[] {
  if (!Array.isArray(rewards)) return [];
  const kodlar = new Set<string>();
  for (const r of rewards) {
    const o = (r ?? {}) as { type?: unknown; itemCode?: unknown };
    if (o.type === 'ITEM' && typeof o.itemCode === 'string' && o.itemCode) kodlar.add(o.itemCode);
  }
  return [...kodlar];
}
