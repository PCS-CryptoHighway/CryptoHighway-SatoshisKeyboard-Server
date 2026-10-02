/**
 * TRAIN · TS-1 TUR MAKİNESİ + WORKER + MUM HATTI (2026-10-02, dal `sk-train-tur`)
 * — TRAIN-MIMARI-NOTU §3.4 · §3.6–§3.8 · §7 · DERSLER KARAR 5 · 9 · 12 · 14c · 32 · 33.
 *
 *  M — DB tur makinesi: sefer idempotent · idemKey · MARKET_OFFLINE · kapanmamış
 *      mum · KAPANDI + sefer · terminal no-op · izinsiz geçiş geri alınır ·
 *      hedef tur / IFLAS · VOID · tur içi karar · oyuncu yokken kaçırma ·
 *      eşzamanlı işleme tek kez.
 *  E — ikiz eşdeğerliği: aynı gerçek mumlarla `BellekTurMotoru` ↔ DB servisi.
 *  G — mum hattı (saat enjekte): sınır + 5 sn · kapanmamış mum kaynaktan gelse
 *      de verilmez · kopuş → aralıklı deneme → geri dolum sırayla · borsa
 *      boşluğu atlanmaz · 3 deneme sonra VOID · kalıp kusuru VOID değildir.
 *  B — bildirim (DB): günde 1 push (UTC) · aksiyon olmayan push almaz · olay
 *      başına tek satır · tercih / cihaz yok → yalnız zil · eşzamanlı iki olay
 *      tek push · oyuncu harekete geçince bekleyen push iptal.
 *  C — canlı fiyat (Redis 6422, kendi önek): şimdiden önceki son tik.
 *  U — uçlar (supertest): bayrak 404 · liste/detay · sefer 201/200 ·
 *      LESSON_LOCKED · MARKET_OFFLINE · Idempotency-Key · başkasının seferi 404.
 *  K — kalıp kaydı (dizinden) · worker tikle · run-worker satırı.
 *
 * TS-1b (B1–B8):
 *  J — kayıpsız JSON (ham SQL ::jsonb; Prisma Json yazımı 16 haneye kırpar).
 *  D — tur içi kararın canlı fiyat bayrağı (P06 bırakma 409 değil).
 *  H — TS-5 kancaları: commit'ten sonra, geçişi yapan işlem bir kez.
 *  O — kopuş yüklemi her tikte ("-" aralık dahil) → VOID offline.
 *  S — sonKapanmisMumlar: önbelleksiz, sınır + 5 sn hizalı · LESSON_NOT_READY.
 *  W — 1m worker (gerçek 1m mumlar).
 *  A — örnek akışı + aggTrades: sayfalama, mum içi gerçek sıra, boşluk
 *      doldurma, VOID "veri yok" (gerçek PAXG/BTC verisi, aşağıda).
 *
 * Mumlar UYDURMA DEĞİL: `vektorler/atr.json` — AT5HM347 penceresinin gerçek
 * Binance BTCUSDT 15m mumları (TS-0). Ders/kalıp fikstürleri TEST İKİZİDİR
 * (ürün dersi TS-3, ürün kalıbı TS-2x).
 */
