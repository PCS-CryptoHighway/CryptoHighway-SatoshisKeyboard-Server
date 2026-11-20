/**
 * #272 · kesim modül bayrağı — controller'sız, bağımlılıksız sabit modülü.
 * `kesim.route` (→ `kesim.controller` → `req.locale` genişletmesi) worker programının
 * import grafiğine girmesin diye ayrı: `arcade.service` bayrağı buradan okur
 * (iniş geri alındı e03e5f03: worker `kesim.controller.ts(33,55) TS2339 locale`).
 */
export const SK_KESIM_BAYRAGI = 'SK_CUTOFF_ENABLED';
