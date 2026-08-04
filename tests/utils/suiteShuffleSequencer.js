/* eslint-disable @typescript-eslint/no-var-requires */
/**
 * SIRA BAĞIMSIZLIĞI KAPISI — suite (dosya) sırasını KARIŞTIRIR.
 *
 * NEDEN VAR
 * Bu suite tek işçiyle (`maxWorkers: 1`) PAYLAŞILAN bir Postgres üzerinde
 * koşar. Böyle bir kurulumda en sinsi sahte-yeşil, bir suite'in kendi
 * durumunu kurmayıp ÖNCEKİ suite'in bıraktığı satırlara yaslanmasıdır: CI'da
 * dosya sırası değişince sessizce kırmızıya döner.
 *
 * Jest'in `--randomize` bayrağı bu iş için YANLIŞ araçtır — o, DOSYA İÇİ test
 * sırasını da karıştırır ve "önce yarat, sonra 409 bekle" gibi kasıtlı olarak
 * ardışık anlatıları da kırar. Bu sequencer YALNIZ dosya sırasını karıştırır,
 * dosya içi sırayı AYNEN korur; böylece ölçtüğü tek şey suite'ler arası
 * (DB durumu / modül durumu) bağlantıdır.
 *
 * KULLANIM
 *   npm run test:shuffle                 (rastgele tohum)
 *   SUITE_SHUFFLE_SEED=42 npm run test:shuffle   (tekrarlanabilir tohum)
 *
 * KABUL KRİTERİ: kırılan suite kümesi normal sıradakiyle AYNI olmalı.
 */
const Sequencer = require('@jest/test-sequencer').default;

const seed = Number(process.env.SUITE_SHUFFLE_SEED) || Math.floor(Math.random() * 1e9);

// Deterministik LCG — aynı tohum aynı sırayı verir (hata tekrar üretilebilsin).
let state = seed >>> 0 || 1;
const rnd = () => {
  state = (state * 1664525 + 1013904223) >>> 0;
  return state / 4294967296;
};

class SuiteShuffleSequencer extends Sequencer {
  sort(tests) {
    // eslint-disable-next-line no-console
    console.log(`[suiteShuffleSequencer] SUITE_SHUFFLE_SEED=${seed}`);
    const arr = [...tests];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

module.exports = SuiteShuffleSequencer;