import { Prisma } from '@prisma/client';
import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import type { Mum } from '../../src/features/market/klines.service';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { GUNLUK_PUSH_BUTCESI, bekleyenPushuIptalEt, bildir, zilAnahtari, type TrainBildirimi } from '../../src/features/sk-train/bildirim';
import { redisCanliFiyat, redisCanliOrnekler, sembolTabani } from '../../src/features/sk-train/canli.fiyat';
import { trainIcerigiOku, trainSemaJson, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici';
import {
  BellekTurMotoru,
  TrainHatasi,
  bitenDeneyimMi,
  dolumUcretiP1x,
  sayiSabiti,
  type CanliFiyat,
  type DersSabitleri,
} from '../../src/features/sk-train/kalip.arayuz';
import {
  AGG_PENCERE_MS,
  GERI_DOLUM_DENEME,
  MUM_GECIKME_MS,
  MumHatti,
  ORNEK_ARALIGI,
  ORNEK_DENEME_ARALIGI_MS,
  ORNEK_GECIKME_MS,
  VOID_NEDENI,
  binanceIslemKaydi,
  denemeAraligiMs,
  kapanmisMumlar,
  ornekMi,
  sonHazirMumMs,
  sonKapanmisMumlar,
  type AggIstegi,
  type FiyatOrnegi,
  type IslemKaydiKaynagi,
  type MumKaynagi,
} from '../../src/features/sk-train/mum.service';
import { SK_TRAIN_BAYRAGI } from '../../src/features/sk-train/train.route';
import {
  KOPUS_VOID_NEDENI,
  TRAIN_WS_OLAYI,
  TurServisi,
  herkeseAcikSonuc,
  kaliplariYukle,
  motorOku,
  turServisiniKur,
  varsayilanKancalar,
  type KayitliKalip,
  type TurOrtami,
} from '../../src/features/sk-train/tur.service';
import { tikle } from '../../src/workers/sk-train.worker';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

const KOK = path.join(__dirname, '../..');
const IV = 15 * 60_000;

// ─── Gerçek mumlar (TS-0 vektörü) ───────────────────────────────────────────

type AtrVektoru = { mumlar: Array<[number, string, string, string, string, number]> };
const VEKTOR = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/atr.json'), 'utf-8')) as AtrVektoru;
const MUMLAR: Mum[] = VEKTOR.mumlar.map(([openTime, o, h, l, c, closeTime]) => ({
  openTime, open: Number(o), high: Number(h), low: Number(l), close: Number(c), volume: 0, closeTime,
}));
const C = (i: number) => MUMLAR[i]!;

/**
 * GERÇEK 1m mumlar + aggTrades (TS-1b): data-api.binance.vision `/api/v3/klines`
 * (1m, 2026-10-01T22:00Z'den) ve `/api/v3/aggTrades` (PAXGUSDT, aynı 10 dk),
 * alındı 2026-10-02T01:35Z. Satır: mum [açılış, o, h, l, c, kapanış] ·
 * işlem [a, p, q, T]. Ölçüm: 9/9 dakikada aggTrades'ten kurulan OHLC = mum
 * OHLC; 22:09'da işlem YOK (mum önceki kapanışı taşır).
 */
const GERCEK_1M = {
  btc1m: [[1790892000000,"84544.99000000","84603.96000000","84537.12000000","84603.96000000",1790892059999],[1790892060000,"84603.97000000","84648.01000000","84603.97000000","84648.01000000",1790892119999],[1790892120000,"84648.00000000","84719.51000000","84648.00000000","84708.16000000",1790892179999],[1790892180000,"84708.15000000","84719.82000000","84699.99000000","84702.03000000",1790892239999],[1790892240000,"84702.02000000","84732.43000000","84675.72000000","84732.43000000",1790892299999],[1790892300000,"84732.42000000","84780.00000000","84732.42000000","84758.10000000",1790892359999],[1790892360000,"84758.10000000","84762.69000000","84742.99000000","84756.01000000",1790892419999],[1790892420000,"84756.01000000","84781.15000000","84752.61000000","84752.61000000",1790892479999],[1790892480000,"84752.61000000","84752.62000000","84719.81000000","84719.82000000",1790892539999],[1790892540000,"84719.82000000","84723.37000000","84693.19000000","84693.20000000",1790892599999],[1790892600000,"84693.20000000","84788.01000000","84693.19000000","84788.00000000",1790892659999],[1790892660000,"84788.00000000","84788.01000000","84763.33000000","84770.38000000",1790892719999],[1790892720000,"84770.01000000","84782.01000000","84752.00000000","84769.87000000",1790892779999],[1790892780000,"84769.87000000","84769.88000000","84754.00000000","84754.01000000",1790892839999],[1790892840000,"84754.01000000","84762.01000000","84748.59000000","84748.60000000",1790892899999],[1790892900000,"84748.59000000","84748.60000000","84722.92000000","84726.00000000",1790892959999],[1790892960000,"84726.01000000","84737.38000000","84725.71000000","84725.72000000",1790893019999],[1790893020000,"84725.72000000","84769.74000000","84725.71000000","84769.74000000",1790893079999],[1790893080000,"84769.74000000","84769.74000000","84733.63000000","84733.64000000",1790893139999],[1790893140000,"84733.63000000","84743.56000000","84728.74000000","84734.79000000",1790893199999],[1790893200000,"84734.79000000","84736.77000000","84709.18000000","84709.19000000",1790893259999],[1790893260000,"84709.19000000","84750.00000000","84709.18000000","84750.00000000",1790893319999],[1790893320000,"84749.99000000","84751.76000000","84749.99000000","84751.76000000",1790893379999],[1790893380000,"84751.75000000","84751.76000000","84711.23000000","84718.60000000",1790893439999],[1790893440000,"84718.60000000","84733.53000000","84718.60000000","84733.52000000",1790893499999],[1790893500000,"84733.53000000","84736.01000000","84728.01000000","84728.02000000",1790893559999],[1790893560000,"84728.02000000","84737.56000000","84728.01000000","84737.56000000",1790893619999],[1790893620000,"84737.55000000","84737.56000000","84717.59000000","84717.59000000",1790893679999],[1790893680000,"84717.59000000","84717.61000000","84717.59000000","84717.61000000",1790893739999],[1790893740000,"84717.61000000","84717.61000000","84702.34000000","84702.34000000",1790893799999],[1790893800000,"84702.34000000","84702.35000000","84686.40000000","84695.50000000",1790893859999],[1790893860000,"84695.49000000","84710.01000000","84695.49000000","84710.01000000",1790893919999],[1790893920000,"84710.00000000","84714.01000000","84705.36000000","84705.37000000",1790893979999],[1790893980000,"84705.36000000","84708.01000000","84659.46000000","84659.47000000",1790894039999],[1790894040000,"84659.47000000","84668.40000000","84659.47000000","84668.39000000",1790894099999],[1790894100000,"84668.39000000","84736.01000000","84668.39000000","84736.00000000",1790894159999],[1790894160000,"84736.00000000","84743.61000000","84734.40000000","84734.40000000",1790894219999],[1790894220000,"84734.41000000","84758.28000000","84734.41000000","84758.27000000",1790894279999],[1790894280000,"84758.28000000","84785.07000000","84758.27000000","84785.06000000",1790894339999],[1790894340000,"84785.06000000","84785.07000000","84767.40000000","84767.40000000",1790894399999]],
  paxg1m: [[1790892000000,"4186.01000000","4186.92000000","4185.75000000","4185.75000000",1790892059999],[1790892060000,"4185.75000000","4185.75000000","4185.18000000","4185.60000000",1790892119999],[1790892120000,"4185.60000000","4185.90000000","4185.60000000","4185.90000000",1790892179999],[1790892180000,"4185.90000000","4185.91000000","4185.15000000","4185.15000000",1790892239999],[1790892240000,"4185.15000000","4185.15000000","4183.96000000","4184.31000000",1790892299999],[1790892300000,"4184.31000000","4185.36000000","4184.31000000","4185.36000000",1790892359999],[1790892360000,"4185.35000000","4185.35000000","4184.87000000","4185.17000000",1790892419999],[1790892420000,"4184.59000000","4184.94000000","4184.59000000","4184.93000000",1790892479999],[1790892480000,"4184.93000000","4184.93000000","4184.93000000","4184.93000000",1790892539999],[1790892540000,"4184.93000000","4184.93000000","4184.93000000","4184.93000000",1790892599999]],
  paxgAgg: [[37368326,"4186.01000000","1.30630000",1790892000581],[37368327,"4186.06000000","0.24270000",1790892000729],[37368328,"4186.07000000","0.70000000",1790892000729],[37368329,"4186.40000000","0.04320000",1790892000730],[37368330,"4186.40000000","0.02020000",1790892000730],[37368331,"4186.40000000","0.01020000",1790892000730],[37368332,"4186.40000000","0.19680000",1790892000730],[37368333,"4186.40000000","0.04760000",1790892000730],[37368334,"4186.45000000","0.02720000",1790892000731],[37368335,"4186.55000000","0.01980000",1790892000731],[37368336,"4186.55000000","0.03760000",1790892000731],[37368337,"4186.87000000","0.00940000",1790892000731],[37368338,"4186.92000000","0.00870000",1790892000937],[37368339,"4186.84000000","0.20000000",1790892001442],[37368340,"4186.84000000","0.10000000",1790892001442],[37368341,"4186.71000000","0.00530000",1790892003125],[37368342,"4186.72000000","0.01320000",1790892004111],[37368343,"4186.72000000","0.00800000",1790892006828],[37368344,"4186.72000000","0.00800000",1790892007053],[37368345,"4186.71000000","0.00530000",1790892007131],[37368346,"4186.72000000","0.01740000",1790892009561],[37368347,"4186.71000000","0.00520000",1790892010134],[37368348,"4186.71000000","0.00610000",1790892014137],[37368349,"4186.71000000","0.02020000",1790892017463],[37368350,"4186.44000000","0.47790000",1790892017468],[37368351,"4186.44000000","0.02020000",1790892017688],[37368352,"4186.00000000","0.00570000",1790892033762],[37368353,"4186.00000000","0.02330000",1790892034767],[37368354,"4186.01000000","0.00190000",1790892035850],[37368355,"4186.00000000","0.00460000",1790892036162],[37368356,"4186.01000000","0.00140000",1790892038844],[37368357,"4186.00000000","0.00500000",1790892039166],[37368358,"4186.00000000","0.00590000",1790892043168],[37368359,"4186.00000000","0.00580000",1790892047170],[37368360,"4186.00000000","0.00540000",1790892051173],[37368361,"4186.00000000","0.00460000",1790892055175],[37368362,"4186.00000000","0.01130000",1790892056364],[37368363,"4185.92000000","0.02630000",1790892056364],[37368364,"4185.75000000","0.06240000",1790892056364],[37368365,"4185.75000000","0.00430000",1790892058784],[37368366,"4185.75000000","0.00550000",1790892062182],[37368367,"4185.75000000","0.00540000",1790892066185],[37368368,"4185.75000000","0.00520000",1790892070189],[37368369,"4185.75000000","0.35750000",1790892070237],[37368370,"4185.75000000","0.00280000",1790892074197],[37368371,"4185.64000000","0.47800000",1790892075361],[37368372,"4185.19000000","0.88200000",1790892079870],[37368373,"4185.18000000","0.00260000",1790892100806],[37368374,"4185.18000000","0.04610000",1790892101811],[37368375,"4185.60000000","0.00510000",1790892103221],[37368376,"4185.60000000","0.00580000",1790892106222],[37368377,"4185.60000000","0.00640000",1790892110225],[37368378,"4185.60000000","0.10000000",1790892110357],[37368379,"4185.60000000","0.00500000",1790892113228],[37368380,"4185.60000000","0.00490000",1790892116229],[37368381,"4185.60000000","0.00460000",1790892119232],[37368382,"4185.60000000","0.00450000",1790892122234],[37368383,"4185.61000000","0.01050000",1790892122798],[37368384,"4185.60000000","0.10000000",1790892129641],[37368385,"4185.60000000","0.20000000",1790892129641],[37368386,"4185.60000000","0.00560000",1790892131238],[37368387,"4185.60000000","0.00460000",1790892134244],[37368388,"4185.60000000","0.00430000",1790892137245],[37368389,"4185.60000000","0.00480000",1790892140247],[37368390,"4185.60000000","0.00470000",1790892143248],[37368391,"4185.60000000","0.00430000",1790892146250],[37368392,"4185.60000000","0.00430000",1790892149251],[37368393,"4185.80000000","0.00450000",1790892152252],[37368394,"4185.80000000","0.00510000",1790892156254],[37368395,"4185.80000000","0.00450000",1790892159261],[37368396,"4185.81000000","0.00140000",1790892159931],[37368397,"4185.80000000","0.35800000",1790892161161],[37368398,"4185.80000000","0.00610000",1790892163263],[37368399,"4185.80000000","0.00580000",1790892167266],[37368400,"4185.90000000","0.00530000",1790892171273],[37368401,"4185.90000000","0.00450000",1790892174276],[37368402,"4185.90000000","0.00530000",1790892178277],[37368403,"4185.90000000","0.00550000",1790892182280],[37368404,"4185.91000000","1.19440000",1790892185443],[37368405,"4185.90000000","0.00590000",1790892186280],[37368406,"4185.90000000","0.00560000",1790892189283],[37368407,"4185.90000000","0.00550000",1790892192284],[37368408,"4185.90000000","0.00490000",1790892195285],[37368409,"4185.91000000","0.00230000",1790892195553],[37368410,"4185.90000000","0.00550000",1790892197286],[37368411,"4185.90000000","0.00430000",1790892200286],[37368412,"4185.90000000","0.00510000",1790892203292],[37368413,"4185.90000000","0.02020000",1790892203896],[37368414,"4185.90000000","0.00250000",1790892203900],[37368415,"4185.15000000","0.00580000",1790892209884],[37368416,"4185.15000000","0.00540000",1790892210888],[37368417,"4185.15000000","0.00520000",1790892213299],[37368418,"4185.15000000","0.00500000",1790892216300],[37368419,"4185.15000000","0.00570000",1790892220304],[37368420,"4185.15000000","0.00460000",1790892223306],[37368421,"4185.15000000","0.00540000",1790892227312],[37368422,"4185.15000000","0.00440000",1790892230313],[37368423,"4185.15000000","0.00550000",1790892234315],[37368424,"4185.15000000","0.00550000",1790892238320],[37368425,"4185.15000000","0.00500000",1790892242322],[37368426,"4185.15000000","0.70880000",1790892243910],[37368427,"4185.13000000","0.02630000",1790892243910],[37368428,"4185.02000000","0.10000000",1790892243910],[37368429,"4185.00000000","0.02020000",1790892243912],[37368430,"4185.00000000","0.10000000",1790892243912],[37368431,"4185.00000000","0.02030000",1790892243913],[37368432,"4184.31000000","0.07980000",1790892243920],[37368433,"4184.29000000","0.00180000",1790892243920],[37368434,"4184.14000000","0.31840000",1790892243920],[37368435,"4183.96000000","0.00600000",1790892250912],[37368436,"4183.96000000","0.00920000",1790892251922],[37368437,"4183.96000000","0.00570000",1790892253329],[37368438,"4183.96000000","0.00580000",1790892256333],[37368439,"4183.96000000","0.00500000",1790892259333],[37368440,"4183.96000000","0.00560000",1790892262335],[37368441,"4183.96000000","0.35820000",1790892264032],[37368442,"4183.96000000","0.00480000",1790892265335],[37368443,"4183.96000000","0.00550000",1790892268338],[37368444,"4183.96000000","0.00600000",1790892271339],[37368445,"4183.96000000","0.00520000",1790892274341],[37368446,"4183.96000000","0.00540000",1790892277343],[37368447,"4183.96000000","0.00440000",1790892280343],[37368448,"4183.96000000","0.00530000",1790892283345],[37368449,"4183.96000000","0.00520000",1790892286346],[37368450,"4183.96000000","0.00470000",1790892289348],[37368451,"4183.96000000","0.00500000",1790892292351],[37368452,"4183.97000000","0.05270000",1790892294814],[37368453,"4183.97000000","0.04700000",1790892294817],[37368454,"4183.97000000","0.04700000",1790892294817],[37368455,"4183.97000000","0.04700000",1790892294817],[37368456,"4183.97000000","0.00860000",1790892294820],[37368457,"4183.97000000","0.03040000",1790892294822],[37368458,"4183.97000000","0.03870000",1790892294822],[37368459,"4184.31000000","0.01250000",1790892299854],[37368460,"4184.31000000","0.01030000",1790892306751],[37368461,"4184.31000000","0.01720000",1790892306761],[37368462,"4184.31000000","0.18550000",1790892306761],[37368463,"4184.31000000","0.15210000",1790892306761],[37368464,"4184.31000000","0.03590000",1790892306762],[37368465,"4184.31000000","0.18990000",1790892306766],[37368466,"4184.31000000","0.19900000",1790892306766],[37368467,"4184.31000000","0.02530000",1790892306766],[37368468,"4184.77000000","0.06560000",1790892313017],[37368469,"4185.19000000","0.04700000",1790892313019],[37368470,"4185.19000000","0.04700000",1790892313019],[37368471,"4185.19000000","0.04700000",1790892313020],[37368472,"4185.36000000","0.00130000",1790892330736],[37368473,"4185.36000000","0.04700000",1790892349089],[37368474,"4185.36000000","0.04700000",1790892349089],[37368475,"4185.36000000","0.04700000",1790892349090],[37368476,"4185.35000000","1.08760000",1790892367661],[37368477,"4185.18000000","0.00230000",1790892383655],[37368478,"4185.18000000","1.16840000",1790892392606],[37368479,"4184.88000000","0.35580000",1790892392606],[37368480,"4184.87000000","0.48830000",1790892392606],[37368481,"4185.17000000","1.26290000",1790892393792],[37368482,"4185.17000000","0.15840000",1790892396844],[37368483,"4185.17000000","0.14100000",1790892398024],[37368484,"4185.17000000","1.14140000",1790892398125],[37368485,"4184.59000000","0.00830000",1790892421011],[37368486,"4184.59000000","0.07710000",1790892421017],[37368487,"4184.59000000","0.00580000",1790892425423],[37368488,"4184.59000000","0.07540000",1790892427649],[37368489,"4184.80000000","0.00640000",1790892472291],[37368490,"4184.80000000","0.12490000",1790892472294],[37368491,"4184.81000000","0.21950000",1790892476177],[37368492,"4184.94000000","0.00110000",1790892476177],[37368493,"4184.93000000","0.00550000",1790892476449],[37368494,"4184.93000000","0.00820000",1790892479452],[37368495,"4184.93000000","0.00690000",1790892482454],[37368496,"4184.93000000","0.00590000",1790892485454],[37368497,"4184.93000000","0.00710000",1790892488456],[37368498,"4184.93000000","0.00730000",1790892491457],[37368499,"4184.93000000","0.00630000",1790892494459],[37368500,"4184.93000000","0.00580000",1790892497460],[37368501,"4184.93000000","0.00630000",1790892500468],[37368502,"4184.93000000","0.00690000",1790892503470],[37368503,"4184.93000000","0.00540000",1790892506469],[37368504,"4184.93000000","0.00630000",1790892509473],[37368505,"4184.93000000","0.00530000",1790892512474],[37368506,"4184.93000000","0.00570000",1790892515474],[37368507,"4184.93000000","0.00570000",1790892518476],[37368508,"4184.93000000","0.00600000",1790892521479],[37368509,"4184.93000000","0.00480000",1790892524480],[37368510,"4184.93000000","0.00600000",1790892527483],[37368511,"4184.93000000","0.00430000",1790892528114],[37368512,"4184.93000000","0.02340000",1790892528115]],
};
const mumCevir = ([openTime, o, h, l, c, closeTime]: (string | number)[]): Mum => ({
  openTime: Number(openTime), open: Number(o), high: Number(h), low: Number(l), close: Number(c), volume: 0, closeTime: Number(closeTime),
});
const BTC_1M: Mum[] = GERCEK_1M.btc1m.map(mumCevir);
const PAXG_1M: Mum[] = GERCEK_1M.paxg1m.map(mumCevir);
type AggSatiri = { a: number; p: string; q: string; T: number };
const PAXG_AGG: AggSatiri[] = GERCEK_1M.paxgAgg.map(([a, p, q, T]) => ({ a: Number(a), p: String(p), q: String(q), T: Number(T) }));

// ─── Test ikizi kalıplar (ürün kalıbı DEĞİL) ────────────────────────────────

type DenemeKarari = { esik: number };
type DenemeDurumu = { giris: number };

const seferTanimi = (s: DersSabitleri) => ({ baslangicP1x: sayiSabiti(s, 'BAL'), hedefTur: sayiSabiti(s, 'N'), aralik: '15m', sembol: 'BTCUSDT' });

/** tp-sl ikizi: giriş canlı fiyattan, çıkış eşik çizgisinde (mum high/low), iki dolum %0,1. */
function denemeKalibi(ayar: { kapanistaGecis?: 'BEKLIYOR'; iflasAltiP1x?: number; aralik?: string } = {}): KayitliKalip {
  return {
    id: 'tp-sl-tur',
    canliFiyatGerekir: true,
    seferTanimi,
    dogrula(_s, karar) {
      const k = karar as { esik?: unknown };
      if (typeof k?.esik !== 'number' || !(k.esik > 0)) throw new TrainHatasi('INVALID_DECISION', 'esik');
      return { esik: k.esik } satisfies DenemeKarari;
    },
    ac(s, _k, canli) {
      const adet = sayiSabiti(s, 'ADET');
      return {
        durum: 'ACIK', sembol: canli!.sembol, aralik: ayar.aralik ?? '15m', durumVerisi: { giris: canli!.fiyat } satisfies DenemeDurumu,
        dolumlar: [{ zamanMs: canli!.zamanMs, fiyat: canli!.fiyat, adet, yon: 'BUY', ucretP1x: dolumUcretiP1x(canli!.fiyat, adet, sayiSabiti(s, 'FEE')), kaynak: 'canli-1s' }],
      };
    },
    ilerlet(s, tur, mumlar) {
      const adet = sayiSabiti(s, 'ADET');
      const { giris } = tur.durumVerisi as DenemeDurumu;
      const { esik } = tur.karar as DenemeKarari;
      for (const m of mumlar) {
        const ust = Math.round(giris * (1 + esik) * 100) / 100;
        const alt = Math.round(giris * (1 - esik) * 100) / 100;
        const cikis = m.high >= ust ? ust : m.low <= alt ? alt : null;
        if (cikis === null) continue;
        if (ayar.kapanistaGecis) return { durum: ayar.kapanistaGecis, dolumlar: [], durumVerisi: tur.durumVerisi };
        const ucret = dolumUcretiP1x(cikis, adet, sayiSabiti(s, 'FEE'));
        const ilk = tur.dolumlar[0]!;
        const net = Math.round((cikis - ilk.fiyat) * adet * 100) - ilk.ucretP1x - ucret;
        return {
          durum: 'KAPANDI', durumVerisi: tur.durumVerisi, netP1x: net,
          dolumlar: [{ zamanMs: m.closeTime, fiyat: cikis, adet, yon: 'SELL', ucretP1x: ucret, kaynak: `mum-${ayar.aralik ?? '15m'}:${m.openTime}` }],
          sonuc: { cikis, mum: m.openTime },
          ...(ayar.iflasAltiP1x !== undefined && net < ayar.iflasAltiP1x ? { seferSonu: 'IFLAS' as const } : {}),
        };
      }
      return { durum: 'ACIK', dolumlar: [], durumVerisi: tur.durumVerisi };
    },
  };
}

/** çağrı ikizi: sunucu BEKLIYOR açar; oyuncu karar verirse ACIK (canlıdan giriş), sonraki mumun kapanışında KAPANDI; oyuncu yoksa mumun kapanışında KACIRILDI_GECERLI. */
function cagriKalibi(): KayitliKalip {
  return {
    id: 'cagri',
    canliFiyatGerekir: true,
    seferTanimi,
    dogrula: () => ({ cagri: 'aralik-kirilimi' }),
    ac: (_s, _k, canli) => ({ durum: 'BEKLIYOR', sembol: canli!.sembol, aralik: '15m', dolumlar: [], durumVerisi: { kararli: false } }),
    kararVer(s, tur, karar, canli) {
      const k = karar as { yon?: unknown };
      if (k?.yon !== 'UP' && k?.yon !== 'DOWN') throw new TrainHatasi('INVALID_DECISION', 'yon');
      if (tur.durum !== 'BEKLIYOR') throw new TrainHatasi('WINDOW_CLOSED', 'window');
      const adet = sayiSabiti(s, 'ADET');
      return {
        durum: 'ACIK', durumVerisi: { kararli: true, yon: k.yon },
        dolumlar: [{ zamanMs: canli!.zamanMs, fiyat: canli!.fiyat, adet, yon: k.yon === 'UP' ? 'BUY' : 'SELL', ucretP1x: dolumUcretiP1x(canli!.fiyat, adet, sayiSabiti(s, 'FEE')), kaynak: 'canli-1s' }],
      };
    },
    ilerlet(s, tur, mumlar) {
      const m = mumlar[0]!;
      if (tur.durum === 'BEKLIYOR') return { durum: 'KACIRILDI_GECERLI', dolumlar: [], durumVerisi: tur.durumVerisi, sonuc: { kacirildi: 'gecerli', mum: m.openTime } };
      const adet = sayiSabiti(s, 'ADET');
      const ilk = tur.dolumlar[0]!;
      const yon = ilk.yon === 'BUY' ? 1 : -1;
      const ucret = dolumUcretiP1x(m.close, adet, sayiSabiti(s, 'FEE'));
      return {
        durum: 'KAPANDI', durumVerisi: tur.durumVerisi, netP1x: Math.round(yon * (m.close - ilk.fiyat) * adet * 100) - ilk.ucretP1x - ucret,
        dolumlar: [{ zamanMs: m.closeTime, fiyat: m.close, adet, yon: ilk.yon === 'BUY' ? 'SELL' : 'BUY', ucretP1x: ucret, kaynak: `mum-15m:${m.openTime}` }],
        sonuc: { mum: m.openTime },
      };
    },
  };
}

// ─── İçerik fikstürü (TEST METNİ — ürün dersi değil) ────────────────────────

type Ders = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const SABITLER = {
  FEE: { deger: 0.001, kaynakIzi: 'UCT88WB1' },
  ADET: { deger: 0.01, kaynakIzi: 'BK69CW0G' },
  BAL: { deger: 1_000_000, kaynakIzi: 'BK69CW0G' },
  N: { deger: 2, kaynakIzi: 'EPPPYHXV' },
  IV: { deger: '15m', kaynakIzi: 'MAVJMJWV' },
};
function ders(id: string, kalip: string, yol: string | null, durum: 'taslak' | 'yayinda', sabitler: Ders = SABITLER): Ders {
  const metin = (dil: 'en' | 'tr') => ({
    baslik: dil === 'en' ? `Test lesson ${id}` : `Deneme dersi ${id}`,
    vaat: dil === 'en' ? 'Two rounds on BTC, 15m candles' : 'BTC üzerinde iki tur, 15m mumlar',
    nasilCalisir: dil === 'en' ? ['Each fill pays a 0.1% fee.'] : ['Her dolum %0,1 ücret öder.'],
    sonucCumleleri: { kar: dil === 'en' ? 'The candle closed above your line.' : 'Mum çizginin üstünde kapandı.' },
  });
  const yayinda = durum === 'yayinda';
  return {
    id, kavramlar: ['T024'], tur: 'KARAR', kalip, yol, durum, durumTr: yayinda ? 'onayli' : 'pending', icerikSurumu: 1, sabitler,
    metin: { en: metin('en'), tr: metin('tr') }, sorular: [],
    telif: yayinda ? { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-10-02' } : { skor: null, bayrakli: null, adIsabeti: null, olcumTarihi: null },
    pilotKaynagi: null,
  };
}

function icerikKur(dersler: Ders[], manifest: Ders): TrainIcerigi {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-train-tur-'));
  fs.mkdirSync(path.join(kok, 'dersler'));
  fs.writeFileSync(path.join(kok, 'sema.json'), JSON.stringify(trainSemaJson()));
  fs.writeFileSync(path.join(kok, 'index.json'), JSON.stringify(manifest));
  for (const d of dersler) fs.writeFileSync(path.join(kok, 'dersler', `${String(d.id).toLowerCase()}.json`), JSON.stringify(d));
  return trainIcerigiOku(kok);
}

const ICERIK = icerikKur(
  [
    ders('X01', 'tp-sl-tur', 'deneme-yolu', 'yayinda'),
    ders('X02', 'cagri', 'deneme-yolu', 'yayinda'),
    ders('X03', 'tp-sl-tur', 'deneme-yolu', 'taslak'),
    ders('X04', 'tp-sl-tur', null, 'yayinda'),
    ders('X05', 'bolge', null, 'yayinda'), // kalıbı kayıtlı değil → oynanamaz
    ders('X06', 'tp-sl-tur', null, 'yayinda', { ...SABITLER, N: { deger: 5, kaynakIzi: 'EPPPYHXV' } }),
    ders('X07', 'zamana-yayma', null, 'yayinda'), // kalıbı varsayılan kayıtta yok (D testleri kaydeder)
    ders('X08', 'likidite', null, 'yayinda'), // "-" aralık (O testleri)
  ],
  {
    surum: 1,
    yollar: [{ id: 'deneme-yolu', ad: { en: 'Test path', tr: 'Deneme yolu' }, sira: 1, dersler: ['X01', 'X02', 'X03'], kapanis: 'X01', rozetId: null }],
    ustalik: { onKosul: 'deneme-yolu', dersler: ['X04'] },
  },
);

// ─── Ortam ──────────────────────────────────────────────────────────────────

let simdi = C(20).openTime;
let canliFiyat: CanliFiyat | null = null;
const yayinlar: Array<{ userId: string; alanlar: Record<string, unknown> }> = [];
const zil: TrainBildirimi[] = [];
const iptaller: string[] = [];
let kaliplar: KayitliKalip[] = [denemeKalibi(), cagriKalibi()];
const kancaCagrilari: Array<[string, string, unknown?]> = [];
let kancaHatasi: Error | null = null;
let islemKaydi: IslemKaydiKaynagi = { getir: async () => null };

const ortam = (): TurOrtami => ({
  db: prisma,
  saat: () => simdi,
  tazeMs: TAZE_MS,
  canli: { son: async () => canliFiyat },
  kaliplar: () => kaliplar,
  icerik: () => ICERIK,
  bildir: async (b) => {
    zil.push(b);
  },
  pushIptal: async (_u, o) => {
    iptaller.push(o);
  },
  yayinla: async (userId, alanlar) => {
    yayinlar.push({ userId, alanlar });
  },
  kancalar: {
    kaynak: 'test',
    turKapanisi: async (id) => {
      kancaCagrilari.push(['turKapanisi', id]);
      if (kancaHatasi) throw kancaHatasi;
    },
    seferSonu: async (id, sc) => {
      kancaCagrilari.push(['seferSonu', id, sc]);
    },
  },
  islemKaydi: { getir: (...a) => islemKaydi.getir(...a) },
});
const svc = new TurServisi(ortam());
/** Canlı fiyat = i. mumun açılışı, yaş 1 sn (saat o mumun açılışı + 1 sn). */
function canliAt(i: number, yasMs = 1_000) {
  simdi = C(i).openTime + 1_000;
  canliFiyat = { sembol: 'BTCUSDT', fiyat: C(i).open, zamanMs: simdi - yasMs };
}

const UID = 'sk_train_tur_oyuncu_01';
const UID2 = 'sk_train_tur_oyuncu_02';

async function kullanici(id: string) {
  await prisma.user.create({
    data: { id, username: `trtur_${id.slice(-2)}`, email: null, isGuest: true, identities: { anonymous: [id] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
}

async function temizle() {
  await prisma.skTrainDolum.deleteMany({});
  await prisma.skTrainTur.deleteMany({});
  await prisma.skTrainSefer.deleteMany({});
  await prisma.skTrainSinyal.deleteMany({});
  await prisma.notificationDelivery.deleteMany({});
  await prisma.deviceToken.deleteMany({});
  await prisma.userNotificationPreference.deleteMany({});
  yayinlar.length = 0;
  zil.length = 0;
  iptaller.length = 0;
  kancaCagrilari.length = 0;
  kancaHatasi = null;
  islemKaydi = { getir: async () => null };
  kaliplar = [denemeKalibi(), cagriKalibi()];
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  await kullanici(UID);
  await kullanici(UID2);
}, 60_000);

afterAll(async () => {
  turServisiniKur(null);
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

beforeEach(async () => {
  await temizle();
  canliAt(20);
});

const turSatiri = (id: string) => prisma.skTrainTur.findUniqueOrThrow({ where: { id }, include: { dolumlar: { orderBy: { zaman: 'asc' } } } });
const seferSatiri = (id: string) => prisma.skTrainSefer.findUniqueOrThrow({ where: { id } });
async function hata(f: () => Promise<unknown>): Promise<TrainHatasi> {
  try {
    await f();
  } catch (h) {
    if (h instanceof TrainHatasi) return h;
    throw h;
  }
  throw new Error('TrainHatasi bekleniyordu');
}

// ═══ M · DB tur makinesi ═══════════════════════════════════════════════════

describe('M · DB tur makinesi', () => {
  it('sefer idempotent: ikinci açılış aynı seferi döner; sefer tanımı kalıptan (bakiye, hedef tur)', async () => {
    const a = await svc.seferAc(UID, 'X01', 'en');
    const b = await svc.seferAc(UID, 'X01', 'en');
    expect([a.yeni, b.yeni]).toEqual([true, false]);
    expect(b.sefer.id).toBe(a.sefer.id);
    expect(a.sefer).toMatchObject({ dersId: 'X01', durum: 'ACIK', baslangicP1x: 1_000_000, bakiyeP1x: 1_000_000, hedefTur: 2, bitenTur: 0, turlar: [], siradakiTur: null });
    expect(await prisma.skTrainSefer.count()).toBe(1);
  });

  it('eşzamanlı iki sefer açılışı tek sefer doğurur (kısmi tekil → açık sefer döner)', async () => {
    const [a, b] = await Promise.all([svc.seferAc(UID, 'X01', 'en'), svc.seferAc(UID, 'X01', 'en')]);
    expect(a.sefer.id).toBe(b.sefer.id);
    expect(await prisma.skTrainSefer.count()).toBe(1);
  });

  it('idemKey: aynı istemci anahtarı ikinci turu açmaz (yan etki yok); anahtarsız iki istek iki tur', async () => {
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const a = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } }, 'anahtar-0001');
    const b = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.009 } }, 'anahtar-0001');
    expect([a.yeni, b.yeni]).toEqual([true, false]);
    expect(b.tur).toEqual(a.tur);
    expect(await prisma.skTrainTur.count()).toBe(1);
    expect(await prisma.skTrainDolum.count()).toBe(1);
    expect(a.tur).toMatchObject({ sira: 1, durum: 'ACIK', oyuncuKarari: true, kararAni: new Date(simdi).toISOString(), karar: { esik: 0.002 }, sonuc: null });
    const c = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } });
    expect(c.tur.sira).toBe(2);
  });

  it('hedef tur: biten + açık tur hedefe ulaşınca yeni tur açılmaz (409 CAMPAIGN_CLOSED)', async () => {
    const s = (await svc.seferAc(UID, 'X01', 'en')).sefer; // N = 2
    await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.02 } });
    await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.02 } });
    const h = await hata(() => svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.02 } }));
    expect([h.kod, h.http, h.ayrinti?.neden]).toEqual(['CAMPAIGN_CLOSED', 409, 'hedef-tur']);
  });

  it('MARKET_OFFLINE: bayat · gelecekten · yok → tur BAŞLAMAZ (409); sınırda (yaş = TAZE_MS) taze', async () => {
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    for (const c of [{ yas: TAZE_MS + 1 }, { yas: -1 }, null]) {
      canliFiyat = c ? { sembol: 'BTCUSDT', fiyat: C(20).open, zamanMs: simdi - c.yas } : null;
      const h = await hata(() => svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } }));
      expect([h.kod, h.http]).toEqual(['MARKET_OFFLINE', 409]);
    }
    expect(await prisma.skTrainTur.count()).toBe(0);
    canliFiyat = { sembol: 'BTCUSDT', fiyat: C(20).open, zamanMs: simdi - TAZE_MS };
    await expect(svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).resolves.toMatchObject({ yeni: true });
  });

  it('geçersiz karar 400 · yanlış kalıp 400 · kapalı sefer 409', async () => {
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    expect((await hata(() => svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: -1 } }))).http).toBe(400);
    expect((await hata(() => svc.turAc(UID, s.id, { kalip: 'cagri', karar: {} }))).kod).toBe('INVALID_DECISION');
    expect((await hata(() => svc.turAc(UID, s.id, { kalip: 'tp-sl-tur' }))).kod).toBe('INVALID_DECISION');
    await prisma.skTrainSefer.update({ where: { id: s.id }, data: { durum: 'BITTI' } });
    expect((await hata(() => svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } }))).kod).toBe('CAMPAIGN_CLOSED');
  });

  it('kapanmamış mum karar vermez; kapanmış mumla KAPANDI (kapanış mumu kesin); terminal tur no-op', async () => {
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } });
    // saat 21. mumun içinde: o mum kapanmadı → kalıba gitmez
    simdi = C(20).openTime + 10 * 60_000;
    await svc.mumlariIsle(tur.id, MUMLAR.slice(20, 21), new Date(simdi));
    let t = await turSatiri(tur.id);
    expect([t.durum, motorOku(t.sonucJson).sonIslenenMumMs, t.acilisMumMs]).toEqual(['ACIK', null, null]);
    // kapanışlar geçti
    simdi = C(40).closeTime + 1;
    await svc.mumlariIsle(tur.id, MUMLAR.slice(20, 50), new Date(simdi));
    t = await turSatiri(tur.id);
    expect(t.durum).toBe('KAPANDI');
    expect(t.kapatan).toBe('SUNUCU');
    expect(t.dolumlar).toHaveLength(2);
    expect(t.ucretP1x).toBe(t.dolumlar[0]!.ucretP1x + t.dolumlar[1]!.ucretP1x);
    const ac = herkeseAcikSonuc(t.sonucJson)!;
    expect(Number(t.kapanisMumMs)).toBe(ac.mum); // kapanış mumu = kalıbın kapattığı mum (sonrası verilmedi)
    expect(Number(t.acilisMumMs)).toBe(C(20).openTime);
    expect(t.kapandi!.getTime()).toBe(simdi);
    const sf = await seferSatiri(s.id);
    expect(sf.bakiyeP1x).toBe(1_000_000n + t.netP1x!);
    expect(sf.bitenTur).toBe(1);
    expect(bitenDeneyimMi(t)).toBe(true);
    // ikinci kez kapanmaz
    const once = JSON.stringify(await turSatiri(tur.id), (_k, v) => (typeof v === 'bigint' ? String(v) : v));
    simdi = C(78).closeTime + 1;
    await svc.mumlariIsle(tur.id, MUMLAR, new Date(simdi));
    await svc.voidEt(tur.id, 'deneme', {}, new Date(simdi));
    expect(JSON.stringify(await turSatiri(tur.id), (_k, v) => (typeof v === 'bigint' ? String(v) : v))).toBe(once);
    expect((await seferSatiri(s.id)).bitenTur).toBe(1);
    // WS: kullanıcıya tek kare; zil: oyuncunun turu sunucuda kapandı → sonuç satırı, push YOK
    expect(yayinlar).toEqual([{ userId: UID, alanlar: { turId: tur.id, seferId: s.id, durum: 'KAPANDI' } }]);
    expect(zil).toHaveLength(1);
    expect(zil[0]).toMatchObject({ userId: UID, olay: `tur:${tur.id}:sonuc`, aksiyon: false });
  });

  it('izinsiz geçiş (ACIK → BEKLIYOR) reddedilir; işlem geri alınır, tur değişmez', async () => {
    kaliplar = [denemeKalibi({ kapanistaGecis: 'BEKLIYOR' })];
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } });
    simdi = C(78).closeTime + 1;
    await expect(svc.mumlariIsle(tur.id, MUMLAR.slice(20), new Date(simdi))).rejects.toThrow(/izinsiz geçiş ACIK → BEKLIYOR/);
    const t = await turSatiri(tur.id);
    expect([t.durum, t.dolumlar.length, t.acilisMumMs, motorOku(t.sonucJson).sonIslenenMumMs]).toEqual(['ACIK', 1, null, null]);
  });

  it('hedef tura ulaşınca sefer BITTI; seferSonu IFLAS kalır, sonraki tur onu BITTI yapmaz', async () => {
    const s = (await svc.seferAc(UID, 'X01', 'en')).sefer; // N = 2
    const a = (await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).tur;
    const b = (await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).tur;
    simdi = C(78).closeTime + 1;
    await svc.mumlariIsle(a.id, MUMLAR.slice(20), new Date(simdi));
    expect((await seferSatiri(s.id)).durum).toBe('ACIK');
    await svc.mumlariIsle(b.id, MUMLAR.slice(20), new Date(simdi));
    const sf = await seferSatiri(s.id);
    expect([sf.durum, sf.bitenTur, sf.bitti?.getTime()]).toEqual(['BITTI', 2, simdi]);

    await temizle();
    kaliplar = [denemeKalibi({ iflasAltiP1x: 10_000_000 })]; // her net bu eşiğin altında → IFLAS
    canliAt(20);
    const s2 = (await svc.seferAc(UID, 'X01', 'en')).sefer;
    const c = (await svc.turAc(UID, s2.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).tur;
    const d = (await svc.turAc(UID, s2.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).tur;
    simdi = C(78).closeTime + 1;
    await svc.mumlariIsle(c.id, MUMLAR.slice(20), new Date(simdi));
    expect((await seferSatiri(s2.id)).durum).toBe('IFLAS');
    kaliplar = [denemeKalibi()]; // ikinci tur seferSonu'suz kapanır: biten = hedef, ama sefer zaten IFLAS
    await svc.mumlariIsle(d.id, MUMLAR.slice(20), new Date(simdi));
    expect((await turSatiri(d.id)).durum).toBe('KAPANDI');
    expect((await seferSatiri(s2.id)).durum).toBe('IFLAS');
  });

  it('VOID: kayıt kalır; bakiye, biten tur, seri yok; zil "VOID" + WS', async () => {
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } });
    await svc.voidEt(tur.id, VOID_NEDENI, { eksikMumMs: C(21).openTime }, new Date(simdi));
    const t = await turSatiri(tur.id);
    expect([t.durum, t.netP1x, t.kapatan]).toEqual(['VOID', null, 'SUNUCU']);
    expect(herkeseAcikSonuc(t.sonucJson)).toEqual({ void: VOID_NEDENI, eksikMumMs: C(21).openTime });
    const sf = await seferSatiri(s.id);
    expect([sf.bakiyeP1x, sf.bitenTur, sf.durum]).toEqual([1_000_000n, 0, 'ACIK']);
    expect(bitenDeneyimMi(t)).toBe(false);
    expect(zil.map((z) => [z.olay, z.aksiyon, z.metin.en.baslik])).toEqual([[`tur:${tur.id}:void`, false, 'VOID · market data unavailable']]);
    expect(yayinlar.map((y) => y.alanlar.durum)).toEqual(['VOID']);
  });

  it('tur içi karar: sunucunun açtığı çağrı (oyuncuKarari=false) → oyuncu karar verir → ACIK, karar anı; bekleyen sinyal push\'u iptal', async () => {
    const s = (await svc.seferAc(UID, 'X02', 'en')).sefer;
    const sinyal = await prisma.skTrainSinyal.create({ data: { dersId: 'X02', sembol: 'BTCUSDT', aralik: '15m', mumMs: BigInt(C(19).openTime), yon: 'LONG', pencereBitis: new Date(C(20).closeTime + 1), kuralJson: { kural: 'deneme' } } });
    const { tur } = await svc.turAcSunucu({ seferId: s.id, karar: {}, idemKey: `sinyal:${sinyal.id}:${UID}`, sinyalId: sinyal.id });
    expect(tur).toMatchObject({ durum: 'BEKLIYOR', oyuncuKarari: false, kararAni: null, sinyalId: sinyal.id, dolumlar: [] });
    expect((await svc.turAcSunucu({ seferId: s.id, karar: {}, idemKey: `sinyal:${sinyal.id}:${UID}`, sinyalId: sinyal.id })).yeni).toBe(false);
    simdi += 30_000;
    canliFiyat = { sembol: 'BTCUSDT', fiyat: C(20).open, zamanMs: simdi - 500 };
    const k = await svc.kararVer(UID, tur.id, { karar: { yon: 'UP' } });
    expect(k).toMatchObject({ durum: 'ACIK', oyuncuKarari: true, kararAni: new Date(simdi).toISOString() });
    expect(k.dolumlar).toHaveLength(1);
    expect(iptaller).toEqual([`sinyal:${sinyal.id}`]);
    simdi = C(21).closeTime + 1 + MUM_GECIKME_MS;
    await svc.mumlariIsle(tur.id, MUMLAR.slice(20, 22), new Date(simdi));
    const t = await turSatiri(tur.id);
    expect([t.durum, t.kapatan, bitenDeneyimMi(t)]).toEqual(['KAPANDI', 'SUNUCU', true]);
    expect(zil.map((z) => z.olay)).toEqual([`tur:${tur.id}:sonuc`]);
    // kapanmış tura karar 409 ROUND_CLOSED · tur içi kararı olmayan kalıp 400 · başkasının turu 404
    expect((await hata(() => svc.kararVer(UID, tur.id, { karar: { yon: 'UP' } }))).kod).toBe('ROUND_CLOSED');
    canliFiyat = { sembol: 'BTCUSDT', fiyat: C(20).open, zamanMs: simdi - 500 };
    const s2 = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const tp = (await svc.turAc(UID, s2.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).tur;
    expect((await hata(() => svc.kararVer(UID, tp.id, { karar: {} }))).kod).toBe('INVALID_DECISION');
    await expect(svc.kararVer(UID2, tp.id, { karar: {} })).rejects.toMatchObject({ statusCode: 404 });
  });

  it('oyuncu yokken süresi dolan çağrı KACIRILDI_GECERLI: seriye/sefere sayılmaz, zil yok (KARAR 9b · 14c)', async () => {
    const s = (await svc.seferAc(UID, 'X02', 'en')).sefer;
    const { tur } = await svc.turAcSunucu({ seferId: s.id, karar: {}, idemKey: 'cagri-1' });
    simdi = C(20).closeTime + 1 + MUM_GECIKME_MS;
    await svc.mumlariIsle(tur.id, MUMLAR.slice(20, 21), new Date(simdi));
    const t = await turSatiri(tur.id);
    expect([t.durum, t.kapatan, t.oyuncuKarari, bitenDeneyimMi(t)]).toEqual(['KACIRILDI_GECERLI', 'SUNUCU', false, false]);
    expect((await seferSatiri(s.id)).bitenTur).toBe(0);
    expect(zil).toEqual([]);
    expect(yayinlar.map((y) => y.alanlar.durum)).toEqual(['KACIRILDI_GECERLI']);
    // Sunucunun açtığı (oyuncunun karar vermediği) tur VOID olsa da zile yazılmaz — sonuç oyuncunun değil.
    canliFiyat = { sembol: 'BTCUSDT', fiyat: C(21).open, zamanMs: simdi - 500 };
    const ikinci = (await svc.turAcSunucu({ seferId: s.id, karar: {}, idemKey: 'cagri-2' })).tur;
    await svc.voidEt(ikinci.id, VOID_NEDENI, {}, new Date(simdi));
    expect((await turSatiri(ikinci.id)).durum).toBe('VOID');
    expect(zil).toEqual([]);
  });

  it('eşzamanlı iki işleme aynı turu bir kez kapatır (satır kilidi + koşullu UPDATE)', async () => {
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } });
    simdi = C(78).closeTime + 1;
    const svc2 = new TurServisi(ortam());
    await Promise.all([svc.mumlariIsle(tur.id, MUMLAR.slice(20), new Date(simdi)), svc2.mumlariIsle(tur.id, MUMLAR.slice(20), new Date(simdi)), svc.voidEt(tur.id, 'yaris', {}, new Date(simdi))]);
    const t = await turSatiri(tur.id);
    const sf = await seferSatiri(s.id);
    if (t.durum === 'KAPANDI') {
      expect(t.dolumlar).toHaveLength(2);
      expect([sf.bitenTur, sf.bakiyeP1x]).toEqual([1, 1_000_000n + t.netP1x!]);
    } else {
      expect(t.durum).toBe('VOID');
      expect([t.dolumlar.length, sf.bitenTur, sf.bakiyeP1x]).toEqual([1, 0, 1_000_000n]);
    }
    expect(yayinlar).toHaveLength(1); // tek geçiş, tek kare
  });

  it('DTO: açık turda sonuç null ve iç durum (_motor) istemciye gitmez; sıradaki değerlendirme = mum kapanışı + 5 sn', async () => {
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } });
    const dto = await svc.sefer(UID, s.id);
    expect(dto.turlar[0]!.sonuc).toBeNull();
    expect(JSON.stringify(dto)).not.toContain('_motor');
    expect(dto.siradakiTur).toBe(new Date(C(20).closeTime + 1 + MUM_GECIKME_MS).toISOString());
    await expect(svc.sefer(UID2, s.id)).rejects.toMatchObject({ statusCode: 404 });
  });
});

