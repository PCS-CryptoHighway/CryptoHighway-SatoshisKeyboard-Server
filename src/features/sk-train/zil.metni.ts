import trainEn from '../../content/sk/i18n/en/train.json';
import trainTr from '../../content/sk/i18n/tr/train.json';
import { isaretliSanalDolarMetni, pnlSanalDolarMetni } from '../sk-cekirdek/para.rules';
import { sayiMetni } from '../sk-cekirdek/sayi.rules';
import type { TrainBildirimMetni, TrainDil } from './bildirim';
import type { TrainTurDurumu } from './kalip.arayuz';
import type { CumleDegeri, CumleSatiri } from './sonuc.cumlesi';

// ─── Metin (zil satırları; ders metni değil — i18n `train.json` TS-3'te) ────

/**
 * İşaretli sanal $ (KARAR 52 · `SANAL-DOLAR-ISTEMCI-KURALI.md` `isaretli`):
 * tutar `isaretliSanalDolarMetni`den, oyuncunun dilinde — EN `+$1,234.50` · TR
 * `+$1.234,50` · `-$0,75`; sıfırda `+`. Önceki yerel `dolar()` iki dilde
 * en-US ve grupsuz basıyordu (`+$1234.50`), TR bildirimde nokta ondalık.
 */
export function isaretliSanalDolar(p1x: number, dil: TrainDil): string {
  return isaretliSanalDolarMetni(p1x, dil);
}

/**
 * PnL sanal $ (#506 · iOS `SKSanalDolar.pnl`): `isaretliSanalDolar` ile aynı,
 * cent'e sıfır yuvarlanan tutar işaretsiz `$0,00`. Zilin bastığı her tutar
 * bir sonuç tutarıdır (tur net'i, funding, sonuç cümlesinin net/ücret/en
 * kötü değeri) → PnL biçimi; `+$0,00` oyuncuya kâr gibi okunuyordu.
 */
export function pnlSanalDolar(p1x: number, dil: TrainDil): string {
  return pnlSanalDolarMetni(p1x, dil);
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
  const net = (dil: TrainDil) => (tur.netP1x === null ? '' : ` · net ${pnlSanalDolar(Number(tur.netP1x), dil)} · ${ROL_TERIMI[dil]}`);
  return {
    en: { baslik: 'Train · round closed', govde: `${dersId} · round ${tur.sira}${net('en')}` },
    tr: { baslik: 'Train · tur kapandı', govde: `${dersId} · tur ${tur.sira}${net('tr')}` },
  };
}

// ─── Olay zili (R3-PLAN (c): P04 bölge olayı) ───────────────────────────────

/** i18n `train` kataloğu (düz anahtar → metin); `train:` önekli cümle anahtarı buradan çözülür. */
const TRAIN_KATALOGU: Record<TrainDil, Readonly<Record<string, string>>> = { en: trainEn, tr: trainTr };
const TRAIN_ONEKI = 'train:';

/** `train:` i18n anahtarının oyuncunun dilindeki metni; öneksiz ya da katalogda yoksa null (ham anahtar basılmaz). */
const katalogMetni = (anahtar: string, dil: TrainDil): string | null =>
  anahtar.startsWith(TRAIN_ONEKI) ? TRAIN_KATALOGU[dil][anahtar.slice(TRAIN_ONEKI.length)] ?? null : null;

/** X63: `onEtiket` varsa değerin önüne adı + bir boşluk (`sinir` emsali); ad çözülmezse satır yazılmaz (null). */
function degerMetni(d: CumleDegeri, dil: TrainDil): string | null {
  const m = cipDegerMetni(d, dil);
  if (m === null || d.onEtiket === undefined) return m;
  const ad = katalogMetni(d.onEtiket, dil);
  return ad === null ? null : `${ad} ${m}`;
}

/** Değer türünün oyuncunun dilindeki metni; bu yolun biçimlemediği tür null (uydurma biçim yok). */
function cipDegerMetni(d: CumleDegeri, dil: TrainDil): string | null {
  if (d.deger === null) return '—';
  const hane = { min: d.ondalik, max: d.ondalik };
  switch (d.tur) {
    case 'metin': return String(d.deger);
    // X63: `etiket` = `train:` i18n anahtarı → oyuncunun dilindeki ad; katalogda yoksa null (ham anahtar basılmaz).
    case 'etiket': return typeof d.deger === 'string' ? katalogMetni(d.deger, dil) : null;
    case 'sayi': return typeof d.deger === 'number' ? sayiMetni(d.deger, dil, hane) : null;
    case 'fiyat': return typeof d.deger === 'number' ? `$${sayiMetni(d.deger, dil, hane)}` : null;
    // S-P08 · funding zili: işaretli P1X, tur zilinin net biçimi — PnL (#506 `pnl`: sıfır işaretsiz)
    case 'para': return typeof d.deger === 'number' ? pnlSanalDolar(d.deger, dil) : null;
    default: return null;
  }
}

/**
 * Cümle satırının metni (`{{ad}}` → değer): `train:` anahtarı i18n kataloğundan, öteki ders JSON'u
 * `sonucCumleleri`nden. Şablon ya da değer eksikse null — satır uydurma metinle yazılmaz.
 */
export function cumleMetni(c: CumleSatiri, dersCumleleri: Readonly<Record<string, string>> | undefined, dil: TrainDil): string | null {
  const sablon = c.anahtar.startsWith(TRAIN_ONEKI) ? TRAIN_KATALOGU[dil][c.anahtar.slice(TRAIN_ONEKI.length)] : dersCumleleri?.[c.anahtar];
  if (!sablon) return null;
  let eksik = false;
  const metin = sablon.replace(/\{\{(\w+)\}\}/g, (_, ad: string) => {
    const d = c.degerler[ad];
    const m = d ? degerMetni(d, dil) : null;
    if (m === null) eksik = true;
    return m ?? '';
  });
  return eksik ? null : metin;
}

/**
 * Olay zili: başlık `Train · <ders>` (tur zilinin önekiyle aynı; yeni bayt yok), gövde olayın cümlesi.
 * İki dilden biri çözülmezse null.
 */
export function olayZilMetni(
  cumle: CumleSatiri, dersId: string, dersCumleleri: Readonly<Record<TrainDil, Readonly<Record<string, string>>>> | undefined,
): Record<TrainDil, TrainBildirimMetni> | null {
  const en = cumleMetni(cumle, dersCumleleri?.en, 'en');
  const tr = cumleMetni(cumle, dersCumleleri?.tr, 'tr');
  if (en === null || tr === null) return null;
  return { en: { baslik: `Train · ${dersId}`, govde: en }, tr: { baslik: `Train · ${dersId}`, govde: tr } };
}
