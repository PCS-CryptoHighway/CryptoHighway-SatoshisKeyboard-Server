import { sanalDolarMetni } from '../sk-cekirdek/para.rules';
import type { TrainBildirimMetni, TrainDil } from './bildirim';
import type { TrainTurDurumu } from './kalip.arayuz';

// ─── Metin (zil satırları; ders metni değil — i18n `train.json` TS-3'te) ────

/**
 * İşaretli sanal $ (KARAR 52 · `SANAL-DOLAR-ISTEMCI-KURALI.md` `isaretli`):
 * tutar `sanalDolarMetni`den, oyuncunun dilinde — EN `+$1,234.50` · TR
 * `+$1.234,50` · `-$0,75`; sıfırda `+`. Önceki yerel `dolar()` iki dilde
 * en-US ve grupsuz basıyordu (`+$1234.50`), TR bildirimde nokta ondalık.
 */
export function isaretliSanalDolar(p1x: number, dil: TrainDil): string {
  const m = sanalDolarMetni(p1x, dil);
  return m.startsWith('-') || m === '—' ? m : `+${m}`;
}

/** Canlı dil rol terimi, oyuncunun dilinde (TR rozeti `SANAL $` ile aynı ad). */
const ROL_TERIMI: Record<TrainDil, string> = { en: 'VIRTUAL $', tr: 'sanal $' };

/**
 * Tur kapanış zili. Tutar `$`ı bir kez taşır (KARAR 52 g); rol terimi Canlı
 * dil eki olarak `·` ile ayrı durur — eski `+$12.50 VIRTUAL $` hem birimi iki
 * kez yazıyordu hem sonda rol terimi (`tr-para-bicimi` `sondaSanal`) taşıyordu.
 * Rol terimi oyuncunun dilinde: EN "VIRTUAL $", TR "sanal $" (TR rozeti SANAL $
 * ile aynı ad; KARAR 57 bir rol her TR yüzeyde tek kelime · 10-08).
 */
export function zilMetni(tur: { sira: number; netP1x: bigint | null }, dersId: string, durum: TrainTurDurumu): Record<TrainDil, TrainBildirimMetni> {
  if (durum === 'VOID') {
    return {
      en: { baslik: 'VOID · market data unavailable', govde: `${dersId} · round ${tur.sira}` },
      tr: { baslik: 'VOID · piyasa verisi alınamadı', govde: `${dersId} · tur ${tur.sira}` },
    };
  }
  const net = (dil: TrainDil) => (tur.netP1x === null ? '' : ` · net ${isaretliSanalDolar(Number(tur.netP1x), dil)} · ${ROL_TERIMI[dil]}`);
  return {
    en: { baslik: 'Train · round closed', govde: `${dersId} · round ${tur.sira}${net('en')}` },
    tr: { baslik: 'Train · tur kapandı', govde: `${dersId} · tur ${tur.sira}${net('tr')}` },
  };
}
