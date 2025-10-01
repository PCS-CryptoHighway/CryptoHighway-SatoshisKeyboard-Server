import nodemailer from 'nodemailer';

/**
 * SMTP e-posta gönderimi için paylaşılan Nodemailer transporter.
 */
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: 465,
  secure: true,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export default transporter;
