import request from 'supertest';
import app from '../../src/app';
import { checkUsernameSchema } from '../../src/features/auth/auth.schema';
import { createUserSchema } from '../../src/features/user/user.schema';

/**
 * KULLANICI ADI SÖZLEŞMESİ — TEK KAYNAK OLDUĞUNUN KANITI.
 *
 * Canlı kilit şuydu: `POST /auth/check-username` "müsait" diyor, kullanıcı
 * avatarını seçip son adıma geliyor ve `POST /users` aynı ismi 400 ile geri
 * çeviriyordu. İki uç iki farklı kural taşıdığı sürece bu tuzak her istemcide
 * yeniden kurulur — bu yüzden kanıt, kuralın METNİNE değil, İKİ UCUN AYNI
 * CEVABI VERDİĞİNE bakar.
 */
describe('kullanıcı adı sözleşmesi tek kaynaktan gelmeli', () => {
  // Gerçek kayıt ekranından gelebilecek hâller. Her biri için iki şema da AYNI
  // kararı vermek zorundadır; "kabul mü" sorusunun cevabı tek olmalıdır.
  const candidates: Array<{ username: string; why: string }> = [
    { username: 'reader', why: 'sade geçerli isim' },
    { username: 'reader_01.x', why: 'alt çizgi ve nokta serbest' },
    { username: 'ab', why: 'çok kısa' },
    { username: '1player', why: 'rakamla başlıyor — oluşturma bunu reddeder' },
    { username: '_leading', why: 'alt çizgiyle başlıyor' },
    { username: 'has space', why: 'boşluk içeriyor' },
    { username: 'has-dash', why: 'tire içeriyor' },
    { username: 'türkçe', why: 'ASCII dışı harf' },
    { username: 'a'.repeat(30), why: 'tam sınırda uzunluk' },
    { username: 'a'.repeat(31), why: '30 üstü — oluşturma bunu reddeder' },
    { username: 'a'.repeat(32), why: 'eski kontrol ucunun tavanı' },
  ];

  it.each(candidates)('"$username" ($why) için iki uç da aynı kararı vermeli', ({ username }) => {
    const checkAccepts = checkUsernameSchema.safeParse({ body: { username } }).success;
    const createAccepts = createUserSchema.safeParse({
      body: {
        username,
        platform: 'IOS',
        birthDate: '1990-01-01',
      },
    }).success;

    expect({ username, checkAccepts }).toEqual({ username, checkAccepts: createAccepts });
  });

  it('"müsait" cevabı, hesabın gerçekten açılabileceği anlamına gelmeli', async () => {
    // Kayıt hunisinin tam kilit noktası: kullanıcı bu ismi yazıyor, uç "müsait"
    // diyor, sonra hesap açılmıyordu. Artık uç en baştan dürüst konuşur.
    const res = await request(app).post('/auth/check-username').send({ username: '1player' });

    expect(res.status).toBe(400);
    expect(res.body.data?.exists).toBeUndefined();
    expect(res.body.message).toMatch(/must start with a letter/i);
  });

  it('31 karakterlik isim kontrol ucunda da reddedilmeli', async () => {
    const res = await request(app)
      .post('/auth/check-username')
      .send({ username: 'a'.repeat(31) });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/at most 30 characters/i);
  });
});