// ═══ E · ikiz eşdeğerliği ══════════════════════════════════════════════════

describe('E · BellekTurMotoru ↔ DB servisi (aynı gerçek mumlar, mum mum)', () => {
  it.each([0.002, 0.004, 0.006])('eşik %s: durum, net, ücret, dolumlar, kapanış mumu, sefer bakiyesi birebir', async (esik) => {
    const ikiz = new BellekTurMotoru({ saat: () => simdi, tazeMs: TAZE_MS, kaliplar: [denemeKalibi()] });
    const is = ikiz.seferAc({ userId: UID, dersId: 'X06', icerikSurumu: 1, baslangicP1x: 1_000_000, hedefTur: 5, sabitler: SABITLER as unknown as DersSabitleri });
    const it_ = ikiz.turAc({ seferId: is.id, kalip: 'tp-sl-tur', karar: { esik }, canli: canliFiyat, idemKey: 'e', oyuncuKarari: true });
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik } });
    for (let i = 20; i < MUMLAR.length && it_.durum === 'ACIK'; i++) {
      simdi = C(i).closeTime + 1 + MUM_GECIKME_MS;
      ikiz.mumlariIsle(it_.id, [C(i)]);
      await svc.mumlariIsle(tur.id, [C(i)], new Date(simdi));
    }
    const t = await turSatiri(tur.id);
    const sf = await seferSatiri(s.id);
    expect(t.durum).toBe(it_.durum);
    expect(t.netP1x === null ? null : Number(t.netP1x)).toBe(it_.netP1x);
    expect(Number(t.ucretP1x)).toBe(it_.ucretP1x);
    expect(t.kapanisMumMs === null ? null : Number(t.kapanisMumMs)).toBe(it_.kapanisMumMs);
    expect(t.dolumlar.map((d) => [Number(d.fiyat), Number(d.adet), d.yon, Number(d.ucretP1x), d.kaynak, d.zaman.getTime()])).toEqual(
      it_.dolumlar.map((d) => [d.fiyat, d.adet, d.yon, d.ucretP1x, d.kaynak, d.zamanMs]),
    );
    expect([Number(sf.bakiyeP1x), sf.bitenTur]).toEqual([is.bakiyeP1x, is.bitenTur]);
    expect(herkeseAcikSonuc(t.sonucJson)).toEqual(it_.sonuc);
  });
});

