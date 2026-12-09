import type { Metadata } from "next";
import { PageHero, Prose } from "@/components/marketing/sections";
export const metadata: Metadata = { title: "Privacy Policy" };
export default function Privacy() {
  return (<><PageHero title="Privacy Policy" text="How we collect, use and protect your information." /><Prose>
    <p className="rounded-lg border-l-4 border-gold-500 bg-gold-300/10 p-3 text-sm">This policy is a starting template and must be reviewed by qualified legal counsel before production use.</p>
    <h2>Information we collect</h2><ul><li>Account details: name, email, phone, address, country, date of birth.</li><li>Identity verification information and documents.</li><li>Transaction, wallet and ledger records.</li><li>Security data: sign-in activity, devices and IP addresses.</li></ul>
    <h2>How we use it</h2><p>To operate your account, process transactions, verify identity, prevent fraud, send service and security notices, and meet legal obligations.</p>
    <h2>How we protect it</h2><p>Sensitive identity numbers and authenticator secrets are encrypted. Card details are collected by our payment provider and never stored by KivexPay. Access to identity documents is restricted and logged.</p>
    <h2>Sharing</h2><p>We share information with service providers (payment processing, email delivery, identity verification) and authorities where required by law. We do not sell personal information.</p>
    <h2>Your choices</h2><p>You can update your profile, manage notification preferences and download your personal data from Settings. Financial records are retained as required by law even after account closure.</p>
  </Prose></>);
}
