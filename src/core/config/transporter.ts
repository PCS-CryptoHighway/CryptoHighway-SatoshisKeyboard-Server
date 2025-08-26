import nodemailer from 'nodemailer';

/**
 * SMTP e-posta gönderimi için paylaşılan Nodemailer transporter.
 */
const transporter = nodemailer.createTransport({
  host: process.env.HOST,
  port: 465,
  secure: true,
  auth: {
    user: process.env.USER,
    pass: process.env.PASS,
  },
});

export default transporter;
