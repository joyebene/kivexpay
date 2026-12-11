import { env } from "@/config/env";
import { formatMoney, type Currency } from "@/lib/utils/money";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

type Row = [label: string, value: string];
export type EmailContent = { subject: string; html: string; text: string };

function layout(opts: { title: string; intro: string; rows?: Row[]; cta?: { label: string; url: string }; warning?: string; footerNote?: string }): { html: string; text: string } {
  const support = env().SUPPORT_EMAIL;
  const rows = (opts.rows ?? [])
    .map(([k, v]) => `<tr><td style="padding:8px 0;color:#64748b;font-size:14px">${esc(k)}</td><td style="padding:8px 0;text-align:right;font-weight:600;font-size:14px">${esc(v)}</td></tr>`)
    .join("");
  const html = `<!doctype html><html><body style="margin:0;background:#f5f7fb;font-family:Arial,Helvetica,sans-serif;color:#0a0d14">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e4e8f0">
<tr><td style="background:#17358f;padding:20px 28px;color:#fff;font-size:20px;font-weight:700">Kivex<span style="color:#dcb85a">Pay</span></td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 12px;font-size:20px">${esc(opts.title)}</h1>
<p style="margin:0 0 16px;line-height:1.55;font-size:15px">${esc(opts.intro)}</p>
${rows ? `<table width="100%" style="border-top:1px solid #e4e8f0;border-bottom:1px solid #e4e8f0;margin:12px 0 20px">${rows}</table>` : ""}
${opts.cta ? `<p style="margin:20px 0"><a href="${esc(opts.cta.url)}" style="background:#17358f;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;font-size:15px;display:inline-block">${esc(opts.cta.label)}</a></p>` : ""}
${opts.warning ? `<p style="margin:16px 0;padding:12px;background:#fff7e0;border-left:4px solid #c9a13b;font-size:13px;line-height:1.5">${esc(opts.warning)}</p>` : ""}
</td></tr>
<tr><td style="padding:18px 28px;background:#f5f7fb;font-size:12px;color:#64748b;line-height:1.5">
Need help? Contact us at <a href="mailto:${esc(support)}" style="color:#17358f">${esc(support)}</a>.<br>
KivexPay is a financial technology platform, not a bank. KivexPay will never ask for your password, one-time codes or full card details by email.${opts.footerNote ? `<br>${esc(opts.footerNote)}` : ""}
</td></tr></table></td></tr></table></body></html>`;
  const text = [opts.title, "", opts.intro, "", ...(opts.rows ?? []).map(([k, v]) => `${k}: ${v}`), opts.cta ? `\n${opts.cta.label}: ${opts.cta.url}` : "", opts.warning ? `\n${opts.warning}` : "", `\nSupport: ${support}`]
    .filter((l) => l !== undefined)
    .join("\n");
  return { html, text };
}

const url = (p: string) => `${env().NEXT_PUBLIC_APP_URL}${p}`;
const SEC_WARN = "If you did not do this, secure your account immediately by changing your password and contact support.";
export const usd = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const m = (minor: number, currency: Currency = "USD") => formatMoney(minor, currency);
const make = (subject: string, o: Parameters<typeof layout>[0]): EmailContent => ({ subject, ...layout(o) });

