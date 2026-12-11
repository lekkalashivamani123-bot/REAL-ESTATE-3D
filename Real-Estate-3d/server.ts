import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import nodemailer from 'nodemailer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Simple in-memory rate limiter for contact inquiries
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxRequests = 12;
  const current = rateBuckets.get(ip);
  if (!current || now > current.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= maxRequests) return false;
  current.count += 1;
  return true;
}

function stripHeaderBreaks(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 140;
}

function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
}

function createSmtpTransport() {
  const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user: process.env.SMTP_USER!.trim(),
      pass: process.env.SMTP_PASS!.trim(),
    },
  });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      smtpConfigured: isSmtpConfigured(),
    });
  });

  app.post('/api/contact', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        message: 'Too many viewing requests sent recently. Please wait a few minutes and try again.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const rawName = typeof body?.name === 'string' ? stripHeaderBreaks(body.name) : '';
    const rawEmail = typeof body?.email === 'string' ? stripHeaderBreaks(body.email) : '';
    const rawPhone = typeof body?.phone === 'string' ? stripHeaderBreaks(body.phone) : '';
    const rawDate = typeof body?.preferredDate === 'string' ? stripHeaderBreaks(body.preferredDate) : '';
    const rawResidence =
      typeof body?.residence === 'string'
        ? stripHeaderBreaks(body.residence)
        : 'General Private Gallery Presentation';
    const rawMessage = typeof body?.message === 'string' ? body.message.trim() : '';

    if (rawName.length < 2 || rawName.length > 100) {
      res.status(400).json({ ok: false, message: 'Please provide your full name (2–100 characters).' });
      return;
    }
    if (!isValidEmail(rawEmail)) {
      res.status(400).json({ ok: false, message: 'Please enter a valid email address.' });
      return;
    }
    if (rawPhone.length < 6 || rawPhone.length > 40) {
      res.status(400).json({ ok: false, message: 'Please enter a valid telephone number.' });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      res.status(400).json({ ok: false, message: 'Please select a preferred viewing date.' });
      return;
    }
    if (rawMessage.length > 1500) {
      res.status(400).json({ ok: false, message: 'Message must be 1,500 characters or fewer.' });
      return;
    }

    if (!isSmtpConfigured()) {
      res.status(503).json({
        ok: false,
        code: 'SMTP_NOT_CONFIGURED',
        message: 'SMTP email credentials are not configured on the server yet.',
      });
      return;
    }

    const smtpUser = process.env.SMTP_USER!.trim();
    const fromName = stripHeaderBreaks(process.env.SMTP_FROM_NAME || 'Vespera Residences');
    const recipientEmail = (process.env.CONTACT_TO_EMAIL || smtpUser).trim();

    const safeName = escapeHtml(rawName);
    const safeEmail = escapeHtml(rawEmail);
    const safePhone = escapeHtml(rawPhone);
    const safeDate = escapeHtml(rawDate);
    const safeResidence = escapeHtml(rawResidence || 'General Private Gallery Presentation');
    const safeMessage = escapeHtml(rawMessage || 'No additional notes provided.').replace(/\n/g, '<br />');

    try {
      const transporter = createSmtpTransport();

      // 1. Send inquiry email to sales gallery
      await transporter.sendMail({
        from: `"${fromName}" <${smtpUser}>`,
        to: recipientEmail,
        replyTo: rawEmail,
        subject: `Private Viewing Request · ${rawResidence || 'Vespera Residences'} · ${rawName}`,
        text: [
          `New Private Viewing Request — Vespera Residences`,
          `Name: ${rawName}`,
          `Email: ${rawEmail}`,
          `Phone: ${rawPhone}`,
          `Preferred Date: ${rawDate}`,
          `Residence: ${rawResidence}`,
          `Message:\n${rawMessage || 'None'}`,
        ].join('\n'),
        html: `
          <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1B1F26; background: #F7F4EE; padding: 28px; border: 1px solid #DFD8CA;">
            <p style="font-size: 12px; letter-spacing: 0.08em; color: #9B7348; margin: 0 0 8px 0;">VESPERA RESIDENCES · PRIVATE SALES GALLERY</p>
            <h1 style="font-size: 24px; font-weight: 500; margin: 0 0 18px 0;">New Viewing Reservation</h1>
            <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
              <tr><td style="padding: 8px 0; color: #6E675E; width: 140px;">Client</td><td style="padding: 8px 0; font-weight: 600;">${safeName}</td></tr>
              <tr><td style="padding: 8px 0; color: #6E675E;">Email</td><td style="padding: 8px 0;">${safeEmail}</td></tr>
              <tr><td style="padding: 8px 0; color: #6E675E;">Phone</td><td style="padding: 8px 0;">${safePhone}</td></tr>
              <tr><td style="padding: 8px 0; color: #6E675E;">Preferred Date</td><td style="padding: 8px 0; font-weight: 600;">${safeDate}</td></tr>
              <tr><td style="padding: 8px 0; color: #6E675E;">Residence</td><td style="padding: 8px 0;">${safeResidence}</td></tr>
            </table>
            <div style="margin-top: 18px; padding-top: 16px; border-top: 1px solid #DFD8CA;">
              <p style="font-size: 12px; color: #6E675E; margin: 0 0 6px 0;">Notes</p>
              <p style="font-size: 14px; line-height: 1.6; margin: 0;">${safeMessage}</p>
            </div>
          </div>
        `,
      });

      // 2. Send automatic confirmation email to visitor
      let confirmationSent = false;
      try {
        await transporter.sendMail({
          from: `"${fromName}" <${smtpUser}>`,
          to: rawEmail,
          subject: `Your Private Viewing Request at Vespera Residences (${rawDate})`,
          text: [
            `Dear ${rawName},`,
            ``,
            `Thank you for your interest in Vespera Residences.`,
            `We have received your private viewing request for ${rawResidence} on ${rawDate}.`,
            `An architectural advisor from Port Aurelia Harbourfront will contact you shortly at ${rawPhone} to confirm your appointment time.`,
            ``,
            `Warm regards,`,
            `Vespera Residences Private Sales Gallery`,
          ].join('\n'),
          html: `
            <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1B1F26; background: #F7F4EE; padding: 30px; border: 1px solid #DFD8CA;">
              <p style="font-size: 12px; letter-spacing: 0.08em; color: #9B7348; margin: 0 0 8px 0;">VESPERA RESIDENCES · PORT AURELIA HARBOURFRONT</p>
              <h1 style="font-size: 24px; font-weight: 500; margin: 0 0 14px 0;">Thank you, ${safeName}.</h1>
              <p style="font-size: 14px; line-height: 1.65; color: #393E46;">
                We have registered your request for a private architectural viewing. Our senior residence advisor will confirm your appointment shortly.
              </p>
              <div style="margin: 20px 0; padding: 16px; background: #EFEAE0; border: 1px solid #DDD5C7;">
                <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Preferred Date:</strong> ${safeDate}</p>
                <p style="margin: 0; font-size: 13px;"><strong>Residence:</strong> ${safeResidence}</p>
              </div>
              <p style="font-size: 12px; color: #6E675E; margin: 0;">
                Vespera Residences Private Sales Gallery · Parcel 04, Port Aurelia Harbourfront
              </p>
            </div>
          `,
        });
        confirmationSent = true;
      } catch (confirmErr) {
        console.error('Visitor confirmation email failed:', confirmErr instanceof Error ? confirmErr.message : 'unknown');
      }

      res.json({
        ok: true,
        confirmationSent,
        message: `Thank you, ${rawName}. Your viewing request for ${rawDate} has been sent to our Private Sales Gallery.`,
      });
    } catch (err) {
      console.error('SMTP delivery error:', err instanceof Error ? err.message : 'unknown');
      res.status(502).json({
        ok: false,
        message: 'Failed to send email via SMTP. Please verify your SMTP host, port, and App Password credentials.',
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Vespera Residences server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
