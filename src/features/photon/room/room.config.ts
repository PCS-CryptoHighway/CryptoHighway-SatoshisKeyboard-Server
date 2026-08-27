import { Decimal } from '@prisma/client/runtime/library';
import { OrderSpec, SortFieldConfig } from '../../../utils/keyset-helpers';

export const ROOM_SORT_CFG: SortFieldConfig[] = [
  { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const ROOM_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'createdAt', dir: 'desc' },
  { key: 'id', dir: 'desc' },
];

export const TIER_BASE_REWARD_USD: Record<'TIER_1' | 'TIER_2' | 'TIER_3', Decimal> = {
  TIER_1: new Decimal(1), // örnek
  TIER_2: new Decimal(2),
  TIER_3: new Decimal(5),
};

/**
 * MADENCİLİK BEKLEME SÜRESİ — ödül basan bir eyleme TABAN cadence.
 *
 * 🔴 `Participant.lastMinedAt` şemada VARDI ve HİÇ OKUNMUYORDU (ölçüldü:
 * 0 isabet). Alan tam olarak bu iş için konmuş ve hiç bağlanmamış — yani
 * `mine` istendiği kadar hızlı çağrılabiliyordu ve her çağrı TÜM oyunculara
 * para basıyordu.
 *
 * ⚠ SAYI UYDURULMADI ama TASARIM KARARI DA DEĞİL — bir TABAN:
 * · Bu bir tap-frekans oyunu değil (LFA'nın 100/sn kovası oraya ait).
 *   Madencilik bir KAYNAK eylemidir; saniyede onlarca kez yapılması
 *   oyunun kendi temposuyla çelişir.
 * · 1000 ms, insan temposunun ÜSTÜNDE bir tavan değil ALTINDA bir taban:
 *   amaç oyuncuyu yavaşlatmak değil, OTOMATİK bir döngüyü engellemek.
 * · Gerçek tempo bir TASARIM kararıdır ve bu sabit onun yeridir; bugünkü
 *   değeri "güvenli taban", tasarım gelince buradan değişir.
 *
 * ⚠ Ve bu, API anahtarı hız sınırının YERİNE GEÇMEZ: o altyapı katmanı
 * (anahtar başına), bu oyun katmanı (oyuncu başına). İkisi ayrı soruya
 * cevap verir.
 */
export const MINE_COOLDOWN_MS = 1000;
