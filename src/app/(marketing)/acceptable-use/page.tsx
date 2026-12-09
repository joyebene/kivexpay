import type { Metadata } from "next";
import { PageHero, Prose } from "@/components/marketing/sections";
export const metadata: Metadata = { title: "Acceptable Use Policy" };
export default function Aup() {
  return (<><PageHero title="Acceptable Use Policy" /><Prose>
    <p>You agree not to use KivexPay to:</p>
    <ul><li>Commit or facilitate fraud, money laundering, terrorist financing or sanctions evasion.</li><li>Pay for or receive payment for illegal goods or services.</li><li>Provide false identity information or open accounts for someone else.</li><li>Attempt to access other users' accounts or interfere with the platform's security.</li><li>Abuse transfers to harass others or to test stolen payment methods.</li></ul>
    <p>We may restrict, suspend or close accounts, reverse transactions and report activity to authorities where we believe this policy has been breached.</p>
  </Prose></>);
}
