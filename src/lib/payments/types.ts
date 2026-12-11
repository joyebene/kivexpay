export type ProviderEvent =
  | { kind: "payment_succeeded"; eventId: string; providerPaymentId: string; amountCents: number; currency: string }
  | { kind: "payment_failed"; eventId: string; providerPaymentId: string; reason: string }
  | { kind: "payment_cancelled"; eventId: string; providerPaymentId: string }
  | { kind: "payment_refunded"; eventId: string; providerPaymentId: string; amountCents: number }
  | { kind: "ignored"; eventId: string; type: string };

export interface PaymentProvider {
  name: string;
  /** Creates a hosted payment page. No card data ever touches KivexPay servers. */
  createCheckout(input: { reference: string; currency: "USD" | "GBP" | "EUR"; amountCents: number; feeCents: number; customerEmail: string; successUrl: string; cancelUrl: string }): Promise<{ providerPaymentId: string; redirectUrl: string }>;
  /** Verifies the webhook signature against the RAW body and normalises the event. Throws on invalid signature. */
  parseWebhook(rawBody: string, signature: string | null): Promise<ProviderEvent>;
  /** Server-side re-verification of a payment with the provider (never trust the browser). */
  retrieve(providerPaymentId: string): Promise<{ paid: boolean; amountCents: number; currency: string; failed?: boolean; expired?: boolean }>;
}
