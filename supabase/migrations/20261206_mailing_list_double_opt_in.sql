-- Double opt-in for the mailing list.
-- New signups are stored as pending (confirmed_at is null) until the person
-- clicks the link in the confirmation email. Only confirmed rows should be mailed.
alter table public.mailing_list
  add column if not exists confirmed_at timestamptz,
  add column if not exists confirm_token text unique,
  add column if not exists confirm_sent_at timestamptz,
  add column if not exists email_canonical text;

-- Canonical form collapses Gmail dot/plus variants (s.u.p.e.r@gmail.com == super@gmail.com)
-- so one inbox can't be hit over and over through different spellings.
create index if not exists mailing_list_email_canonical_idx
  on public.mailing_list (email_canonical, confirm_sent_at);

-- Existing rows were collected before confirmation existed, so they stay unconfirmed.
-- To keep older signups you trust, backfill them by hand, e.g.:
--   update public.mailing_list set confirmed_at = created_at where source = 'business-card-promo';
