import { Router, type Request, type Response } from 'express';
import type { CheckoutIntent } from '../../src/types/analysis.ts';

export const billingRouter = Router();

export const DEEP_AUDIT_UNLOCK_ENTRY = 10;

interface CheckoutPlanServerMeta {
  intent: CheckoutIntent;
  mode: 'subscription' | 'payment';
  amountCents: number;
  interval: 'month' | 'year' | 'one_time';
  priceEnvKey: string;
  label: string;
}

const SERVER_PLANS: Record<CheckoutIntent, CheckoutPlanServerMeta> = {
  pro_monthly: {
    intent: 'pro_monthly',
    mode: 'subscription',
    amountCents: 1499,
    interval: 'month',
    priceEnvKey: 'STRIPE_PRICE_PRO_MONTHLY',
    label: 'Subtext Archive Pro (Monthly)',
  },
  pro_annual: {
    intent: 'pro_annual',
    mode: 'subscription',
    amountCents: 11900,
    interval: 'year',
    priceEnvKey: 'STRIPE_PRICE_PRO_ANNUAL',
    label: 'Subtext Archive Pro (Annual)',
  },
  deep_audit_29: {
    intent: 'deep_audit_29',
    mode: 'payment',
    amountCents: 2900,
    interval: 'one_time',
    priceEnvKey: 'STRIPE_PRICE_DEEP_AUDIT',
    label: 'Subtext Deep Pattern Audit (One-Time)',
  },
};

function getAppOrigin(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && /^https?:\/\//.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const host = req.header('host') || 'localhost:3000';
  const proto = req.header('x-forwarded-proto') || req.protocol || 'http';
  return `${proto}://${host}`;
}

async function createStripeOrPlaceholderSession(
  req: Request,
  plan: CheckoutPlanServerMeta,
  params: { email?: string; uid?: string }
): Promise<{
  ok: true;
  mode: 'stripe' | 'placeholder';
  checkoutIntent: CheckoutIntent;
  amountCents: number;
  currency: 'usd';
  interval: 'month' | 'year' | 'one_time';
  unlockedAtEntry?: number;
  checkoutUrl: string;
  message: string;
}> {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  const priceId = process.env[plan.priceEnvKey]?.trim();
  const origin = getAppOrigin(req);

  if (secretKey && priceId) {
    const form = new URLSearchParams();
    form.set('mode', plan.mode);
    form.set('line_items[0][price]', priceId);
    form.set('line_items[0][quantity]', '1');
    form.set('success_url', `${origin}/?checkout=success&plan=${plan.intent}`);
    form.set('cancel_url', `${origin}/?checkout=canceled&plan=${plan.intent}`);
    form.set('metadata[checkoutIntent]', plan.intent);
    if (params.uid) form.set('metadata[uid]', params.uid);
    if (params.email) form.set('customer_email', params.email);

    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });

    const data = (await stripeRes.json().catch(() => ({}))) as {
      url?: string;
      error?: { message?: string };
    };
    if (!stripeRes.ok || !data.url) {
      throw new Error(data.error?.message || 'Stripe Checkout session creation failed.');
    }

    return {
      ok: true,
      mode: 'stripe',
      checkoutIntent: plan.intent,
      amountCents: plan.amountCents,
      currency: 'usd',
      interval: plan.interval,
      ...(plan.intent === 'deep_audit_29' ? { unlockedAtEntry: DEEP_AUDIT_UNLOCK_ENTRY } : {}),
      checkoutUrl: data.url,
      message: `Redirecting to Stripe Checkout for ${plan.label}.`,
    };
  }

  return {
    ok: true,
    mode: 'placeholder',
    checkoutIntent: plan.intent,
    amountCents: plan.amountCents,
    currency: 'usd',
    interval: plan.interval,
    ...(plan.intent === 'deep_audit_29' ? { unlockedAtEntry: DEEP_AUDIT_UNLOCK_ENTRY } : {}),
    checkoutUrl: `/?checkout=placeholder&plan=${plan.intent}`,
    message: `Placeholder Checkout ready for ${plan.label} ($${(plan.amountCents / 100).toFixed(2)}). Set STRIPE_SECRET_KEY and ${plan.priceEnvKey} to activate live Stripe billing.`,
  };
}

billingRouter.post('/api/billing/checkout/archive', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const rawPlan = typeof body.plan === 'string' ? body.plan.trim() : '';
  if (rawPlan !== 'pro_monthly' && rawPlan !== 'pro_annual') {
    res.status(400).json({
      error: 'Invalid Archive plan. Expected "pro_monthly" or "pro_annual".',
      code: 'INVALID_PLAN',
    });
    return;
  }

  const email =
    typeof body.email === 'string' && body.email.includes('@')
      ? body.email.trim().slice(0, 254)
      : undefined;
  const uid =
    typeof body.uid === 'string' && body.uid.trim()
      ? body.uid.trim().slice(0, 128)
      : undefined;

  try {
    const payload = await createStripeOrPlaceholderSession(req, SERVER_PLANS[rawPlan], {
      email,
      uid,
    });
    res.status(200).json(payload);
  } catch (err) {
    console.error('Archive checkout error:', err instanceof Error ? err.message : err);
    res.status(502).json({
      error: 'Could not initialize Stripe Checkout right now.',
      code: 'CHECKOUT_ERROR',
    });
  }
});

billingRouter.post('/api/billing/checkout/deep-audit', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const rawEntryCount = body.entryCount;
  if (
    typeof rawEntryCount === 'number' &&
    Number.isFinite(rawEntryCount) &&
    rawEntryCount < DEEP_AUDIT_UNLOCK_ENTRY
  ) {
    res.status(403).json({
      error: `Deep Pattern Audit ($29) unlocks at Entry #${DEEP_AUDIT_UNLOCK_ENTRY}.`,
      code: 'ENTRY_THRESHOLD_NOT_MET',
      requiredEntries: DEEP_AUDIT_UNLOCK_ENTRY,
      currentEntries: Math.max(0, Math.floor(rawEntryCount)),
    });
    return;
  }

  const email =
    typeof body.email === 'string' && body.email.includes('@')
      ? body.email.trim().slice(0, 254)
      : undefined;
  const uid =
    typeof body.uid === 'string' && body.uid.trim()
      ? body.uid.trim().slice(0, 128)
      : undefined;

  try {
    const payload = await createStripeOrPlaceholderSession(req, SERVER_PLANS.deep_audit_29, {
      email,
      uid,
    });
    res.status(200).json(payload);
  } catch (err) {
    console.error('Deep Audit checkout error:', err instanceof Error ? err.message : err);
    res.status(502).json({
      error: 'Could not initialize Deep Pattern Audit checkout right now.',
      code: 'CHECKOUT_ERROR',
    });
  }
});

billingRouter.post('/api/billing/webhook', (req: Request, res: Response) => {
  const signature = req.header('stripe-signature');
  if (!signature) {
    res.status(400).json({
      error: 'Missing stripe-signature header.',
      code: 'MISSING_SIGNATURE',
    });
    return;
  }
  res.status(200).json({
    received: true,
    mode: process.env.STRIPE_WEBHOOK_SECRET?.trim() ? 'configured' : 'placeholder',
  });
});