// ═══ G · mum hattı ═════════════════════════════════════════════════════════

/** Sahte kaynak: gerçek mumlar; `simdi`ye göre AÇIK olan mumu da döner (Binance gibi); `dusur` true iken null. */
function sahteKaynak(ayar: { dusur?: () => boolean; bosluk?: number; mumlar?: readonly Mum[] } = {}) {
  const istekler: Array<{ baslangicMs: number; limit: number; an: number }> = [];
  const kaynak: MumKaynagi = {
    async getir(_sembol, _aralik, baslangicMs, limit) {
      istekler.push({ baslangicMs, limit, an: simdi });
      if (ayar.dusur?.()) return null;
      return (ayar.mumlar ?? MUMLAR).filter((m) => m.openTime >= baslangicMs && m.openTime <= simdi && m.openTime !== ayar.bosluk)
        .slice(0, limit)
        .map((m) => (m.closeTime < simdi ? m : { ...m, close: m.open, high: m.open, low: m.open })); // açık mum: yarım OHLC
    },
  };
  return { kaynak, istekler };
}

describe('G · mum hattı (sınır + 5 sn, geri dolum, VOID)', () => {
  it('sonHazirMumMs: sınırdan 4,999 sn sonra önceki mum hazır değil, 5 sn sonra hazır (eşikler literal)', () => {
    const sinir = C(21).openTime; // C20 kapandı
    expect(MUM_GECIKME_MS).toBe(5_000);
    expect(sonHazirMumMs('15m', sinir + 4_999)).toBe(C(19).openTime);
    expect(sonHazirMumMs('15m', sinir + 5_000)).toBe(C(20).openTime);
    expect(denemeAraligiMs('15m')).toBe(900_000);
    expect(denemeAraligiMs('1m')).toBe(60_000);
    expect(GERI_DOLUM_DENEME).toBe(3);
  });

  it('kapanmamış mum kaynaktan gelse de verilmez; boşluk atlanmaz', async () => {
    const { kaynak } = sahteKaynak({ bosluk: C(23).openTime });
    simdi = C(25).openTime + 7 * 60_000; // C25 açık
    const r = await kapanmisMumlar(kaynak, 'BTCUSDT', '15m', C(20).openTime, C(25).openTime, simdi);
    expect(r.mumlar.map((m) => m.openTime)).toEqual([C(20).openTime, C(21).openTime, C(22).openTime]);
    expect(r.eksikMs).toBe(C(23).openTime);
    const r2 = await kapanmisMumlar(sahteKaynak().kaynak, 'BTCUSDT', '15m', C(20).openTime, C(25).openTime, simdi);
    // C25 açık: kaynak (Binance gibi) yarım OHLC'siyle döndürse de verilmez. Hat sonHazir'ı hiçbir zaman
    // açık muma koymaz (`sonHazirMumMs`); burada elle konunca "kaynak kapanmış C25 vermedi" = eksik.
    expect(r2.mumlar[r2.mumlar.length - 1]!.openTime).toBe(C(24).openTime);
    expect(r2.eksikMs).toBe(C(25).openTime);
  });

  it('sınırdan 5 sn önce kaynağa gidilmez; 5 sn sonra bir sorgu, tur mumu alır', async () => {
    const { kaynak, istekler } = sahteKaynak();
    const hat = new MumHatti(svc, kaynak);
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.05 } }); // eşik uzak: kapanmaz
    simdi = C(21).openTime + 4_999;
    expect((await hat.tikle(new Date(simdi))).sorgu).toBe(0);
    simdi = C(21).openTime + 5_000;
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ sorgu: 1, islenen: 1, dusenDeneme: 0 });
    expect(istekler[0]).toMatchObject({ baslangicMs: C(20).openTime, limit: 1 });
    expect(motorOku((await turSatiri(tur.id)).sonucJson).sonIslenenMumMs).toBe(C(20).openTime);
    expect((await hat.tikle(new Date(simdi + 1_000))).sorgu).toBe(0); // sıradaki mum henüz kapanmadı
  });

  it('kopuş: deneme düşer, tur BEKLER; deneme aralığından önce yeniden sorulmaz; dönünce kaçan mumlar sırayla — sonuç canlıdaki ile aynı', async () => {
    let kopuk = true;
    const { kaynak, istekler } = sahteKaynak({ dusur: () => kopuk });
    const hat = new MumHatti(svc, kaynak);
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.004 } });
    simdi = C(21).openTime + MUM_GECIKME_MS;
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ sorgu: 1, dusenDeneme: 1, voidEdilen: 0 });
    expect(hat.grupDurumu('BTCUSDT', '15m')).toMatchObject({ eksikMs: C(20).openTime, denemeler: 1 });
    expect((await turSatiri(tur.id)).durum).toBe('ACIK');
    simdi += denemeAraligiMs('15m') - 1;
    expect((await hat.tikle(new Date(simdi))).sorgu).toBe(0);
    kopuk = false;
    simdi += 1;
    const r = await hat.tikle(new Date(simdi));
    expect(r).toMatchObject({ sorgu: 1, dusenDeneme: 0 });
    expect(istekler[istekler.length - 1]).toMatchObject({ baslangicMs: C(20).openTime, limit: 2 });
    expect(hat.grupDurumu('BTCUSDT', '15m')).toBeUndefined();
    // Oracle: aynı mumlar canlıdaki gibi mum mum ikize verilir.
    const ikiz = new BellekTurMotoru({ saat: () => simdi, tazeMs: TAZE_MS, kaliplar: [denemeKalibi()] });
    const is = ikiz.seferAc({ userId: UID, dersId: 'X06', icerikSurumu: 1, baslangicP1x: 1_000_000, hedefTur: 5, sabitler: SABITLER as unknown as DersSabitleri });
    canliAt(20);
    const it_ = ikiz.turAc({ seferId: is.id, kalip: 'tp-sl-tur', karar: { esik: 0.004 }, canli: canliFiyat, idemKey: 'o', oyuncuKarari: true });
    simdi = C(22).openTime + MUM_GECIKME_MS;
    for (const i of [20, 21]) ikiz.mumlariIsle(it_.id, [C(i)]);
    const t = await turSatiri(tur.id);
    expect(t.durum).toBe(it_.durum);
    expect(t.kapanisMumMs === null ? null : Number(t.kapanisMumMs)).toBe(it_.kapanisMumMs);
    expect(motorOku(t.sonucJson).sonIslenenMumMs).toBe(it_.durum === 'ACIK' ? C(21).openTime : it_.kapanisMumMs);
  });

  it(`${GERI_DOLUM_DENEME} deneme düşerse eksik mumu bekleyen tur VOID (kayıt + zil); öncesinde VOID yok`, async () => {
    const { kaynak, istekler } = sahteKaynak({ dusur: () => true });
    const hat = new MumHatti(svc, kaynak);
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.05 } });
    simdi = C(21).openTime + MUM_GECIKME_MS;
    for (let k = 1; k < GERI_DOLUM_DENEME; k++) {
      expect(await hat.tikle(new Date(simdi))).toMatchObject({ dusenDeneme: 1, voidEdilen: 0 });
      expect((await turSatiri(tur.id)).durum).toBe('ACIK');
      simdi += denemeAraligiMs('15m');
    }
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ dusenDeneme: 1, voidEdilen: 1 });
    expect(istekler).toHaveLength(GERI_DOLUM_DENEME);
    expect(new Set(istekler.map((x) => x.baslangicMs))).toEqual(new Set([C(20).openTime]));
    const t = await turSatiri(tur.id);
    expect(t.durum).toBe('VOID');
    expect(herkeseAcikSonuc(t.sonucJson)).toMatchObject({ void: VOID_NEDENI, eksikMumMs: C(20).openTime, deneme: GERI_DOLUM_DENEME, sembol: 'BTCUSDT', aralik: '15m' });
    expect(zil.map((z) => z.olay)).toEqual([`tur:${tur.id}:void`]);
    expect((await seferSatiri(s.id)).bakiyeP1x).toBe(1_000_000n);
  });

  it('borsa kaydında boşluk: boşluktan önceki mumlar işlenir, sonrası verilmez; 3 denemede de yoksa VOID', async () => {
    const { kaynak } = sahteKaynak({ bosluk: C(22).openTime });
    const hat = new MumHatti(svc, kaynak);
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.05 } });
    simdi = C(24).openTime + MUM_GECIKME_MS;
    await hat.tikle(new Date(simdi));
    expect(motorOku((await turSatiri(tur.id)).sonucJson).sonIslenenMumMs).toBe(C(21).openTime);
    for (let k = 1; k < GERI_DOLUM_DENEME; k++) {
      simdi += denemeAraligiMs('15m');
      await hat.tikle(new Date(simdi));
    }
    const t = await turSatiri(tur.id);
    expect(t.durum).toBe('VOID');
    expect(herkeseAcikSonuc(t.sonucJson)).toMatchObject({ eksikMumMs: C(22).openTime });
  });

  it('kalıp kusuru veri eksiği değildir: tur VOID edilmez, aynı gruptaki öteki tur işlenir', async () => {
    const bozuk: KayitliKalip = { ...cagriKalibi(), ilerlet: () => { throw new RangeError('kalıp kusuru'); } };
    kaliplar = [denemeKalibi(), bozuk];
    const { kaynak } = sahteKaynak();
    const hat = new MumHatti(svc, kaynak);
    const s1 = (await svc.seferAc(UID, 'X02', 'en')).sefer;
    const c = (await svc.turAcSunucu({ seferId: s1.id, karar: {}, idemKey: 'bozuk' })).tur;
    const s2 = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const t = (await svc.turAc(UID, s2.id, { kalip: 'tp-sl-tur', karar: { esik: 0.05 } })).tur;
    simdi = C(21).openTime + MUM_GECIKME_MS;
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ islenen: 1, voidEdilen: 0, dusenDeneme: 0 });
    expect((await turSatiri(c.id)).durum).toBe('BEKLIYOR');
    expect(motorOku((await turSatiri(t.id)).sonucJson).sonIslenenMumMs).toBe(C(20).openTime);
  });

  it('worker tikle: hattın sonucunu döner (açık tur yoksa kaynağa gidilmez)', async () => {
    const { kaynak, istekler } = sahteKaynak();
    simdi = C(21).openTime + MUM_GECIKME_MS;
    expect(await tikle(new MumHatti(svc, kaynak), new Date(simdi))).toEqual({ islenen: 0, voidEdilen: 0, dusenDeneme: 0, sorgu: 0, kopusVoid: 0 });
    expect(istekler).toHaveLength(0);
  });
});

// ═══ B · bildirim (DB) ═════════════════════════════════════════════════════

