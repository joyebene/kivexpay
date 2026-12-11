import PDFDocument from "pdfkit";
import { formatMoney, CURRENCY_NAME, type Currency } from "@/lib/utils/money";

function toBuffer(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.end();
  });
}

const BLUE = "#17358f";
const GOLD = "#c9a13b";

/** Draws the KivexPay mark as vectors so no image asset is needed at runtime. */
function header(doc: PDFKit.PDFDocument, title: string) {
  doc.roundedRect(50, 40, 40, 40, 9).fill(BLUE);
  doc.lineWidth(5).lineCap("round").lineJoin("round").strokeColor(GOLD);
  doc.moveTo(62, 51).lineTo(62, 69).stroke();
  doc.moveTo(62, 60).lineTo(78, 46).stroke();
  doc.moveTo(67, 58).lineTo(79, 70).stroke();
  doc.fillColor(BLUE).font("Helvetica-Bold").fontSize(20).text("Kivex", 100, 48, { continued: true }).fillColor(GOLD).text("Pay");
  doc.fillColor("#64748b").font("Helvetica").fontSize(9).text("Banking Without Borders. KivexPay is a financial technology platform, not a bank.", 100, 70);
  doc.fillColor("#0a0d14").font("Helvetica-Bold").fontSize(16).text(title, 50, 110);
  doc.moveTo(50, 135).lineTo(545, 135).lineWidth(1).strokeColor("#e4e8f0").stroke();
  doc.y = 150;
}

function kv(doc: PDFKit.PDFDocument, rows: [string, string][]) {
  for (const [k, v] of rows) {
    const y = doc.y;
    doc.font("Helvetica").fontSize(10).fillColor("#64748b").text(k, 50, y, { width: 180 });
    doc.font("Helvetica-Bold").fillColor("#0a0d14").text(v, 240, y, { width: 305, align: "right" });
    doc.moveDown(0.6);
  }
}

export type ReceiptData = { customerName: string; reference: string; type: string; status: string; amount: number; fee: number; direction: "debit" | "credit"; counterparty: string; description?: string; date: Date; currency?: Currency };

export function receiptPdf(d: ReceiptData) {
  const doc = new PDFDocument({ size: "A4", margin: 50, info: { Title: `KivexPay receipt ${d.reference}`, Author: "KivexPay" } });
  const cur = d.currency ?? "USD";
  const formatUSD = (n: number) => formatMoney(n, cur);
  header(doc, "Transaction Receipt");
  const total = d.direction === "debit" ? d.amount + d.fee : d.amount;
  kv(doc, [
    ["Customer", d.customerName], ["Transaction reference", d.reference], ["Type", d.type], ["Status", d.status.toUpperCase()],
    [d.direction === "debit" ? "Recipient" : "Sender / source", d.counterparty], ["Description", d.description || "-"],
    ["Date (UTC)", d.date.toUTCString()], ["Amount", formatUSD(d.amount)], ["Fee", formatUSD(d.direction === "debit" || d.type === "Wallet funding" ? d.fee : 0)],
    [d.direction === "debit" ? "Total debited" : "Total credited", formatUSD(total)],
  ]);
  doc.moveDown(2).font("Helvetica").fontSize(8).fillColor("#64748b").text(`This receipt was generated from KivexPay ledger records. All amounts are in ${CURRENCY_NAME[cur]} (${cur}).`, 50, doc.y, { width: 495 });
  return toBuffer(doc);
}

export type StatementData = {
  customerName: string; accountId: string; walletId: string; from: Date; to: Date; opening: number; closing: number; received: number; sent: number; fees: number; currency?: Currency;
  rows: { date: Date; reference: string; memo: string; debit: number; credit: number; balance: number }[];
};

export function statementPdf(s: StatementData) {
  const doc = new PDFDocument({ size: "A4", margin: 50, info: { Title: "KivexPay account statement", Author: "KivexPay" } });
  const cur = s.currency ?? "USD";
  const formatUSD = (n: number) => formatMoney(n, cur);
  header(doc, `Account Statement (${cur})`);
  kv(doc, [
    ["Account holder", s.customerName], ["Account ID", s.accountId], ["Wallet ID", s.walletId],
    ["Period", `${s.from.toISOString().slice(0, 10)} to ${s.to.toISOString().slice(0, 10)}`],
    ["Opening balance", formatUSD(s.opening)], ["Total received", formatUSD(s.received)], ["Total sent (incl. fees)", formatUSD(s.sent)],
    ["Fees paid", formatUSD(s.fees)], ["Closing balance", formatUSD(s.closing)],
  ]);
  doc.moveDown(1).font("Helvetica-Bold").fontSize(11).fillColor("#0a0d14").text("Transactions", 50);
  doc.moveDown(0.5);
  const cols = [50, 115, 215, 380, 450, 500];
  const head = () => { const y = doc.y; doc.font("Helvetica-Bold").fontSize(8).fillColor("#64748b"); ["Date", "Reference", "Description", "Debit", "Credit", "Balance"].forEach((h, i) => doc.text(h, cols[i], y, { width: (cols[i + 1] ?? 545) - cols[i] - 4 })); doc.y = y + 14; };
  head();
  if (!s.rows.length) doc.font("Helvetica").fontSize(9).fillColor("#64748b").text("No transactions in this period.", 50);
  for (const r of s.rows) {
    if (doc.y > 760) { doc.addPage(); doc.y = 50; head(); }
    const y = doc.y;
    doc.font("Helvetica").fontSize(8).fillColor("#0a0d14");
    const cells = [r.date.toISOString().slice(0, 10), r.reference, r.memo.slice(0, 32), r.debit ? formatUSD(r.debit) : "", r.credit ? formatUSD(r.credit) : "", formatUSD(r.balance)];
    cells.forEach((c, i) => doc.text(c, cols[i], y, { width: (cols[i + 1] ?? 545) - cols[i] - 4, lineBreak: false }));
    doc.y = y + 13;
  }
  return toBuffer(doc);
}
