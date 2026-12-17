import type Stripe from 'stripe';

// The Haste.NYC live Stripe account is shared by two products: Conform Studio
// (this site) and rush (rushs3.io). A Stripe webhook endpoint receives EVERY
// event on the account, so /api/webhooks/stripe also sees rush's checkouts,
// subscriptions and invoices. Without a filter, a rush subscription whose
// customer email matches a Conform profile is upserted into `subscriptions`
// (and reads as a Conform entitlement), or is stashed in
// pending_subscription_links and granted on a later Conform signup.
//
// rush stamps its own objects:
//   - `metadata.app = "rush"` on every Checkout Session, Subscription and
//     Customer (since 2026-12-16), and
//   - `metadata.org_id` on every rush Checkout Session and Subscription (older
//     ones too). Conform never sets `org_id` (Conform metadata is
//     `supabase_user_id` / `deduped_into` only).
//
// Deliberately NOT checked: customer metadata. Conform's checkout reuses an
// existing Stripe customer by email, so one person's customer can carry rush
// tags and still own a genuine Conform subscription.
type Metadata = Stripe.Metadata | null | undefined;

export function isRushMetadata(metadata: Metadata): boolean {
  if (!metadata) return false;
  return metadata.app === 'rush' || Boolean(metadata.org_id);
}

// True when the event belongs to rush (judged by the event object's own
// metadata, or for invoices the subscription metadata Stripe snapshots onto
// the invoice). Such events must be acknowledged with 200 and otherwise ignored.
export function isRushEvent(event: Stripe.Event): boolean {
  const object = event.data.object as { object?: string; metadata?: Metadata };
  if (isRushMetadata(object.metadata)) return true;

  if (object.object === 'invoice') {
    const invoice = event.data.object as Stripe.Invoice;
    return isRushMetadata(invoice.parent?.subscription_details?.metadata);
  }

  return false;
}