describe('B · bildirim bütçesi + zil (NotificationDelivery)', () => {
  const metin = { en: { baslik: 'Signal', govde: 'P02 · BTC' }, tr: { baslik: 'Sinyal', govde: 'P02 · BTC' } };
  const olay = (o: string, aksiyon = true): TrainBildirimi => ({ userId: UID, olay: o, aksiyon, konu: 'SIGNAL', metin });
  const GUN = new Date('2026-10-02T10:00:00Z');
  async function cihaz(id: string, lastSeenAt: Date, locale = 'tr-TR') {
    await prisma.deviceToken.create({ data: { id, userId: UID, token: `tok-${id}`, platform: 'IOS', locale, timezone: 'Europe/Istanbul', lastSeenAt } });
  }
  const satirlar = () => prisma.notificationDelivery.findMany({ where: { userId: UID }, orderBy: { queuedAt: 'asc' } });

  it(`günde en çok ${GUNLUK_PUSH_BUTCESI} push (UTC); sonrası yalnız zil; ertesi gün yeniden; push en son görülen cihaza, dili ondan`, async () => {
    await cihaz('eski', new Date('2026-09-01T00:00:00Z'), 'en-US');
    await cihaz('yeni', new Date('2026-10-01T00:00:00Z'), 'tr-TR');
    expect(await bildir(olay('sinyal:a'), GUN)).toEqual({ zil: true, push: true });
    expect(await bildir(olay('sinyal:b'), new Date(GUN.getTime() + 3_600_000))).toEqual({ zil: true, push: false, neden: 'butce' });
    expect(await bildir(olay('sinyal:c'), new Date('2026-10-02T23:59:59Z'))).toMatchObject({ push: false, neden: 'butce' });
    expect(await bildir(olay('sinyal:d'), new Date('2026-10-03T00:00:00Z'))).toEqual({ zil: true, push: true });
    const r = await satirlar();
    expect(r.map((x) => [x.dedupeKey, x.deviceTokenId, x.title, x.status])).toEqual([
      [zilAnahtari(UID, 'sinyal:a'), 'yeni', 'Sinyal', 'QUEUED'],
      [zilAnahtari(UID, 'sinyal:b'), null, 'Sinyal', 'QUEUED'],
      [zilAnahtari(UID, 'sinyal:c'), null, 'Sinyal', 'QUEUED'],
      [zilAnahtari(UID, 'sinyal:d'), 'yeni', 'Sinyal', 'QUEUED'],
    ]);
  });

  it('aksiyon olmayan olay (tur sonucu) push almaz; aynı olay iki kez yazılmaz', async () => {
    await cihaz('c1', new Date());
    expect(await bildir(olay('tur:x:sonuc', false), GUN)).toEqual({ zil: true, push: false, neden: 'aksiyon-degil' });
    expect(await bildir(olay('tur:x:sonuc', false), GUN)).toEqual({ zil: false, push: false, neden: 'tekrar' });
    expect(await bildir(olay('sinyal:a'), GUN)).toEqual({ zil: true, push: true }); // bütçe sonuç satırıyla harcanmadı
    expect(await prisma.notificationDelivery.count()).toBe(2);
  });

  it('tercih (ana anahtar) kapalı → yalnız zil; cihaz yok → yalnız zil', async () => {
    expect(await bildir(olay('sinyal:a'), GUN)).toMatchObject({ zil: true, push: false, neden: 'cihaz-yok' });
    await cihaz('c1', new Date());
    await prisma.userNotificationPreference.upsert({ where: { userId: UID }, create: { userId: UID, pushEnabled: false }, update: { pushEnabled: false } });
    expect(await bildir(olay('sinyal:b'), GUN)).toMatchObject({ zil: true, push: false, neden: 'tercih' });
    expect((await satirlar()).every((x) => x.deviceTokenId === null)).toBe(true);
  });

  it('eşzamanlı beş aksiyon olayı: tam bir push (danışma kilidi)', async () => {
    await cihaz('c1', new Date());
    const r = await Promise.all(['a', 'b', 'c', 'd', 'e'].map((x) => bildir(olay(`sinyal:${x}`), GUN)));
    expect(r.filter((x) => x.push)).toHaveLength(1);
    expect(r.every((x) => x.zil)).toBe(true);
    expect((await satirlar()).filter((x) => x.deviceTokenId !== null)).toHaveLength(1);
  });

  it('oyuncu harekete geçti: bekleyen (QUEUED) push yalnız-zile döner; zil kalır', async () => {
    await cihaz('c1', new Date());
    await bildir(olay('sinyal:a'), GUN);
    expect(await bekleyenPushuIptalEt(UID, 'sinyal:a')).toBe(true);
    const [x] = await satirlar();
    expect([x!.deviceTokenId, x!.dedupeKey]).toEqual([null, zilAnahtari(UID, 'sinyal:a')]);
    expect(await bekleyenPushuIptalEt(UID, 'sinyal:a')).toBe(false);
  });
});

// ═══ C · canlı fiyat ═══════════════════════════════════════════════════════

describe('C · canlı fiyat (Redis 6422, kendi önek)', () => {
  const ONEK = 'test:sk-train-tur:ticks';
  afterAll(async () => {
    if (redisClient.isOpen) await redisClient.del(`${ONEK}:BTC:1s`);
  });
  it('şimdiden önceki SON tik; gelecekten örnek yok; kapsam dışı sembol null', async () => {
    const k = `${ONEK}:BTC:1s`;
    await redisClient.del(k);
    const t = 1_790_216_100_000;
    await redisClient.zAdd(k, [{ score: t - 2_000, value: `${t - 2_000}:84000.5` }, { score: t - 500, value: `${t - 500}:84001.25` }, { score: t + 900, value: `${t + 900}:84002` }]);
    const kaynak = redisCanliFiyat(redisClient, ONEK);
    expect(await kaynak.son('BTCUSDT', t)).toEqual({ sembol: 'BTCUSDT', fiyat: 84001.25, zamanMs: t - 500 });
    expect(await kaynak.son('BTCUSDT', t - 3_000)).toBeNull();
    expect(await kaynak.son('DOGEUSDT', t)).toBeNull();
    expect([sembolTabani('BTCUSDT'), sembolTabani('PAXGUSDT'), sembolTabani('BTC'), sembolTabani('BTCEUR')]).toEqual(['BTC', 'PAXG', null, null]);
  });
});

// ═══ U · uçlar ═════════════════════════════════════════════════════════════

describe('U · /sk/train uçları', () => {
  const tok = `Bearer ${createMockAnonToken(UID)}`;
  const tok2 = `Bearer ${createMockAnonToken(UID2)}`;
  async function bayrak(key: string, enabled: boolean, allowUserIds?: string[]) {
    const payload = allowUserIds ? { allowUserIds } : Prisma.DbNull;
    await prisma.featureFlag.upsert({ where: { key }, update: { enabled, rolloutPercent: 100, payload }, create: { key, enabled, rolloutPercent: 100, description: 'test', payload } });
    try {
      await redisClient.del('feature-flags:all');
    } catch {
      /* önbellek yumuşak bağımlılık */
    }
  }
  beforeAll(async () => {
    turServisiniKur(new TurServisi(ortam()));
    await bayrak(SK_KAPI_BAYRAGI, true);
    await bayrak(SK_TRAIN_BAYRAGI, true);
  });
  afterAll(async () => {
    await bayrak(SK_TRAIN_BAYRAGI, false);
  });

  it('bayrak kapalıyken her uç 404; testçiye (allowUserIds) açık', async () => {
    await bayrak(SK_TRAIN_BAYRAGI, false);
    expect((await request(app).get('/sk/train/dersler').set('Authorization', tok)).status).toBe(404);
    await bayrak(SK_TRAIN_BAYRAGI, false, [UID]);
    expect((await request(app).get('/sk/train/dersler').set('Authorization', tok)).status).toBe(200);
    expect((await request(app).get('/sk/train/dersler').set('Authorization', tok2)).status).toBe(404);
    await bayrak(SK_TRAIN_BAYRAGI, true);
  });

  it('GET /dersler: yalnız yayında + oynanabilir (taslak ve kalıbı olmayan yok); ustalık kilitli + koşul tek satır; TR', async () => {
    const r = await request(app).get('/sk/train/dersler').set('Authorization', tok);
    expect(r.status).toBe(200);
    expect(r.body.data.map((d: { id: string }) => d.id)).toEqual(['X01', 'X02', 'X04', 'X06']);
    expect(r.body.data[0]).toEqual({
      id: 'X01', baslik: 'Test lesson X01', vaat: 'Two rounds on BTC, 15m candles', kalip: 'tp-sl-tur', tur: 'KARAR', yol: 'deneme-yolu',
      sure: { aralik: '15m', tur: 2 }, kaynakIzleri: ['BK69CW0G', 'EPPPYHXV', 'MAVJMJWV', 'UCT88WB1'], oyuncuDurumu: 'acik', kosul: null,
    });
    expect(r.body.data[2]).toMatchObject({ id: 'X04', oyuncuDurumu: 'kilitli', kosul: 'Opens after the Test path closing campaign' });
    const tr = await request(app).get('/sk/train/dersler?yol=deneme-yolu').set('Authorization', tok).set('Accept-Language', 'tr-TR');
    expect(tr.body.data.map((d: { id: string; baslik: string }) => [d.id, d.baslik])).toEqual([['X01', 'Deneme dersi X01'], ['X02', 'Deneme dersi X02']]);
    expect((await request(app).get('/sk/train/dersler?yol=Kotu Yol').set('Authorization', tok)).status).toBe(400);
  });

  it('GET /dersler/:id: detay + kaynak izli sabitler; taslak/kalıpsız 404', async () => {
    const r = await request(app).get('/sk/train/dersler/X01').set('Authorization', tok);
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ id: 'X01', nasilCalisir: ['Each fill pays a 0.1% fee.'], sabitler: { FEE: { deger: 0.001, kaynakIzi: 'UCT88WB1' } } });
    for (const id of ['X03', 'X05', 'YOK1']) {
      const y = await request(app).get(`/sk/train/dersler/${id}`).set('Authorization', tok);
      expect([y.status, y.body.code]).toEqual([404, 'LESSON_NOT_FOUND']);
    }
  });

  it('POST /dersler/:id/sefer 201 → 200 aynı sefer; ustalık kilitliyken 409 LESSON_LOCKED (koşul satırı); kapanış seferi bitince açılır', async () => {
    const a = await request(app).post('/sk/train/dersler/X01/sefer').set('Authorization', tok);
    const b = await request(app).post('/sk/train/dersler/X01/sefer').set('Authorization', tok);
    expect([a.status, b.status]).toEqual([201, 200]);
    expect(b.body.data.id).toBe(a.body.data.id);
    const k = await request(app).post('/sk/train/dersler/X04/sefer').set('Authorization', tok).set('Accept-Language', 'tr');
    expect(k.status).toBe(409);
    expect(k.body).toMatchObject({ code: 'LESSON_LOCKED', details: { kosul: 'Deneme yolu kapanış seferinden sonra açılır' } });
    await prisma.skTrainSefer.update({ where: { id: a.body.data.id }, data: { durum: 'IFLAS', bitti: new Date() } }); // kâr şartı yok: IFLAS da bitiş
    const l = await request(app).get('/sk/train/dersler').set('Authorization', tok);
    expect(l.body.data.find((d: { id: string }) => d.id === 'X04').oyuncuDurumu).toBe('acik');
    expect(l.body.data.find((d: { id: string }) => d.id === 'X01').oyuncuDurumu).toBe('bitti');
    expect((await request(app).post('/sk/train/dersler/X04/sefer').set('Authorization', tok)).status).toBe(201);
  });

  it('POST /sefer/:id/tur: MARKET_OFFLINE 409 (yaş ayrıntısı) · 201 · Idempotency-Key 200 · gövde 400 · başkasının seferi 404; GET /sefer/:id', async () => {
    const s = (await request(app).post('/sk/train/dersler/X06/sefer').set('Authorization', tok)).body.data;
    canliFiyat = { sembol: 'BTCUSDT', fiyat: C(20).open, zamanMs: simdi - TAZE_MS - 1 };
    const off = await request(app).post(`/sk/train/sefer/${s.id}/tur`).set('Authorization', tok).send({ kalip: 'tp-sl-tur', karar: { esik: 0.002 } });
    expect([off.status, off.body.code, off.body.details]).toEqual([409, 'MARKET_OFFLINE', { yasMs: TAZE_MS + 1 }]);
    canliAt(20);
    const a = await request(app).post(`/sk/train/sefer/${s.id}/tur`).set('Authorization', tok).set('Idempotency-Key', 'istemci-0001').send({ kalip: 'tp-sl-tur', karar: { esik: 0.002 } });
    const b = await request(app).post(`/sk/train/sefer/${s.id}/tur`).set('Authorization', tok).set('Idempotency-Key', 'istemci-0001').send({ kalip: 'tp-sl-tur', karar: { esik: 0.002 } });
    expect([a.status, b.status, b.body.data.id]).toEqual([201, 200, a.body.data.id]);
    expect(a.body.data).toMatchObject({ sira: 1, durum: 'ACIK', sonuc: null, dolumlar: [{ yon: 'BUY', kaynak: 'canli-1s' }] });
    expect((await request(app).post(`/sk/train/sefer/${s.id}/tur`).set('Authorization', tok).send({ kalip: 'tp-sl-tur', karar: { esik: 'x' } })).body.code).toBe('INVALID_DECISION');
    expect((await request(app).post(`/sk/train/sefer/${s.id}/tur`).set('Authorization', tok).set('Idempotency-Key', 'kisa').send({ kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).status).toBe(400);
    expect((await request(app).post(`/sk/train/sefer/${s.id}/tur`).set('Authorization', tok2).send({ kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).status).toBe(404);
    const g = await request(app).get(`/sk/train/sefer/${s.id}`).set('Authorization', tok);
    expect(g.status).toBe(200);
    expect(g.body.data).toMatchObject({ id: s.id, turlar: [{ id: a.body.data.id }], siradakiTur: new Date(C(20).closeTime + 1 + MUM_GECIKME_MS).toISOString() });
    expect(JSON.stringify(g.body)).not.toContain('_motor');
    expect((await request(app).get(`/sk/train/sefer/${s.id}`).set('Authorization', tok2)).status).toBe(404);
    const k = await request(app).post(`/sk/train/tur/${a.body.data.id}/karar`).set('Authorization', tok).send({ karar: {} });
    expect([k.status, k.body.code]).toEqual([400, 'INVALID_DECISION']);
  });

  it('B6: hazır olmayan ders (sefer tanımı null) listede yok; GET detay ve POST sefer 409 LESSON_NOT_READY', async () => {
    kaliplar = [denemeKalibi(), cagriKalibi(), { ...denemeKalibi(), id: 'bolge', seferTanimi: () => null }];
    const l = await request(app).get('/sk/train/dersler').set('Authorization', tok);
    expect(l.body.data.map((d: { id: string }) => d.id)).toEqual(['X01', 'X02', 'X04', 'X06']);
    const d = await request(app).get('/sk/train/dersler/X05').set('Authorization', tok);
    const p = await request(app).post('/sk/train/dersler/X05/sefer').set('Authorization', tok);
    expect([d.status, d.body.code, p.status, p.body.code]).toEqual([409, 'LESSON_NOT_READY', 409, 'LESSON_NOT_READY']);
  });
});

// ═══ K · kalıp kaydı + worker satırı ═══════════════════════════════════════

describe('K · kalıp kaydı (dizinden) + worker', () => {
  it('dizindeki her TrainKalibi dışa aktarımı kayda girer; kalıp olmayan yok sayılır; aynı kimlik iki dosyada → hata; dizin yoksa boş', () => {
    const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-train-kalip-'));
    const govde = (id: string) => `module.exports = { kalip: { id: '${id}', canliFiyatGerekir: false, dogrula() {}, ac() {}, ilerlet() {} }, yardimci: 1 };`;
    fs.writeFileSync(path.join(kok, 'a.js'), govde('bolge'));
    fs.writeFileSync(path.join(kok, 'b.js'), govde('likidite'));
    fs.writeFileSync(path.join(kok, 'not.test.js'), govde('cagri'));
    fs.writeFileSync(path.join(kok, 'tur.d.ts'), 'export {};');
    expect(kaliplariYukle(kok).map((k) => k.id).sort()).toEqual(['bolge', 'likidite']);
    fs.writeFileSync(path.join(kok, 'c.js'), govde('bolge'));
    expect(() => kaliplariYukle(kok)).toThrow(/iki kez kayıtlı: bolge/);
    expect(kaliplariYukle(path.join(kok, 'yok'))).toEqual([]);
  });

  it('run-worker Train worker\'ını başlatır; WS olayı `train:tur`', () => {
    const kaynak = fs.readFileSync(path.join(KOK, 'src/workers/run-worker.ts'), 'utf8');
    expect(kaynak).toMatch(/^import \{ startSkTrainWorker \} from '\.\/sk-train\.worker';/m);
    expect(kaynak).toMatch(/^ {2}startSkTrainWorker\(\);/m);
    expect(TRAIN_WS_OLAYI).toBe('train:tur');
  });
});

// ═══════════════════════════ TS-1b ═════════════════════════════════════════

// ═══ J · kayıpsız JSON (B1) ════════════════════════════════════════════════

describe('J · kayıpsız JSON yazımı (B1)', () => {
  const ATR = 291.57555175935573; // TS-2b'nin ölçtüğü değer: Prisma Json yazımı 291.5755517593557 yapıyordu
  const UCBIR = 0.1 + 0.2; // 0.30000000000000004 → Prisma Json yazımı 0.3
  function hassasKalip(): KayitliKalip {
    return {
      id: 'tp-sl-tur', canliFiyatGerekir: true, seferTanimi,
      dogrula: (_s, k) => ({ ...(k as Record<string, unknown>) }),
      ac: (_s, k, canli) => ({ durum: 'ACIK', sembol: canli!.sembol, aralik: '15m', dolumlar: [], durumVerisi: { atr: ATR, toplam: UCBIR, karar: k } }),
      ilerlet: (_s, tur, mumlar) => ({
        durum: 'KAPANDI', netP1x: 0, dolumlar: [], durumVerisi: { ...(tur.durumVerisi as object), son: mumlar[0]!.close / 7 },
        sonuc: { atr: ATR, toplam: UCBIR, oran: mumlar[0]!.close / 7, uclar: [5e-324, 1.7976931348623157e308] },
      }),
    };
  }

  it('kararJson + iç durum (açılışta) ve sonuç + iç durum (kapanışta) gidiş-dönüş birebir; jsonb metni 17 haneyi taşır', async () => {
    expect(UCBIR).not.toBe(0.3);
    kaliplar = [hassasKalip()];
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const karar = { esik: UCBIR, atr: ATR };
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar });
    expect(tur.karar).toEqual(karar);
    let t = await turSatiri(tur.id);
    expect(t.kararJson).toEqual(karar);
    expect(motorOku(t.sonucJson).durumVerisi).toEqual({ atr: ATR, toplam: UCBIR, karar });
    const [ham] = await prisma.$queryRaw<Array<{ k: string; s: string }>>`SELECT "kararJson"::text AS k, "sonucJson"::text AS s FROM "SkTrainTur" WHERE "id" = ${tur.id}`;
    expect(ham!.k).toContain('291.57555175935573');
    expect(ham!.k).toContain('0.30000000000000004');
    expect(ham!.s).toContain('291.57555175935573');
    simdi = C(20).closeTime + 1 + MUM_GECIKME_MS;
    await svc.mumlariIsle(tur.id, [C(20)], new Date(simdi));
    t = await turSatiri(tur.id);
    expect(t.durum).toBe('KAPANDI');
    const oran = C(20).close / 7;
    expect(String(oran).replace(/^\d+\./, '').length).toBeGreaterThan(10); // gerçekten uzun ondalık
    expect(herkeseAcikSonuc(t.sonucJson)).toEqual({ atr: ATR, toplam: UCBIR, oran, uclar: [5e-324, 1.7976931348623157e308] });
    expect(motorOku(t.sonucJson).durumVerisi).toEqual({ atr: ATR, toplam: UCBIR, karar, son: oran });
    expect((await svc.sefer(UID, s.id)).turlar[0]!.sonuc).toEqual({ atr: ATR, toplam: UCBIR, oran, uclar: [5e-324, 1.7976931348623157e308] });
  });
});