export const templates = {
  welcome: (d: { name: string }) => make("Welcome to KivexPay", { title: `Welcome, ${d.name}`, intro: "Your KivexPay account has been created with USD, GBP and EUR wallets. Verify your email and complete identity verification to unlock all features.", cta: { label: "Go to dashboard", url: url("/dashboard") } }),
  verifyEmail: (d: { name: string; token: string }) => make("Verify your KivexPay email", { title: "Verify your email address", intro: `Hi ${d.name}, confirm your email to activate wallet funding and transfers. This link expires in 24 hours.`, cta: { label: "Verify email", url: url(`/verify-email?token=${d.token}`) }, warning: "If you did not create a KivexPay account, you can ignore this email." }),
  passwordReset: (d: { name: string; token: string }) => make("Reset your KivexPay password", { title: "Password reset request", intro: `Hi ${d.name}, use the button below to choose a new password. This link expires in 1 hour and can be used once.`, cta: { label: "Reset password", url: url(`/reset-password?token=${d.token}`) }, warning: "If you did not request this, ignore this email — your password will not change." }),
  passwordChanged: (d: { name: string }) => make("Your KivexPay password was changed", { title: "Password changed", intro: `Hi ${d.name}, the password on your account was just changed and all other devices were signed out.`, warning: SEC_WARN }),
  newDevice: (d: { name: string; device: string; ip: string; time: string }) => make("New device sign-in to KivexPay", { title: "New device sign-in", intro: `Hi ${d.name}, we noticed a sign-in from a device we have not seen before.`, rows: [["Device", d.device], ["IP address", d.ip], ["Time", d.time]], warning: SEC_WARN }),
  securityAlert: (d: { name: string; message: string }) => make("KivexPay security alert", { title: "Security alert", intro: `Hi ${d.name}, ${d.message}`, warning: SEC_WARN }),
  suspiciousLogin: (d: { name: string; ip: string }) => make("Suspicious sign-in attempts on your account", { title: "Suspicious sign-in activity", intro: `Hi ${d.name}, there were repeated failed sign-in attempts on your account, so it has been temporarily locked.`, rows: [["Latest IP", d.ip]], warning: SEC_WARN }),
  otp: (d: { name: string; code: string; purpose: string }) => make(`Your KivexPay verification code`, { title: "Your verification code", intro: `Hi ${d.name}, use this code to ${d.purpose}. It expires in 10 minutes: ${d.code}`, warning: "Never share this code. KivexPay staff will never ask for it." }),
  twoFaEnabled: (d: { name: string }) => make("Two-factor authentication enabled", { title: "2FA enabled", intro: `Hi ${d.name}, two-factor authentication is now active on your account.`, warning: SEC_WARN }),
  twoFaDisabled: (d: { name: string }) => make("Two-factor authentication disabled", { title: "2FA disabled", intro: `Hi ${d.name}, two-factor authentication was turned off on your account.`, warning: SEC_WARN }),
  recoveryRegenerated: (d: { name: string }) => make("Recovery codes regenerated", { title: "New recovery codes issued", intro: `Hi ${d.name}, your 2FA recovery codes were regenerated. Old codes no longer work.`, warning: SEC_WARN }),
  kycSubmitted: (d: { name: string }) => make("Verification submitted", { title: "We received your verification", intro: `Hi ${d.name}, your identity verification has been submitted and is awaiting review.` }),
  kycApproved: (d: { name: string }) => make("Identity verified", { title: "You are verified", intro: `Hi ${d.name}, your identity has been verified. Higher limits now apply to your account.`, cta: { label: "Open dashboard", url: url("/dashboard") } }),
  kycRejected: (d: { name: string; reason: string }) => make("Verification unsuccessful", { title: "Verification not approved", intro: `Hi ${d.name}, we could not approve your verification. Reason: ${d.reason}`, cta: { label: "Resubmit", url: url("/dashboard/settings") } }),
  kycInfo: (d: { name: string; info: string }) => make("More information needed", { title: "Additional information required", intro: `Hi ${d.name}, to continue your verification we need: ${d.info}`, cta: { label: "Provide information", url: url("/dashboard/settings") } }),
  fundingInitiated: (d: { name: string; reference: string; amount: number; currency?: Currency; fee: number }) => make("Wallet funding started", { title: "Funding initiated", intro: `Hi ${d.name}, your funding request was created. Your wallet is credited only once the payment is confirmed.`, rows: [["Reference", d.reference], ["Amount", m(d.amount, d.currency)], ["Fee", m(d.fee, d.currency)], ["Total charged", m(d.amount + d.fee, d.currency)]] }),
  fundingSuccess: (d: { name: string; reference: string; amount: number; currency?: Currency }) => make("Wallet funded", { title: "Funding successful", intro: `Hi ${d.name}, your payment was confirmed and your wallet has been credited.`, rows: [["Reference", d.reference], ["Credited", m(d.amount, d.currency)]], cta: { label: "View transactions", url: url("/dashboard/transactions") } }),
  fundingFailed: (d: { name: string; reference: string; reason: string }) => make("Funding failed", { title: "Funding failed", intro: `Hi ${d.name}, your payment could not be completed and your wallet was not credited.`, rows: [["Reference", d.reference], ["Reason", d.reason]] }),
  refund: (d: { name: string; reference: string; amount: number; currency?: Currency }) => make("Refund processed", { title: "Refund processed", intro: `Hi ${d.name}, a refund was processed for your payment.`, rows: [["Reference", d.reference], ["Amount", m(d.amount, d.currency)]] }),
  moneySent: (d: { name: string; reference: string; recipient: string; amount: number; currency?: Currency; fee: number }) => make("You sent money", { title: "Transfer sent", intro: `Hi ${d.name}, you sent money to ${d.recipient}.`, rows: [["Reference", d.reference], ["Amount", m(d.amount, d.currency)], ["Fee", m(d.fee, d.currency)], ["Total debited", m(d.amount + d.fee, d.currency)]], warning: "Didn't make this transfer? Contact support immediately." }),
  moneyReceived: (d: { name: string; reference: string; sender: string; amount: number; currency?: Currency }) => make("You received money", { title: "Money received", intro: `Hi ${d.name}, ${d.sender} sent you money.`, rows: [["Reference", d.reference], ["Amount", m(d.amount, d.currency)]], cta: { label: "View transaction", url: url("/dashboard/transactions") } }),
  adminCredit: (d: { name: string; reference: string; amount: number; currency: Currency }) => make("Your KivexPay wallet was credited", { title: "Wallet credited", intro: `Hi ${d.name}, your KivexPay wallet has been credited with ${m(d.amount, d.currency)} by KivexPay Administration.`, rows: [["Reference", d.reference], ["Amount", m(d.amount, d.currency)]], cta: { label: "View transactions", url: url("/dashboard/transactions") } }),
  withdrawalUpdate: (d: { name: string; reference: string; amount: number; currency: Currency; status: "completed" | "rejected" }) => make(`Withdrawal ${d.status}`, { title: `Withdrawal ${d.status}`, intro: d.status === "completed" ? `Hi ${d.name}, your withdrawal has been processed.` : `Hi ${d.name}, your withdrawal request was not approved and the funds were returned to your wallet.`, rows: [["Reference", d.reference], ["Amount", m(d.amount, d.currency)]] }),
  transferFailed: (d: { name: string; reason: string }) => make("Transfer failed", { title: "Transfer failed", intro: `Hi ${d.name}, your transfer could not be completed and no money left your wallet. Reason: ${d.reason}` }),
  transferReversed: (d: { name: string; reference: string; amount: number; currency?: Currency }) => make("Transfer reversed", { title: "Transfer reversed", intro: `Hi ${d.name}, a transfer on your account was reversed after review.`, rows: [["Reference", d.reference], ["Amount", m(d.amount, d.currency)]] }),
  announcement: (d: { title: string; message: string }) => make(d.title, { title: d.title, intro: d.message }),
  ticketReply: (d: { name: string; ticket: string }) => make(`Update on support ticket ${d.ticket}`, { title: "New reply on your ticket", intro: `Hi ${d.name}, our support team replied to ticket ${d.ticket}.`, cta: { label: "View ticket", url: url("/dashboard/support") } }),
  accountStatus: (d: { name: string; status: string }) => make("Your account status changed", { title: "Account status update", intro: `Hi ${d.name}, your account status is now: ${d.status}. Contact support if you have questions.` }),
};
export type TemplateName = keyof typeof templates;
