import nodemailer from 'nodemailer';

/**
 * SMTP e-posta gönderimi için paylaşılan Nodemailer transporter.
 *
 * NEDEN TEK VE HAVUZLU: Doğrulama kodu isteği başına ayrı bir transport
 * kurulduğunda her istek TCP + TLS el sıkışmasını ve SMTP kimlik doğrulamasını
 * sıfırdan ödüyordu. Bu bedel kayıt hunisinin en sıcak adımına biniyordu.
 * Havuz açık bağlantıyı yeniden kullanır; ikinci ve sonraki mektuplar el
 * sıkışma ödemez.
 *
 * NEDEN KISA TIMEOUT: Nodemailer varsayılanları connectionTimeout 120 sn,
 * greetingTimeout 30 sn, socketTimeout 600 sn. iOS istemcisinin isteği ise
 * 15 sn'de düşüyor (APIClient.timeout). Yani varsayılanlarla sunucu HÂLÂ
 * beklerken istemci çoktan "başarısız" demiş oluyordu. Değerler istemci
 * sınırının altına çekildi:
 *   • connectionTimeout 3 sn — sunucuya hiç ulaşılamıyorsa (DNS/ağ karadeliği)
 *     hata, çağıran taraftaki 5 sn'lik yanıt son tarihinden ÖNCE bilinsin;
 *     ikisi eşit olsaydı "gitti mi gitmedi mi" sorusu yarışa kalırdı.
 *   • greetingTimeout 3 sn — sunucu bağlantıyı kabul edip selam vermiyorsa da
 *     aynı şekilde erken bilinmeli.
 *
 * DİKKAT — `socketTimeout` BİR GÖNDERİM SON TARİHİ DEĞİLDİR (denetim bulgusu
 * 2026-08-05, nodemailer kaynağından doğrulandı: "Time of inactivity until the
 * connection is closed"). Yani bağlantının ATIL kalabileceği süredir.
 * İlk sürümde 5 sn'ye çekilmişti ve bu, havuzla BİRLİKTE yanlış eşleşmeydi:
 * havuzdaki her bağlantı son gönderimden 5 sn sonra ölüyor, yani havuzun tek
 * amacı olan TLS+kimlik doğrulama yeniden kullanımı düşük hacimli kayıt
 * hunisinde HİÇ gerçekleşmiyor; üstelik smtp-pool bunu ERROR seviyesinde
 * loglayıp alarmları kirletiyor ve atıl-kapanış yeni bir mesajın atanmasıyla
 * çakışırsa gidebilecek bir mektup için gönderim reddediliyordu.
 *
 * Yanıt süresini zaten `awaitMailWithin` (auth.controller) koruyor: kullanıcı
 * SMTP'yi beklemez. Dolayısıyla burada doğru değer, bağlantının makul bir
 * atıl pencerede canlı kalmasıdır.
 */
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: 465,
  secure: true,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
  pool: true,
  // Kayıt hunisi düşük hacimlidir; dar havuz sağlayıcının eşzamanlı bağlantı
  // sınırına takılma riskini de düşürür. Havuz doluysa mektup kuyruğa girer,
  // düşmez.
  maxConnections: 3,
  maxMessages: 100,
  connectionTimeout: 3000,
  greetingTimeout: 3000,
  // ATIL pencere (gönderim son tarihi DEĞİL — yukarıdaki nota bak).
  // Havuzun bağlantıyı yeniden kullanabilmesi için gönderimler arasında canlı
  // kalmalı; 60 sn nodemailer varsayılanının (1 saat) çok altında ama havuzu
  // işlevsiz bırakmayacak kadar uzun.
  socketTimeout: 60_000,
});

export default transporter;
