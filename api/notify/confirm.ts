import type { VercelRequest, VercelResponse } from '@vercel/node';
import { Resend } from 'resend';
import { notifySignup } from '../lib/slack.js';
import {
  SITE_URL,
  confirmPage,
  emailShell,
  escapeHtml,
  getSupabase,
  paragraph,
} from '../lib/mailing-list.js';

function buildWelcomeEmailHtml(): string {
  return emailShell(
    'Welcome to Conform Studio',
    paragraph('Thank you for trying Conform Studio. We built it to make conforming and syncing your edit timelines fast and painless.') +
      paragraph('Download the app, drop in your project, and let Conform Studio handle the rest. If you have any questions or feedback, reply to this email -- we read everything.'),
    { href: `${SITE_URL}/download`, label: 'Download Conform Studio' },
  );
}

function sendHtml(res: VercelResponse, status: number, html: string) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.status(status).send(html);
}

const INVALID = confirmPage(
  'Link expired',
  '<p>This confirmation link is invalid or was already used.</p>' +
    `<a class="btn" href="${SITE_URL}/download">Go to download</a>`,
);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const token =
    (req.method === 'POST' ? req.body?.token : req.query?.token) as string | undefined;

  if (!token || typeof token !== 'string' || !/^[a-f0-9]{48}$/.test(token)) {
    return sendHtml(res, 400, INVALID);
  }

  // GET only shows a button. Email security scanners open every link in an
  // email automatically, so confirming on GET would let them confirm for people.
  if (req.method === 'GET') {
    return sendHtml(
      res,
      200,
      confirmPage(
        'Confirm your email',
        '<p>One click and you\'re on the list for Conform Studio updates.</p>' +
          `<form method="POST" action="/api/notify/confirm"><input type="hidden" name="token" value="${escapeHtml(token)}"><button type="submit">Confirm email</button></form>`,
      ),
    );
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabase = getSupabase();
  if (!supabase) return sendHtml(res, 500, INVALID);

  const { data: row, error } = await supabase
    .from('mailing_list')
    .update({ confirmed_at: new Date().toISOString(), confirm_token: null })
    .eq('confirm_token', token)
    .is('confirmed_at', null)
    .select('email, source')
    .maybeSingle();

  if (error || !row) {
    if (error) console.error('[notify/confirm] Supabase error:', error);
    return sendHtml(res, 400, INVALID);
  }

  try {
    await notifySignup(row.email, row.source || 'unknown');
  } catch (err: any) {
    console.error('[notify/confirm] Slack error:', err.message);
  }

  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    try {
      const resend = new Resend(resendKey);
      await resend.emails.send({
        from: process.env.RESEND_FROM_EMAIL || 'Conform Studio <noreply@conform.studio>',
        replyTo: 'jordan@haste.nyc',
        to: row.email,
        subject: 'Welcome to Conform Studio',
        html: buildWelcomeEmailHtml(),
      });
    } catch (err: any) {
      console.error('[notify/confirm] Resend error:', err.message);
    }
  }

  return sendHtml(
    res,
    200,
    confirmPage(
      'You\'re confirmed',
      '<p>Thanks! You\'ll get Conform Studio updates at this address.</p>' +
        `<a class="btn" href="${SITE_URL}/download">Download Conform Studio</a>`,
    ),
  );
}