// ═══ D · tur içi kararın canlı fiyat bayrağı (B2) ═══════════════════════════

/** P06 ikizi: açılış canlıdan alış; "sat" canlı fiyat ister, "birak" istemez (plan durur, dolum yok). */
function birakKalibi(): KayitliKalip {
  return {
    id: 'zamana-yayma', canliFiyatGerekir: true, seferTanimi,
    kararCanliFiyatGerekir: (k) => (k as { secim?: unknown } | null)?.secim !== 'birak',
    dogrula: () => ({ plan: 'test' }),
    ac(s, _k, canli) {
      const adet = sayiSabiti(s, 'ADET');
      return {
        durum: 'ACIK', sembol: canli!.sembol, aralik: '15m', durumVerisi: {},
        dolumlar: [{ zamanMs: canli!.zamanMs, fiyat: canli!.fiyat, adet, yon: 'BUY', ucretP1x: dolumUcretiP1x(canli!.fiyat, adet, sayiSabiti(s, 'FEE')), kaynak: 'canli-1s' }],
      };
    },
    ilerlet: (_s, tur) => ({ durum: 'ACIK', dolumlar: [], durumVerisi: tur.durumVerisi }),
    kararVer(s, tur, karar, canli) {
      const secim = (karar as { secim?: unknown } | null)?.secim;
      const ilk = tur.dolumlar[0]!;
      if (secim === 'birak') return { durum: 'KAPANDI', netP1x: -ilk.ucretP1x, dolumlar: [], durumVerisi: tur.durumVerisi, sonuc: { birak: true, canliVar: canli !== null } };
      if (secim !== 'sat') throw new TrainHatasi('INVALID_DECISION', 'secim');
      const adet = sayiSabiti(s, 'ADET');
      const ucret = dolumUcretiP1x(canli!.fiyat, adet, sayiSabiti(s, 'FEE'));
      return {
        durum: 'KAPANDI', netP1x: Math.round((canli!.fiyat - ilk.fiyat) * adet * 100) - ilk.ucretP1x - ucret, durumVerisi: tur.durumVerisi, sonuc: { birak: false },
        dolumlar: [{ zamanMs: canli!.zamanMs, fiyat: canli!.fiyat, adet, yon: 'SELL', ucretP1x: ucret, kaynak: 'canli-1s' }],
      };
    },
  };
}

describe('D · kararCanliFiyatGerekir (B2)', () => {
  it('bayat fiyatta "sat" 409 MARKET_OFFLINE; "birak" geçer ve kalıba canlı null gider; taze fiyatta "birak" fiyatı görür', async () => {
    kaliplar = [birakKalibi()];
    const s = (await svc.seferAc(UID, 'X07', 'en')).sefer; // N = 2
    const a = (await svc.turAc(UID, s.id, { kalip: 'zamana-yayma', karar: {} })).tur;
    simdi += TAZE_MS + 60_000; // canlı örnek yerinde kaldı → bayat
    const h = await hata(() => svc.kararVer(UID, a.id, { karar: { secim: 'sat' } }));
    expect([h.kod, h.http]).toEqual(['MARKET_OFFLINE', 409]);
    expect((await turSatiri(a.id)).durum).toBe('ACIK');
    const k = await svc.kararVer(UID, a.id, { karar: { secim: 'birak' } });
    expect(k).toMatchObject({ durum: 'KAPANDI', sonuc: { birak: true, canliVar: false } });
    canliAt(21);
    const b = (await svc.turAc(UID, s.id, { kalip: 'zamana-yayma', karar: {} })).tur;
    expect((await svc.kararVer(UID, b.id, { karar: { secim: 'birak' } })).sonuc).toEqual({ birak: true, canliVar: true });
    // B3: oyuncunun kararıyla kapanan tur da kancayı çağırır; ikinci tur seferi bitirir
    expect(kancaCagrilari).toEqual([['turKapanisi', a.id], ['turKapanisi', b.id], ['seferSonu', s.id, {}]]);
  });
});

// ═══ H · TS-5 kancaları (B3) ═══════════════════════════════════════════════

describe('H · TS-5 kancaları: commit sonrası, geçişi yapan işlem bir kez (B3)', () => {
  it('KAPANDI → turKapanisi bir kez; hedef turda BITTI → seferSonu bir kez; terminal turu yeniden işlemek çağrı doğurmaz', async () => {
    const s = (await svc.seferAc(UID, 'X01', 'en')).sefer; // N = 2
    const a = (await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).tur;
    const b = (await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).tur;
    simdi = C(78).closeTime + 1;
    await svc.mumlariIsle(a.id, MUMLAR.slice(20), new Date(simdi));
    expect(kancaCagrilari).toEqual([['turKapanisi', a.id]]);
    await svc.mumlariIsle(a.id, MUMLAR.slice(20), new Date(simdi));
    await svc.voidEt(a.id, 'tekrar', {}, new Date(simdi));
    await svc.mumlariIsle(b.id, MUMLAR.slice(20), new Date(simdi));
    expect(kancaCagrilari).toEqual([['turKapanisi', a.id], ['turKapanisi', b.id], ['seferSonu', s.id, {}]]);
  });

  it('VOID ve kaçırma kanca çağırmaz; IFLAS seferSonu bir kez, kalıbın koşuluyla (kosulTuttu)', async () => {
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const v = (await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).tur;
    await svc.voidEt(v.id, VOID_NEDENI, {}, new Date(simdi));
    const sc = (await svc.seferAc(UID, 'X02', 'en')).sefer;
    const c = (await svc.turAcSunucu({ seferId: sc.id, karar: {}, idemKey: 'kanca-cagri' })).tur;
    simdi = C(20).closeTime + 1 + MUM_GECIKME_MS;
    await svc.mumlariIsle(c.id, [C(20)], new Date(simdi));
    expect((await turSatiri(c.id)).durum).toBe('KACIRILDI_GECERLI');
    expect(kancaCagrilari).toEqual([]);

    await temizle();
    const gorulen: unknown[] = [];
    kaliplar = [{ ...denemeKalibi({ iflasAltiP1x: 10_000_000 }), kosulTuttu: (_s, turlar) => (gorulen.push(turlar), turlar.some((x) => x.durum === 'KAPANDI' && x.netP1x !== null)) }];
    canliAt(20);
    const s2 = (await svc.seferAc(UID, 'X01', 'en')).sefer;
    const d = (await svc.turAc(UID, s2.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).tur;
    const e = (await svc.turAc(UID, s2.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).tur;
    simdi = C(78).closeTime + 1;
    await svc.mumlariIsle(d.id, MUMLAR.slice(20), new Date(simdi));
    await svc.mumlariIsle(e.id, MUMLAR.slice(20), new Date(simdi)); // sefer zaten IFLAS: ikinci seferSonu yok
    expect((await seferSatiri(s2.id)).durum).toBe('IFLAS');
    expect(kancaCagrilari).toEqual([['turKapanisi', d.id], ['seferSonu', s2.id, { kosulTuttu: true }], ['turKapanisi', e.id]]);
    expect(gorulen).toEqual([[expect.objectContaining({ durum: 'KAPANDI', oyuncuKarari: true }), expect.objectContaining({ durum: 'ACIK', netP1x: null })]]);
  });

  it('eşzamanlı üç işleme (iki mum işleme + VOID), 4 kez: KAPANDI kazanırsa turKapanisi + seferSonu TAM bir kez, VOID kazanırsa hiç', async () => {
    for (let i = 0; i < 4; i++) {
      await temizle();
      canliAt(20);
      const s = (await svc.seferAc(UID, 'X01', 'en')).sefer; // N = 2
      const a = (await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).tur;
      const b = (await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).tur;
      simdi = C(78).closeTime + 1;
      await svc.mumlariIsle(a.id, MUMLAR.slice(20), new Date(simdi));
      kancaCagrilari.length = 0;
      const svc2 = new TurServisi(ortam());
      await Promise.all([svc.mumlariIsle(b.id, MUMLAR.slice(20), new Date(simdi)), svc2.mumlariIsle(b.id, MUMLAR.slice(20), new Date(simdi)), svc.voidEt(b.id, 'yaris', {}, new Date(simdi))]);
      const t = await turSatiri(b.id);
      expect(kancaCagrilari).toEqual(t.durum === 'KAPANDI' ? [['turKapanisi', b.id], ['seferSonu', s.id, {}]] : []);
    }
  });

  it('kanca commit\'ten SONRA çağrılır (başka bağlantı turu KAPANDI okur); kanca hatası geçişi geri almaz, çağırana sızmaz', async () => {
    let okunan: string | null = null;
    const svc3 = new TurServisi({
      ...ortam(),
      kancalar: {
        kaynak: 'test',
        turKapanisi: async (id) => {
          okunan = (await prisma.skTrainTur.findUniqueOrThrow({ where: { id } })).durum;
          throw new Error('kanca düştü');
        },
        seferSonu: async () => undefined,
      },
    });
    const s = (await svc3.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc3.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } });
    simdi = C(78).closeTime + 1;
    await expect(svc3.mumlariIsle(tur.id, MUMLAR.slice(20), new Date(simdi))).resolves.toMatchObject({ durum: 'KAPANDI' });
    expect(okunan).toBe('KAPANDI');
    expect((await seferSatiri(s.id)).bitenTur).toBe(1);
  });

  it('varsayılan kancalar: ilerleme.service yoksa "yok" (no-op, uyarı); varsa onun turKapanisi/seferSonu\'su', async () => {
    const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-train-kanca-'));
    expect(varsayilanKancalar(kok).kaynak).toBe('yok');
    await expect(varsayilanKancalar(kok).turKapanisi('x')).resolves.toBeUndefined();
    const g = globalThis as unknown as { __trKanca: unknown[] };
    g.__trKanca = [];
    fs.writeFileSync(path.join(kok, 'ilerleme.service.js'), 'exports.turKapanisi = async (id) => { globalThis.__trKanca.push(["t", id]) };\nexports.seferSonu = async (id, sc) => { globalThis.__trKanca.push(["s", id, sc]) };\n');
    const k = varsayilanKancalar(kok);
    await k.turKapanisi('tur-1');
    await k.seferSonu('sefer-1', { kosulTuttu: true });
    expect([k.kaynak, g.__trKanca]).toEqual(['ilerleme.service', [['t', 'tur-1'], ['s', 'sefer-1', { kosulTuttu: true }]]]);
    const gercek = path.join(KOK, 'src/features/sk-train');
    expect(varsayilanKancalar(gercek).kaynak).toBe(fs.existsSync(path.join(gercek, 'ilerleme.service.ts')) ? 'ilerleme.service' : 'yok');
  });
});

// ═══ O · kopuş yüklemi (B4) ════════════════════════════════════════════════

describe('O · kopuş yüklemi her tikte, "-" aralık dahil (B4)', () => {
  /** P07 ikizi ("-" aralık): kilitten sonra 10 sn içinde dolum gelmezse askıda → VOID. */
  function anlikKalip(): KayitliKalip {
    return {
      id: 'likidite', canliFiyatGerekir: false, seferTanimi: (s) => ({ ...seferTanimi(s), aralik: '-' }),
      dogrula: () => ({}),
      ac: () => ({ durum: 'BEKLIYOR', sembol: 'BTCUSDT,ETHUSDT', aralik: '-', dolumlar: [], durumVerisi: { kilitMs: null } }),
      ilerlet: (_s, tur) => ({ durum: tur.durum, dolumlar: [], durumVerisi: tur.durumVerisi }),
      kararVer: (_s, _t, _k, _c, simdiMs) => ({ durum: 'ACIK', dolumlar: [], durumVerisi: { kilitMs: simdiMs } }),
      kopusVoidEdilirMi: (_s, tur, simdiMs) => tur.durum === 'ACIK' && simdiMs > (tur.durumVerisi as { kilitMs: number }).kilitMs + 10_000,
    };
  }
  /** P03 ikizi: canlı koparsa yalnız karar penceresindeki (BEKLIYOR) çağrı VOID. */
  const cagriKopus = (): KayitliKalip => ({ ...cagriKalibi(), kopusVoidEdilirMi: (_s, tur, _m, taze) => !taze && tur.durum === 'BEKLIYOR' });
  const taze = () => {
    canliFiyat = { sembol: 'BTCUSDT', fiyat: C(20).open, zamanMs: simdi - 500 };
  };

  it('askıdaki anlık tur VOID offline (canlı taze olsa da); canlı kopunca yalnız karar penceresindeki çağrı; yüklemsiz kalıp ve terminal tur dokunulmaz', async () => {
    kaliplar = [denemeKalibi(), cagriKopus(), anlikKalip()];
    const hat = new MumHatti(svc, sahteKaynak().kaynak);
    const sL = (await svc.seferAc(UID, 'X08', 'en')).sefer;
    const l = (await svc.turAc(UID, sL.id, { kalip: 'likidite', karar: {} })).tur;
    await svc.kararVer(UID, l.id, { karar: { asama: 'kilit' } });
    const sC = (await svc.seferAc(UID, 'X02', 'en')).sefer;
    const c = (await svc.turAcSunucu({ seferId: sC.id, karar: {}, idemKey: 'kopus-c' })).tur;
    const sT = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const t = (await svc.turAc(UID, sT.id, { kalip: 'tp-sl-tur', karar: { esik: 0.05 } })).tur;
    const kilit = simdi;

    simdi = kilit + 10_000;
    taze();
    expect((await hat.tikle(new Date(simdi))).kopusVoid).toBe(0);
    simdi = kilit + 10_001;
    taze();
    expect((await hat.tikle(new Date(simdi))).kopusVoid).toBe(1);
    expect((await turSatiri(l.id)).durum).toBe('VOID');
    expect(herkeseAcikSonuc((await turSatiri(l.id)).sonucJson)).toMatchObject({ void: KOPUS_VOID_NEDENI });
    expect((await turSatiri(c.id)).durum).toBe('BEKLIYOR');

    simdi += 1_000;
    canliFiyat = { sembol: 'BTCUSDT', fiyat: C(20).open, zamanMs: simdi - TAZE_MS - 1 };
    expect((await hat.tikle(new Date(simdi))).kopusVoid).toBe(1);
    const tc = await turSatiri(c.id);
    expect([tc.durum, herkeseAcikSonuc(tc.sonucJson)]).toEqual(['VOID', { void: KOPUS_VOID_NEDENI, canliTaze: false }]);
    expect((await turSatiri(t.id)).durum).toBe('ACIK');
    expect((await hat.tikle(new Date(simdi + 1_000))).kopusVoid).toBe(0);
    expect(zil.map((z) => z.olay)).toEqual([`tur:${l.id}:void`]); // oyuncunun turu zile; sunucunun açtığı çağrı değil
  });

  it('yüklemi olan kalıp kayıtlı değilse kopuş taraması sorgu atmaz (0)', async () => {
    expect(await svc.kopusTara(new Date(simdi))).toBe(0);
  });
});

