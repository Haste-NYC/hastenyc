import { createClient } from '@supabase/supabase-js';

export const SITE_URL = 'https://www.haste.nyc';

const GMAIL_DOMAINS = new Set(['gmail.com', 'googlemail.com']);

/**
 * Collapse address variants that land in the same inbox.
 * Gmail ignores dots and anything after "+", so
 * s.u.p.e.r+x@gmail.com and super@gmail.com are one mailbox.
 * For other providers only the "+tag" is stripped.
 */
export function canonicalEmail(email: string): string {
  const [rawLocal, rawDomain] = email.trim().toLowerCase().split('@');
  if (!rawLocal || !rawDomain) return email.trim().toLowerCase();
  let local = rawLocal.split('+')[0];
  let domain = rawDomain;
  if (GMAIL_DOMAINS.has(domain)) {
    local = local.replace(/\./g, '');
    domain = 'gmail.com';
  }
  return `${local}@${domain}`;
}

export function getSupabase() {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
  if (!supabaseUrl || !supabaseKey) return null;
  return createClient(supabaseUrl, supabaseKey);
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Shared dark email shell matching the existing Conform Studio emails. */
export function emailShell(title: string, bodyHtml: string, cta?: { href: string; label: string }): string {
  const button = cta
    ? `<a href="${cta.href}" style="display:inline-block;background-color:#fff;color:#000;font-size:13px;font-weight:600;text-decoration:none;padding:10px 24px;border-radius:8px;">${cta.label}</a>`
    : '';
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background-color:#0a0a0a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0a0a0a;padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;">
          <tr>
            <td style="padding-bottom:32px;text-align:center;">
              <p style="margin:0;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#888;">Haste NYC</p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#141414;border:1px solid #222;border-radius:16px;padding:40px 32px;text-align:center;">
              <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#f5f5f5;">${title}</h1>
              ${bodyHtml}
              ${button}
            </td>
          </tr>
          <tr>
            <td style="padding-top:24px;text-align:center;">
              <p style="margin:0;font-size:11px;color:#555;">
                Conform Studio by <a href="${SITE_URL}" style="color:#888;text-decoration:none;">Haste NYC</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function paragraph(text: string): string {
  return `<p style="margin:0 0 28px;font-size:14px;color:#888;line-height:1.6;">${text}</p>`;
}

/** Simple full-page HTML response for the confirm endpoint (browser, not email). */
export function confirmPage(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex">
  <title>${title} | Conform Studio</title>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0a0a0a;color:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:20px;box-sizing:border-box}
    .card{max-width:440px;width:100%;background:#141414;border:1px solid #222;border-radius:16px;padding:40px 32px;text-align:center}
    h1{margin:0 0 12px;font-size:22px}
    p{margin:0 0 24px;font-size:14px;color:#888;line-height:1.6}
    button,a.btn{display:inline-block;background:#fff;color:#000;font-size:13px;font-weight:600;text-decoration:none;padding:10px 24px;border-radius:8px;border:0;cursor:pointer}
  </style>
</head>
<body><div class="card"><h1>${title}</h1>${bodyHtml}</div></body>
</html>`;
}
