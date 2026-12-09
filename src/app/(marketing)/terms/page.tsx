import type { Metadata } from "next";
import { PageHero, Prose } from "@/components/marketing/sections";
export const metadata: Metadata = { title: "Terms and Conditions" };
export default function Terms() {
  return (<><PageHero title="Terms and Conditions" text="Last updated: please review with qualified legal counsel before launch." /><Prose>
    <p className="rounded-lg border-l-4 border-gold-500 bg-gold-300/10 p-3 text-sm">This document is a starting template. It must be reviewed and adapted by a qualified lawyer for the jurisdictions in which KivexPay operates before production use.</p>
    <h2>1. About the service</h2><p>KivexPay provides USD-denominated digital wallets, wallet funding through supported payment methods and transfers between registered KivexPay customers. KivexPay is a financial technology platform and is not a bank. Wallet balances are not bank deposits and are not covered by deposit insurance.</p>
    <h2>2. Eligibility and accounts</h2><p>You must be at least 18 and provide accurate information. You are responsible for keeping your credentials and two-factor methods secure and for activity on your account.</p>
    <h2>3. Identity verification</h2><p>We may require identity verification and may restrict or suspend accounts that are unverified, suspicious or in breach of these terms.</p>
    <h2>4. Funding and transfers</h2><ul><li>All wallets and transactions are in USD.</li><li>Wallets are credited only after payment is verified by our systems.</li><li>Transfers are available only between registered KivexPay customers and, once completed, can be reversed only in the circumstances described in our procedures.</li><li>External bank transfers, wires and cash withdrawals are not offered.</li></ul>
    <h2>5. Fees and limits</h2><p>Fees are displayed before you confirm a transaction. Transfer and funding limits apply and may change.</p>
    <h2>6. Security and unauthorised activity</h2><p>Tell us immediately through Help &amp; Support if you suspect unauthorised access or transactions.</p>
    <h2>7. Account closure</h2><p>You may request closure once your balance is zero and no transactions or disputes are outstanding. We retain financial records as required by law.</p>
    <h2>8. Changes and contact</h2><p>We may update these terms and will notify you of material changes. Contact us through the Contact page.</p>
  </Prose></>);
}