// ═══ S · sonKapanmisMumlar (B5) + LESSON_NOT_READY (B6) ════════════════════

describe('S · sonKapanmisMumlar (B5) · LESSON_NOT_READY (B6)', () => {
  it('önbelleksiz ve sınır + 5 sn hizalı: 4,999 sn\'de önceki mum en yeni, 5 sn\'de yeni kapanan; her çağrı kaynağa gider; eksikse null', async () => {
    const { kaynak, istekler } = sahteKaynak();
    const sinir = C(25).openTime; // C24 bu sınırda kapandı
    const acilislar = (x: Mum[] | null) => x!.map((m) => m.openTime);
    simdi = sinir + 4_999;
    expect(acilislar(await sonKapanmisMumlar('BTCUSDT', '15m', 3, simdi, kaynak))).toEqual([C(21).openTime, C(22).openTime, C(23).openTime]);
    simdi = sinir + 5_000;
    const a = await sonKapanmisMumlar('BTCUSDT', '15m', 3, simdi, kaynak);
    const b = await sonKapanmisMumlar('BTCUSDT', '15m', 3, simdi, kaynak);
    expect(acilislar(a)).toEqual([C(22).openTime, C(23).openTime, C(24).openTime]);
    expect(a![2]).toEqual(C(24)); // kapanmış tam OHLC
    expect(b).toEqual(a);
    expect(istekler).toHaveLength(3);
    expect(await sonKapanmisMumlar('BTCUSDT', '15m', 3, simdi, sahteKaynak({ bosluk: C(23).openTime }).kaynak)).toBeNull();
    expect(await sonKapanmisMumlar('BTCUSDT', '15m', 3, simdi, sahteKaynak({ dusur: () => true }).kaynak)).toBeNull();
    expect(await sonKapanmisMumlar('BTCUSDT', '15m', 25, simdi, kaynak)).toEqual(MUMLAR.slice(0, 25)); // vektör C0'dan başlar
    expect(await sonKapanmisMumlar('BTCUSDT', '15m', 26, simdi, kaynak)).toBeNull(); // C(-1) yok: kısa pencere verilmez
    await expect(sonKapanmisMumlar('BTCUSDT', '15m', 5_001, simdi, kaynak)).rejects.toThrow(RangeError);
  });

  it('kalıp sefer tanımı veremiyorsa (null) ders liste dışı, detay ve sefer 409 LESSON_NOT_READY (sefer doğmaz); hata atarsa 404', async () => {
    kaliplar = [denemeKalibi(), cagriKalibi(), { ...denemeKalibi(), id: 'bolge', seferTanimi: () => null }];
    expect((await svc.dersler(UID, 'en')).map((d) => d.id)).toEqual(['X01', 'X02', 'X04', 'X06']);
    await expect(svc.ders(UID, 'X05', 'en')).rejects.toMatchObject({ statusCode: 409, code: 'LESSON_NOT_READY' });
    await expect(svc.seferAc(UID, 'X05', 'en')).rejects.toMatchObject({ statusCode: 409, code: 'LESSON_NOT_READY' });
    expect(await prisma.skTrainSefer.count()).toBe(0);
    kaliplar = [{ ...denemeKalibi(), id: 'bolge', seferTanimi: () => { throw new RangeError('kalıp kusuru'); } }];
    await expect(svc.seferAc(UID, 'X05', 'en')).rejects.toMatchObject({ statusCode: 404, code: 'LESSON_NOT_FOUND' });
  });
});

// ═══ W · 1m worker (B7) ════════════════════════════════════════════════════

describe('W · 1m worker — gerçek BTCUSDT 1m mumlar (B7)', () => {
  const M = (i: number) => BTC_1M[i]!;
  function canli1m(i: number) {
    simdi = M(i).openTime + 1_000;
    canliFiyat = { sembol: 'BTCUSDT', fiyat: M(i).open, zamanMs: simdi - 1_000 };
  }

  it('sınır + 5 sn\'de bir sorgu, mum mum; sonuç ikizle birebir (kapanış mumu, net, dolum kaynağı)', async () => {
    const kalip = denemeKalibi({ aralik: '1m' });
    kaliplar = [kalip];
    canli1m(0);
    const esik = 0.0015;
    const ikiz = new BellekTurMotoru({ saat: () => simdi, tazeMs: TAZE_MS, kaliplar: [kalip] });
    const is = ikiz.seferAc({ userId: UID, dersId: 'X06', icerikSurumu: 1, baslangicP1x: 1_000_000, hedefTur: 5, sabitler: SABITLER as unknown as DersSabitleri });
    const it_ = ikiz.turAc({ seferId: is.id, kalip: 'tp-sl-tur', karar: { esik }, canli: canliFiyat, idemKey: 'w', oyuncuKarari: true });
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik } });
    expect((await turSatiri(tur.id)).aralik).toBe('1m');
    const { kaynak, istekler } = sahteKaynak({ mumlar: BTC_1M });
    const hat = new MumHatti(svc, kaynak);
    simdi = M(1).openTime + 4_999;
    expect((await hat.tikle(new Date(simdi))).sorgu).toBe(0);
    simdi = M(1).openTime + 5_000;
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ sorgu: 1, islenen: 1 });
    expect(istekler[0]).toMatchObject({ baslangicMs: M(0).openTime, limit: 1 });
    for (let i = 2; i < BTC_1M.length && (await turSatiri(tur.id)).durum === 'ACIK'; i++) {
      simdi = M(i).openTime + 5_000;
      await hat.tikle(new Date(simdi));
    }
    for (let i = 0; i < BTC_1M.length && it_.durum === 'ACIK'; i++) {
      simdi = M(i).closeTime + 1 + MUM_GECIKME_MS;
      ikiz.mumlariIsle(it_.id, [M(i)]);
    }
    const t = await turSatiri(tur.id);
    expect([t.durum, it_.durum]).toEqual(['KAPANDI', 'KAPANDI']);
    expect(it_.kapanisMumMs).toBeGreaterThan(M(0).openTime); // ilk mumda kapanmadı: hat birden çok dakikayı yürüttü
    expect(Number(t.kapanisMumMs)).toBe(it_.kapanisMumMs);
    expect(Number(t.netP1x)).toBe(it_.netP1x);
    expect(t.dolumlar.map((d) => [Number(d.fiyat), d.kaynak])).toEqual(it_.dolumlar.map((d) => [d.fiyat, d.kaynak]));
    expect(t.dolumlar[1]!.kaynak).toBe(`mum-1m:${it_.kapanisMumMs}`);
    expect(istekler.every((x) => x.limit === 1)).toBe(true); // her sınırda tam bir yeni mum
  });

  it('kopuş: deneme aralığı 60 sn (4,999… değil, tam aralık), 3 deneme → eksik mumun beklendiği andan 2 dk sonra VOID', async () => {
    kaliplar = [denemeKalibi({ aralik: '1m' })];
    canli1m(0);
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.05 } });
    const hat = new MumHatti(svc, sahteKaynak({ mumlar: BTC_1M, dusur: () => true }).kaynak);
    const bas = M(1).openTime + MUM_GECIKME_MS;
    simdi = bas;
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ dusenDeneme: 1, voidEdilen: 0 });
    simdi = bas + 59_999;
    expect((await hat.tikle(new Date(simdi))).sorgu).toBe(0);
    simdi = bas + 60_000;
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ dusenDeneme: 1, voidEdilen: 0 });
    simdi = bas + 120_000;
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ dusenDeneme: 1, voidEdilen: 1 });
    expect(herkeseAcikSonuc((await turSatiri(tur.id)).sonucJson)).toMatchObject({ void: VOID_NEDENI, aralik: '1m', eksikMumMs: M(0).openTime, deneme: 3 });
  });
});

// ═══ A · örnek akışı + aggTrades (B8) ══════════════════════════════════════

/** Binance aggTrades ikizi GERÇEK işlemler üzerinde: startTime/endTime (≤ 1 saat, yoksa 400) ya da fromId; `limit` ilk N. */
function sahteAgg(satirlar: readonly AggSatiri[] = PAXG_AGG, ayar: { dusur?: () => boolean; govde?: () => unknown } = {}) {
  const istekler: Array<Record<string, string | number>> = [];
  const istek: AggIstegi = async (p) => {
    istekler.push({ ...p });
    if (ayar.dusur?.()) throw new Error('ağ yok');
    if (ayar.govde) return ayar.govde();
    if (p.startTime !== undefined && Number(p.endTime) - Number(p.startTime) > AGG_PENCERE_MS) throw new Error('400: pencere 1 saatten uzun');
    const r = p.fromId !== undefined ? satirlar.filter((x) => x.a >= Number(p.fromId)) : satirlar.filter((x) => x.T >= Number(p.startTime) && x.T <= Number(p.endTime));
    return r.slice(0, Number(p.limit)).map((x) => ({ a: x.a, p: x.p, q: x.q, f: x.a, l: x.a, T: x.T, m: false, M: true }));
  };
  return { istek, istekler };
}
const aggOzet = (x: AggSatiri) => [x.T, x.a, Number(x.p)];
const ornekOzet = (o: FiyatOrnegi) => [o.openTime, o.sira, o.close];
type Iz = Array<[number, string, number]>;

/** Mum içi sıra ikizi: iki çizgi. Mum İKİSİNE de değdiyse sıra mumda yok → işlem kaydı ister; örnekte çizgiyi geçen İLK örnek kapatır, o örneğin fiyatından. Gördüğü kanıtı `iz`e yazar. */
function siraKalibi(aralik: string): KayitliKalip {
  return {
    id: 'tp-sl-tur', canliFiyatGerekir: true, seferTanimi,
    dogrula(_s, k) {
      const x = k as { ust?: unknown; alt?: unknown; sembol?: unknown };
      if (typeof x?.ust !== 'number' || typeof x?.alt !== 'number' || typeof x?.sembol !== 'string') throw new TrainHatasi('INVALID_DECISION', 'cizgi');
      return { ust: x.ust, alt: x.alt, sembol: x.sembol };
    },
    ac: (_s, _k, canli) => ({
      durum: 'ACIK', sembol: canli!.sembol, aralik, durumVerisi: { iz: [] as Iz },
      dolumlar: [{ zamanMs: canli!.zamanMs, fiyat: canli!.fiyat, adet: 1, yon: 'BUY', ucretP1x: 0, kaynak: 'canli-1s' }],
    }),
    islemKaydiGerekir: (_s, tur, m) => {
      const { ust, alt } = tur.karar as { ust: number; alt: number };
      return m.high >= ust && m.low <= alt;
    },
    ilerlet(_s, tur, [m]) {
      const { ust, alt } = tur.karar as { ust: number; alt: number };
      const g = tur.dolumlar[0]!;
      const iz: Iz = [...(tur.durumVerisi as { iz: Iz }).iz];
      if (ornekMi(m!)) iz.push([m!.openTime, m!.ornek, m!.sira]);
      const dv = { iz };
      if (m!.closeTime <= g.zamanMs) return { durum: 'ACIK', dolumlar: [], durumVerisi: dv }; // girişten önceki kanıt
      if (!ornekMi(m!) && m!.high >= ust && m!.low <= alt) throw new Error('sıra mumda yok: işlem kaydı istenmeliydi');
      const fiyat = m!.high >= ust ? (ornekMi(m!) ? m!.close : ust) : m!.low <= alt ? (ornekMi(m!) ? m!.close : alt) : null;
      if (fiyat === null) return { durum: 'ACIK', dolumlar: [], durumVerisi: dv };
      const kaynak = ornekMi(m!) ? (m!.ornek === 'canli-1s' ? 'canli-1s' : `gecmis-aggTrades:${m!.sira}`) : `mum-${aralik}:${m!.openTime}`;
      return {
        durum: 'KAPANDI', netP1x: Math.round((fiyat - g.fiyat) * 100), durumVerisi: dv, sonuc: { neden: fiyat >= ust ? 'UST' : 'ALT', fiyat, ms: m!.openTime },
        dolumlar: [{ zamanMs: m!.openTime, fiyat, adet: 1, yon: 'SELL', ucretP1x: 0, kaynak }],
      };
    },
  };
}

const kurus = (x: number) => Math.round(x * 100) / 100;
const PAXG_ILK = PAXG_AGG[0]!; // 22:00:00.581, 4186.01 — dakikanın ilk gerçek işlemi

describe('A · aggTrades çekici (gerçek PAXG işlemleri)', () => {
  const bas = PAXG_1M[0]!.openTime;
  const son = PAXG_1M[9]!.closeTime;
  const gercek = PAXG_AGG.filter((x) => x.T >= bas && x.T <= son).map(aggOzet);
  const ayniMsEnCok = Math.max(...[...PAXG_AGG.reduce((m, x) => m.set(x.T, (m.get(x.T) ?? 0) + 1), new Map<number, number>()).values()]);

  it('her sayfa boyunda sonuç = gerçek kayıt (a sırası, eksiksiz); aynı ms sayfa sınırında bölünmez', async () => {
    expect(gercek).toHaveLength(187);
    expect(ayniMsEnCok).toBeGreaterThan(1); // veride aynı ms'de çok işlem VAR (ölçülen 5)
    for (let boy = ayniMsEnCok + 1; boy <= 60; boy++) {
      const k = await binanceIslemKaydi(sahteAgg().istek, boy).getir('PAXGUSDT', bas, son, 10_000);
      expect(k!.ornekler.map(ornekOzet)).toEqual(gercek);
      expect(k!.tamamMs).toBe(son);
      expect(k!.ornekler.every((o) => o.ornek === 'gecmis-aggTrades')).toBe(true);
    }
  });

  it('sayfa tavanında kısmi: tamamMs\'e dek eksiksiz, sonrası yok (bölünmüş ms yok)', async () => {
    const k = await binanceIslemKaydi(sahteAgg().istek, 20).getir('PAXGUSDT', bas, son, 2);
    expect(k!.sayfa).toBe(2);
    expect(k!.tamamMs).toBeLessThan(son);
    expect(k!.ornekler.map(ornekOzet)).toEqual(PAXG_AGG.filter((x) => x.T <= k!.tamamMs).map(aggOzet));
    const devam = await binanceIslemKaydi(sahteAgg().istek, 20).getir('PAXGUSDT', k!.tamamMs + 1, son, 10_000);
    expect([...k!.ornekler, ...devam!.ornekler].map(ornekOzet)).toEqual(gercek);
  });

  it('1 saatten uzun aralık pencerelere bölünür; işlemsiz dakika boş (gerçek); hata / bozuk / sırasız gövde → null', async () => {
    const ag = sahteAgg();
    const k = await binanceIslemKaydi(ag.istek).getir('PAXGUSDT', son - 3 * 3_600_000, son, 100);
    expect(k!.ornekler.map(ornekOzet)).toEqual(gercek);
    expect(ag.istekler.length).toBeGreaterThanOrEqual(4);
    expect(ag.istekler.every((p) => Number(p.endTime) - Number(p.startTime) <= AGG_PENCERE_MS)).toBe(true);
    const bos = await binanceIslemKaydi(sahteAgg().istek).getir('PAXGUSDT', PAXG_1M[9]!.openTime, PAXG_1M[9]!.closeTime, 5);
    expect(bos).toEqual({ ornekler: [], tamamMs: PAXG_1M[9]!.closeTime, sayfa: 1 });
    expect(await binanceIslemKaydi(sahteAgg(PAXG_AGG, { dusur: () => true }).istek).getir('PAXGUSDT', bas, son, 5)).toBeNull();
    expect(await binanceIslemKaydi(sahteAgg(PAXG_AGG, { govde: () => ({ code: -1121 }) }).istek).getir('PAXGUSDT', bas, son, 5)).toBeNull();
    const ters = [...PAXG_AGG.slice(0, 3)].reverse().map((x) => ({ ...x }));
    expect(await binanceIslemKaydi(sahteAgg(PAXG_AGG, { govde: () => ters }).istek).getir('PAXGUSDT', bas, son, 5)).toBeNull();
  });
});

