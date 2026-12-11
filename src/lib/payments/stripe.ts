import Stripe from "stripe";
import { env } from "@/config/env";
import type { PaymentProvider, ProviderEvent } from "./types";

let client: Stripe | null = null;
const stripe = () => {
  const key = env().STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not configured");
  return (client ??= new Stripe(key));
};

export const stripeProvider: PaymentProvider = {
  name: "stripe",
  
async createCheckout({
  reference,
  currency,
  amountCents,
  feeCents,
  customerEmail,
  successUrl,
  cancelUrl,
}) {
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    payment_method_types: ["card"],
    customer_email: customerEmail,
    client_reference_id: reference,
    metadata: { reference },
    payment_intent_data: { metadata: { reference } },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: currency.toLowerCase(),
          unit_amount: amountCents,
          product_data: { name: "KivexPay wallet funding" },
        },
      },
      ...(feeCents > 0
        ? [{
            quantity: 1,
            price_data: {
              currency: currency.toLowerCase(),
              unit_amount: feeCents,
              product_data: { name: "Funding fee" },
            },
          }]
        : []),
    ],
    success_url: successUrl,
    cancel_url: cancelUrl,
  });

  if (!session.url) {
    throw new Error("Stripe did not return a checkout URL");
  }

  return {
    providerPaymentId: session.id,
    redirectUrl: session.url,
  };
},


  async parseWebhook(rawBody, signature): Promise<ProviderEvent> {
    const secret = env().STRIPE_WEBHOOK_SECRET;
    if (!secret) throw new Error("STRIPE_WEBHOOK_SECRET is not configured");
    if (!signature) throw new Error("Missing signature");
    const event = stripe().webhooks.constructEvent(rawBody, signature, secret); // throws on bad signature / stale timestamp
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const s = event.data.object as Stripe.Checkout.Session;
        if (s.payment_status !== "paid") return { kind: "ignored", eventId: event.id, type: event.type };
        return { kind: "payment_succeeded", eventId: event.id, providerPaymentId: s.id, amountCents: s.amount_total ?? 0, currency: s.currency ?? "" };
      }
      case "checkout.session.async_payment_failed":
        return { kind: "payment_failed", eventId: event.id, providerPaymentId: (event.data.object as Stripe.Checkout.Session).id, reason: "Payment failed at provider" };
      case "checkout.session.expired":
        return { kind: "payment_cancelled", eventId: event.id, providerPaymentId: (event.data.object as Stripe.Checkout.Session).id };
      case "charge.refunded": {
        const ch = event.data.object as Stripe.Charge;
        const pi = typeof ch.payment_intent === "string" ? ch.payment_intent : ch.payment_intent?.id;
        if (!pi) return { kind: "ignored", eventId: event.id, type: event.type };
        const sessions = await stripe().checkout.sessions.list({ payment_intent: pi, limit: 1 });
        const sid = sessions.data[0]?.id;
        if (!sid) return { kind: "ignored", eventId: event.id, type: event.type };
        return { kind: "payment_refunded", eventId: event.id, providerPaymentId: sid, amountCents: ch.amount_refunded };
      }
      default:
        return { kind: "ignored", eventId: event.id, type: event.type };
    }
  },

  async retrieve(id) {
    const s = await stripe().checkout.sessions.retrieve(id);
    return { paid: s.payment_status === "paid", amountCents: s.amount_total ?? 0, currency: s.currency ?? "", expired: s.status === "expired" };
  },
};
