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
 */
export function odulOzeti(rewards: unknown): string {
  if (!Array.isArray(rewards) || rewards.length === 0) return 'ÖDÜL TANIMSIZ';
  const parcalar = rewards.map(r => {
    const o = (r ?? {}) as { type?: unknown; amount?: unknown; itemCode?: unknown };
    // ⚠ `adet` YALNIZ item'a: para birimlerinde miktar zaten SATIRIN KENDİSİ.
    // İlk yazımda ikisine de uygulanmıştı → "500× 500 Gold". M0 yakaladı.
    const adet = typeof o.amount === 'number' && o.amount > 1 ? `${o.amount}× ` : '';
    if (o.type === 'ITEM' && typeof o.itemCode === 'string') return `${adet}${o.itemCode}`;
    if (o.type === 'GOLD') return `${o.amount ?? '?'} Gold`;
    if (o.type === 'P1X' || o.type === 'PCS') return `${o.amount ?? '?'} P1X`;
    // Tanınmayan tip: SÖYLENİR, yutulmaz.
    return `${adet}${String(o.type ?? 'BİLİNMEYEN')}`;
  });
  return parcalar.join(' + ');
}