describe('A · mum içi gerçek sıra (islemKaydiGerekir, gerçek PAXG 22:00 mumu)', () => {
  const m0 = PAXG_1M[0]!;
  const ust = kurus(Number(PAXG_ILK.p) + 0.5);
  const alt = kurus(Number(PAXG_ILK.p) - 0.2);
  async function kur() {
    kaliplar = [siraKalibi('1m')];
    simdi = PAXG_ILK.T + 500;
    canliFiyat = { sembol: 'PAXGUSDT', fiyat: Number(PAXG_ILK.p), zamanMs: PAXG_ILK.T };
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    return (await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { ust, alt, sembol: 'PAXGUSDT' } })).tur;
  }

  it('mum İKİ çizgiye de değdi → o mumun aggTrades\'i gerçek sırayla; kapanış = çizgiyi geçen İLK işlem, onun fiyatından', async () => {
    expect(m0.high >= ust && m0.low <= alt).toBe(true); // gerçek mum ikisine de değdi: sıra mumda yok
    const tur = await kur();
    const ilkGecen = PAXG_AGG.find((x) => x.T > PAXG_ILK.T && (Number(x.p) >= ust || Number(x.p) <= alt))!;
    expect(Number(ilkGecen.p)).toBeGreaterThanOrEqual(ust); // gerçek sıra: önce ÜST (mum kuralı "aynı mumda SL" derdi)
    const ag = sahteAgg();
    islemKaydi = binanceIslemKaydi(ag.istek);
    const hat = new MumHatti(svc, sahteKaynak({ mumlar: PAXG_1M }).kaynak);
    simdi = PAXG_1M[1]!.openTime + MUM_GECIKME_MS;
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ islenen: 1, dusenDeneme: 0, voidEdilen: 0 });
    const t = await turSatiri(tur.id);
    expect(t.durum).toBe('KAPANDI');
    expect([Number(t.dolumlar[1]!.fiyat), t.dolumlar[1]!.kaynak, t.dolumlar[1]!.zaman.getTime()]).toEqual([Number(ilkGecen.p), `gecmis-aggTrades:${ilkGecen.a}`, ilkGecen.T]);
    expect([Number(t.kapanisMumMs), Number(t.acilisMumMs)]).toEqual([ilkGecen.T, m0.openTime]);
    expect(herkeseAcikSonuc(t.sonucJson)).toEqual({ neden: 'UST', fiyat: Number(ilkGecen.p), ms: ilkGecen.T });
    const iz = (motorOku(t.sonucJson).durumVerisi as { iz: Iz }).iz;
    expect(iz.map((x) => x[2])).toEqual(PAXG_AGG.filter((x) => x.T >= m0.openTime && x.a <= ilkGecen.a).map((x) => x.a));
    expect(ag.istekler).toEqual([{ symbol: 'PAXGUSDT', startTime: m0.openTime, endTime: m0.closeTime, limit: 1000 }]);
  });

  it('çizgilere tek tek değen ya da değmeyen mumlar işlem kaydı istemez', async () => {
    kaliplar = [siraKalibi('1m')];
    simdi = PAXG_1M[2]!.openTime + 1_000;
    canliFiyat = { sembol: 'PAXGUSDT', fiyat: PAXG_1M[2]!.open, zamanMs: simdi - 1_000 };
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { ust: 4190, alt: 4180, sembol: 'PAXGUSDT' } });
    const ag = sahteAgg();
    islemKaydi = binanceIslemKaydi(ag.istek);
    const hat = new MumHatti(svc, sahteKaynak({ mumlar: PAXG_1M }).kaynak);
    simdi = PAXG_1M[9]!.closeTime + 1 + MUM_GECIKME_MS;
    await hat.tikle(new Date(simdi));
    const t = await turSatiri(tur.id);
    expect([t.durum, motorOku(t.sonucJson).sonIslenenMumMs]).toEqual(['ACIK', PAXG_1M[9]!.openTime]);
    expect(ag.istekler).toEqual([]);
  });

  it('işlem kaydı alınamazsa tur bekler (imleç mumun önünde), mum aralığıyla 3 deneme, sonra VOID "veri yok" (kaynak aggTrades)', async () => {
    const tur = await kur();
    islemKaydi = binanceIslemKaydi(sahteAgg(PAXG_AGG, { dusur: () => true }).istek);
    const hat = new MumHatti(svc, sahteKaynak({ mumlar: PAXG_1M }).kaynak);
    const bas = PAXG_1M[1]!.openTime + MUM_GECIKME_MS;
    simdi = bas;
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ dusenDeneme: 1, voidEdilen: 0 });
    let t = await turSatiri(tur.id);
    expect([t.durum, motorOku(t.sonucJson).sonIslenenMumMs]).toEqual(['ACIK', null]);
    expect(hat.kayitDurumu(tur.id)).toMatchObject({ eksikMs: m0.openTime, denemeler: 1, sonrakiDenemeMs: bas + 60_000 });
    simdi = bas + 59_999;
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ sorgu: 0, dusenDeneme: 0 });
    simdi = bas + 60_000;
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ dusenDeneme: 1, voidEdilen: 0 });
    simdi = bas + 120_000;
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ dusenDeneme: 1, voidEdilen: 1 });
    t = await turSatiri(tur.id);
    expect([t.durum, herkeseAcikSonuc(t.sonucJson)]).toEqual(['VOID', { void: VOID_NEDENI, sembol: 'PAXGUSDT', aralik: '1m', eksikMumMs: m0.openTime, kaynak: 'aggTrades', deneme: 3 }]);
  });
});

describe('A · örnek akışı (1s): canlı örnekler + boşlukta aggTrades (gerçek PAXG)', () => {
  const ONEK = 'test:sk-train-tur:ornek';
  const ANAHTAR = `${ONEK}:PAXG:1s`;
  const D0 = PAXG_1M[0]!.openTime;
  /** Fiyat yazıcısının yazacağı örnekler GERÇEK işlemlerden: 500 ms yuvası başına son işlem, skor = yuva sonu (`binance.service.ts` flush). */
  const CANLI = (() => {
    const yuva = new Map<number, AggSatiri>();
    for (const x of PAXG_AGG) yuva.set(Math.ceil(x.T / 500) * 500, x);
    return [...yuva.entries()].sort((a, b) => a[0] - b[0]).map(([f, x]) => ({ f, p: Number(x.p) }));
  })();
  const KOPUK: [number, number] = [D0 + 50_000, D0 + 70_000]; // canlı akış bu aralıkta yazılmadı
  const K0 = PAXG_ILK.T + 500 - TAZE_MS; // ilk kanıt kapsamı: açılış (giriş + 500 ms) − TAZE_MS
  const sonu = <T>(a: readonly T[]): T => a[a.length - 1]!;
  async function canliYaz(kopuk: [number, number] | null) {
    await redisClient.del(ANAHTAR);
    const uyeler = CANLI.filter((c) => !kopuk || c.f < kopuk[0] || c.f >= kopuk[1]).map((c) => ({ score: c.f, value: `${c.f}:${c.p}` }));
    await redisClient.zAdd(ANAHTAR, uyeler);
  }
  afterAll(async () => {
    if (redisClient.isOpen) await redisClient.del(ANAHTAR);
  });
  async function kur(ust: number, alt: number) {
    kaliplar = [siraKalibi(ORNEK_ARALIGI)];
    simdi = PAXG_ILK.T + 500;
    canliFiyat = { sembol: 'PAXGUSDT', fiyat: Number(PAXG_ILK.p), zamanMs: PAXG_ILK.T };
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    return (await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { ust, alt, sembol: 'PAXGUSDT' } })).tur;
  }
  const hatKur = (ag: ReturnType<typeof sahteAgg>) =>
    new MumHatti(svc, sahteKaynak().kaynak, { canli: redisCanliOrnekler(redisClient, ONEK), islemKaydi: binanceIslemKaydi(ag.istek), tazeMs: TAZE_MS });

  it('canlı koptuğu aralığın gerçek işlemleri araya girer; kanıt zaman + gerçek sırayla, tekrarsız; kısa kuyruk beklenir, uzun kuyruk doğrulanır', async () => {
    await canliYaz(KOPUK);
    const tur = await kur(4190, 4180); // çizgiler uzak: tur açık kalır, kalıbın gördüğü kanıt izlenir
    const ag = sahteAgg();
    const hat = hatKur(ag);
    // 1) W = D0 + 82 sn: son canlı örnek D0 + 80 sn (2 sn önce) → kuyruk kısa, kanıt orada durur
    simdi = D0 + 82_000 + ORNEK_GECIKME_MS;
    await hat.tikle(new Date(simdi));
    let t = await turSatiri(tur.id);
    expect(motorOku(t.sonucJson).sonIslenenMumMs).toBe(D0 + 80_000);
    const iz1 = (motorOku(t.sonucJson).durumVerisi as { iz: Iz }).iz;
    // kopukluğun gerçek işlemlerinin HEPSİ (komşu canlı örnekler arasındakiler) aggTrades'ten geldi
    const once = sonu(CANLI.filter((c) => c.f < KOPUK[0])).f;
    const sonra = CANLI.find((c) => c.f >= KOPUK[1])!.f;
    const kopukIslem = PAXG_AGG.filter((x) => x.T > once && x.T < sonra).map((x) => x.a);
    expect(kopukIslem.length).toBeGreaterThan(5);
    const izAgg = iz1.filter((x) => x[1] === 'gecmis-aggTrades').map((x) => x[2]);
    for (const a of kopukIslem) expect(izAgg).toContain(a);
    // canlı örneklerin hepsi (kapsam içinde, kopukluk dışı) — ve kopukluktaki hiçbiri
    const izCanli = iz1.filter((x) => x[1] === 'canli-1s').map((x) => x[0]);
    expect(izCanli).toEqual(CANLI.filter((c) => c.f > K0 && c.f <= D0 + 80_000 && (c.f < KOPUK[0] || c.f >= KOPUK[1])).map((c) => c.f));
    // sıra + tekrarsızlık
    const anahtarlar = iz1.map((x) => `${x[1]}:${x[2]}`);
    expect(new Set(anahtarlar).size).toBe(anahtarlar.length);
    for (let i = 1; i < iz1.length; i++) expect(iz1[i]![0]).toBeGreaterThanOrEqual(iz1[i - 1]![0]);
    // her istek bir boşluktu (> TAZE_MS) ve kısa kuyruk için istek yok
    expect(ag.istekler.every((p) => Number(p.endTime) - Number(p.startTime) + 2 > TAZE_MS)).toBe(true);
    expect(ag.istekler.some((p) => Number(p.endTime) > D0 + 80_000)).toBe(false);
    // 2) W = D0 + 89 sn: kuyruk 9 sn > TAZE_MS → aggTrades doğrular (işlem yok), kanıt W'ye ilerler
    const n = ag.istekler.length;
    simdi = D0 + 89_000 + ORNEK_GECIKME_MS;
    await hat.tikle(new Date(simdi));
    t = await turSatiri(tur.id);
    expect(motorOku(t.sonucJson).sonIslenenMumMs).toBe(D0 + 89_000);
    expect(ag.istekler.slice(n)).toEqual([{ symbol: 'PAXGUSDT', startTime: D0 + 80_001, endTime: D0 + 89_000, limit: 1000 }]);
    expect(t.durum).toBe('ACIK');
  });

  it('kapanış kopuklukta: çizgiyi geçen İLK gerçek işlem kapatır (aggTrades), onun fiyatından', async () => {
    await canliYaz(KOPUK);
    const alt = 4185.8;
    const ilkGecen = PAXG_AGG.find((x) => x.T > PAXG_ILK.T && Number(x.p) <= alt)!;
    expect(ilkGecen.T).toBeGreaterThan(KOPUK[0]);
    expect(ilkGecen.T).toBeLessThan(KOPUK[1]);
    expect(CANLI.filter((c) => c.f > PAXG_ILK.T && c.f < KOPUK[0]).every((c) => c.p > alt)).toBe(true);
    const tur = await kur(4190, alt);
    const hat = hatKur(sahteAgg());
    simdi = D0 + 89_000 + ORNEK_GECIKME_MS;
    await hat.tikle(new Date(simdi));
    const t = await turSatiri(tur.id);
    expect(t.durum).toBe('KAPANDI');
    expect([Number(t.dolumlar[1]!.fiyat), t.dolumlar[1]!.kaynak, Number(t.kapanisMumMs)]).toEqual([Number(ilkGecen.p), `gecmis-aggTrades:${ilkGecen.a}`, ilkGecen.T]);
  });

  it(`kopuklukta kayıt da yoksa kanıt boşluğun başında durur; ${ORNEK_DENEME_ARALIGI_MS / 1000} sn arayla ${GERI_DOLUM_DENEME} deneme → VOID "veri yok"`, async () => {
    await canliYaz(KOPUK);
    const tur = await kur(4190, 4180);
    let kopuk = true;
    const hat = hatKur(sahteAgg(PAXG_AGG, { dusur: () => kopuk }));
    const once = sonu(CANLI.filter((c) => c.f < KOPUK[0])).f;
    // doğal boşlukları (işlemsiz > 5 sn) doldurmak için kayıt GEREKİR: önce o kısım geçsin
    kopuk = false;
    simdi = once + 1 + ORNEK_GECIKME_MS;
    await hat.tikle(new Date(simdi));
    expect(motorOku((await turSatiri(tur.id)).sonucJson).sonIslenenMumMs).toBe(once);
    kopuk = true;
    const bas = D0 + 89_000 + ORNEK_GECIKME_MS;
    simdi = bas;
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ dusenDeneme: 1, voidEdilen: 0 });
    expect(motorOku((await turSatiri(tur.id)).sonucJson).sonIslenenMumMs).toBe(once);
    expect(hat.grupDurumu('PAXGUSDT', ORNEK_ARALIGI)).toMatchObject({ eksikMs: once, denemeler: 1 });
    simdi = bas + ORNEK_DENEME_ARALIGI_MS - 1;
    expect((await hat.tikle(new Date(simdi))).sorgu).toBe(0);
    simdi = bas + ORNEK_DENEME_ARALIGI_MS;
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ dusenDeneme: 1, voidEdilen: 0 });
    simdi = bas + 2 * ORNEK_DENEME_ARALIGI_MS;
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ dusenDeneme: 1, voidEdilen: 1 });
    const t = await turSatiri(tur.id);
    expect([t.durum, herkeseAcikSonuc(t.sonucJson)]).toEqual(['VOID', expect.objectContaining({ void: VOID_NEDENI, aralik: ORNEK_ARALIGI, eksikMs: once, kaynak: 'aggTrades', deneme: 3 })]);
  });

  it('canlı örnek okuyucu: aralıktaki örnekler sırayla; bozuk üye atlanır; kapsam dışı sembol boş', async () => {
    const k = `${ONEK}:BTC:1s`;
    await redisClient.del(k);
    await redisClient.zAdd(k, [{ score: 1_000, value: '1000:84000.5' }, { score: 1_500, value: 'bozuk' }, { score: 2_000, value: '2000:84001' }, { score: 3_000, value: '3000:84002' }]);
    const o = await redisCanliOrnekler(redisClient, ONEK).ornekler('BTCUSDT', 1_000, 2_000);
    expect(o!.map((x) => [x.openTime, x.close, x.ornek])).toEqual([[1_000, 84000.5, 'canli-1s'], [2_000, 84001, 'canli-1s']]);
    expect(await redisCanliOrnekler(redisClient, ONEK).ornekler('DOGEUSDT', 0, 5_000)).toEqual([]);
    await redisClient.del(k);
  });
});
