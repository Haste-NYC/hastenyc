import type { VercelRequest, VercelResponse } from '@vercel/node';
import { randomBytes } from 'crypto';
import { Resend } from 'resend';
import {
  SITE_URL,
  canonicalEmail,
  emailShell,
  getSupabase,
  paragraph,
} from '../lib/mailing-list.js';

// One confirmation email per inbox (canonical address) per window.
// Stops the form from being used to flood someone's inbox.
const RESEND_WINDOW_MS = 24 * 60 * 60 * 1000;

function buildConfirmEmailHtml(confirmUrl: string): string {
  return emailShell(
    'Confirm your email',
    paragraph('Someone (hopefully you) entered this address to download Conform Studio from haste.nyc.') +
      paragraph('Click below to confirm and get product updates. If this wasn\'t you, ignore this email and you won\'t hear from us again.'),
    { href: confirmUrl, label: 'Confirm email' },
  );
}

function setCorsHeaders(res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', process.env.FRONTEND_URL || '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { email, source, website } = req.body || {};

  // Honeypot: the "website" field is hidden from people. Bots fill it in.
  // Pretend success so they don't learn anything.
  if (website) {
    return res.status(200).json({ success: true });
  }

  if (!email || typeof email !== 'string') {
    return res.status(400).json({ error: 'email is required' });
  }

  // Length cap first (RFC max is 254), then a pattern with no ambiguous
  // backtracking: dots split the domain into labels that can't contain dots.
  const emailRegex = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
  if (email.length > 254 || !emailRegex.test(email.trim())) {
    return res.status(400).json({ error: 'Invalid email format' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const emailCanonical = canonicalEmail(normalizedEmail);
  const signupSource = typeof source === 'string' && source ? source.slice(0, 64) : 'unknown';

  const supabase = getSupabase();
  if (!supabase) {
    console.error('[notify/signup] Supabase not configured');
    return res.status(200).json({ success: true });
  }

  try {
    const { data: existing } = await supabase
      .from('mailing_list')
      .select('id, confirmed_at')
      .eq('email', normalizedEmail)
      .maybeSingle();

    // Already confirmed: nothing to send.
    if (existing?.confirmed_at) {
      return res.status(200).json({ success: true });
    }

    // Was a confirmation already sent to this inbox (any dot/plus variant) recently?
    const since = new Date(Date.now() - RESEND_WINDOW_MS).toISOString();
    const { count: recentSends } = await supabase
      .from('mailing_list')
      .select('id', { count: 'exact', head: true })
      .eq('email_canonical', emailCanonical)
      .gte('confirm_sent_at', since);

    const shouldSend = !recentSends;
    const token = randomBytes(24).toString('hex');

    const row: Record<string, unknown> = {
      email: normalizedEmail,
      email_canonical: emailCanonical,
    };
    if (!existing) row.source = signupSource;
    if (shouldSend) {
      row.confirm_token = token;
      row.confirm_sent_at = new Date().toISOString();
    }

    const { error } = await supabase.from('mailing_list').upsert(row, { onConflict: 'email' });
    if (error) {
      console.error('[notify/signup] Supabase upsert error:', error);
      return res.status(200).json({ success: true });
    }

    if (!shouldSend) {
      return res.status(200).json({ success: true });
    }

    const resendKey = process.env.RESEND_API_KEY;
    if (resendKey) {
      const resend = new Resend(resendKey);
      const confirmUrl = `${SITE_URL}/api/notify/confirm?token=${token}`;
      await resend.emails.send({
        from: process.env.RESEND_FROM_EMAIL || 'Conform Studio <noreply@conform.studio>',
        replyTo: 'jordan@haste.nyc',
        to: normalizedEmail,
        subject: 'Confirm your email for Conform Studio',
        html: buildConfirmEmailHtml(confirmUrl),
      });
    }
  } catch (err: any) {
    console.error('[notify/signup] Error:', err.message);
  }

  // Slack is notified from /api/notify/confirm once the address is confirmed,
  // so the channel only shows real people.
  res.status(200).json({ success: true });
}
