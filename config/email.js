import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
dotenv.config();


const transporter = nodemailer.createTransport({
  service: 'gmail', // Change email prov
  auth: {
    user: process.env.EMAIL_USER, // check on env
    pass: process.env.EMAIL_PASS,
  },
  tls: {
    rejectUnauthorized: process.env.NODE_ENV === 'production'
  }
});

export const sendEmail = async ({ to, subject, text, html }) => {
  if (!to) throw new Error('Email recipient (to) is required');
  if (!subject) throw new Error('Email subject is required');

  const mailOptions = {
    from: process.env.EMAIL_USER,
    to,
    subject,
    text,
    html
  };

  try {
    await transporter.sendMail(mailOptions);
  } catch (err) {
    const wrapped = new Error(`Failed to send email: ${err.message}`);
    wrapped.original = err;
    throw wrapped;
  }
};

export const sendVerificationEmail = async (to, code) => {
  const subject = 'CampusCoin Email Verification';
  const text = `Your verification code is: ${code}`;
  const html = buildHtmlTemplate({
    preheader: 'Your CampusCoin verification code',
    headline: 'Email Verification',
    body: `<p>Your verification code is: <strong>${escapeHtml(code)}</strong></p><p>This code will expire in 10 minutes.</p>`,
    ctaText: null,
    ctaUrl: null
  });
  await sendEmail({ to, subject, text, html });
};
  export const sendForgotPasswordEmail = async (to, code) => {
    const subject = 'CampusCoin Password Reset Request';
    const text = `Did you request a password reset?\n\nHere is your verification code: ${code}\n\nIf you did not request this, you can ignore this email.`;
    const html = buildHtmlTemplate({
      preheader: 'CampusCoin password reset request',
      headline: 'Password Reset Requested',
      body: `<p>Did you request a password reset?</p><p>Your verification code is: <strong>${escapeHtml(code)}</strong></p><p>If you did not request this, you can ignore this email.</p>`,
      ctaText: null,
      ctaUrl: null
    });
    await sendEmail({ to, subject, text, html });
  };

export const buildHtmlTemplate = ({
  title = 'CampusCoin',
  preheader = '',
  headline = '',
  body = '',
  ctaText = null,
  ctaUrl = null,
  footer = null
} = {}) => {
  const footerText = footer || `© ${new Date().getFullYear()} CampusCoin. All rights reserved.`;
  return (`<!doctype html>
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>${escapeHtml(title)}</title>
    </head>
    <body style="margin:0;padding:0;background:#f3f6f9;font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
      <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
        <tr>
          <td align="center" style="padding:32px 12px;">
            <table width="680" cellpadding="0" cellspacing="0" role="presentation" style="max-width:680px;width:100%;background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 6px 32px 0 rgba(16, 185, 129, 0.10);">
              <tr>
                <td style="background:linear-gradient(90deg,#34d399,#10b981);padding:28px 36px;color:#fff;">
                  <div>
                    <div style="font-size:20px;font-weight:700;letter-spacing:0.02em;">CampusCoin</div>
                    <div style="font-size:13px;opacity:0.92;margin-top:2px;">${escapeHtml(preheader)}</div>
                  </div>
                </td>
              </tr>

              <tr>
                <td style="padding:36px 32px;color:#064e3b;">
                  ${headline ? `<h1 style="margin:0 0 16px;font-size:24px;color:#059669;font-weight:800;letter-spacing:0.01em;">${escapeHtml(headline)}</h1>` : ''}
                  <div style="font-size:16px;color:#065f46;line-height:1.7;">${body}</div>

                  <!-- prominent code box (used for verification codes) -->
                  ${/\<strong\>.*code.*\<\/strong\>/i.test(body) || body.includes('<strong>') ? `
                    <div style="margin-top:24px;display:flex;justify-content:center;">
                      <div style="background:#e6fcf5;border:2px dashed #34d399;padding:22px 38px;border-radius:12px;font-size:24px;letter-spacing:6px;font-weight:800;color:#059669;box-shadow:0 2px 12px 0 rgba(52, 211, 153, 0.08);">${body.match(/<strong>(.*?)<\/strong>/)?.[1] || ''}</div>
                    </div>
                  ` : ''}

                  ${ctaText && ctaUrl ? `<div style="margin-top:28px;text-align:center;"><a href="${escapeAttr(ctaUrl)}" style="background:linear-gradient(90deg,#34d399,#06b6d4);color:#fff;padding:14px 28px;border-radius:8px;text-decoration:none;display:inline-block;font-weight:700;box-shadow:0 2px 8px 0 rgba(52,211,153,0.10);font-size:16px;letter-spacing:0.04em;">${escapeHtml(ctaText)}</a></div>` : ''}

                  <p style="margin-top:28px;font-size:14px;color:#64748b;">If you didn't request this, you can safely ignore this email.</p>
                </td>
              </tr>

              <tr>
                <td style="background:#f0fdf4;padding:22px 36px;border-top:1px solid #d1fae5;color:#059669;font-size:14px;">
                  ${escapeHtml(footerText)}
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
  </html>`);
};

const escapeHtml = (str) => {
  if (!str && str !== 0) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

const escapeAttr = (str) => {
  return escapeHtml(str).replace(/\n/g, '').replace(/\r/g, '');
};

export { escapeHtml, escapeAttr };
