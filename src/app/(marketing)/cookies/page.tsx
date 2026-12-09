import type { Metadata } from "next";
import { PageHero, Prose } from "@/components/marketing/sections";
export const metadata: Metadata = { title: "Cookie Policy" };
export default function Cookies() {
  return (<><PageHero title="Cookie Policy" /><Prose>
    <p>KivexPay uses only the cookies that are strictly necessary to run the service. We do not use advertising cookies.</p>
    <h2>Cookies we set</h2><ul><li><strong>kx_session</strong> — keeps you signed in. HTTP-only, same-site, expires after 7 days or on sign-out.</li><li><strong>kx_device</strong> — an anonymous identifier that lets us recognise a device you have already used, so we can alert you to unfamiliar devices. Expires after 12 months.</li></ul>
    <h2>Managing cookies</h2><p>You can block cookies in your browser, but you will not be able to sign in.</p>
  </Prose></>);
}
