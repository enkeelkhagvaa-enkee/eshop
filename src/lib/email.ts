import "server-only";
import { Resend } from "resend";
import { OrderEmail, orderEmailSubject, type OrderEmailKind } from "@/emails/order-email";
import type { AdminOrder } from "@/lib/catalog";

// Created on first send: `new Resend()` throws without a key, which would break every module importing this file.
// Without RESEND_API_KEY (local dev only: env.ts requires it in production) emails are skipped with a log line.
let client: Resend | undefined;
const NO_KEY = "RESEND_API_KEY is not set, so email is disabled.";
function mailer() {
  if (!process.env.RESEND_API_KEY) return null;
  return (client ??= new Resend(process.env.RESEND_API_KEY));
}

/** Emails the customer about their order. Resolves to an error message, or null once Resend accepts it. */
export async function sendOrderEmail(kind: OrderEmailKind, order: AdminOrder, refundMnt?: number): Promise<string | null> {
  const to = order.customer.email;
  // Seeded customers use the reserved example.com domain, which can never receive mail.
  if (to.endsWith("@example.com")) return `${to} is a sample address and can’t receive email.`;

  const resend = mailer();
  if (!resend) {
    console.warn(`[email] ${kind} for ${order.number} skipped: ${NO_KEY}`);
    return NO_KEY;
  }
  const { error } = await resend.emails
    .send({
    from: process.env.EMAIL_FROM!,
    to,
    subject: orderEmailSubject(kind, order),
    react: OrderEmail({ kind, order, refundMnt, orderUrl: `${process.env.NEXT_PUBLIC_APP_URL}/account/orders/${order.id}` }),
  })
    .catch((err: unknown) => ({ error: { message: err instanceof Error ? err.message : String(err) } }));
  if (error) console.error(`[email] ${kind} for ${order.number} failed:`, error.message);
  return error?.message ?? null;
}

/** Urgent store-owner alert (payment configuration, refunds needed). Plain text. */
export async function sendAdminAlert(subject: string, text: string) {
  const resend = mailer();
  if (!resend) return void console.warn(`[email] admin alert "${subject}" skipped: ${NO_KEY}`);
  const { error } = await resend.emails
    .send({ from: process.env.EMAIL_FROM!, to: process.env.ADMIN_ALERT_EMAIL!, subject: `[Maison] ${subject}`, text: `${text}\n\nАдмин: ${process.env.NEXT_PUBLIC_APP_URL}/admin` })
    .catch((err: unknown) => ({ error: { message: err instanceof Error ? err.message : String(err) } }));
  if (error) console.error("[email] admin alert failed:", error.message);
}

export type LowStockRow = { name: string; sku: string; stock: number };

/** Tells the store admin which variants just dropped to their low-stock threshold. Internal, so plain text. */
export async function sendLowStockAlert(rows: LowStockRow[]) {
  const resend = mailer();
  if (!resend) return void console.warn(`[email] low-stock alert skipped: ${NO_KEY}`);
  const lines = rows.map((r) => `${r.name} (${r.sku}): ${r.stock === 0 ? "дууссан" : `${r.stock} үлдсэн`}`);
  const { error } = await resend.emails.send({
    from: process.env.EMAIL_FROM!,
    to: process.env.ADMIN_ALERT_EMAIL!,
    subject: rows.length === 1 ? `Бага үлдэгдэл: ${rows[0].name}` : `Бага үлдэгдэл: ${rows.length} хувилбар`,
    text: `Эдгээр хувилбарын үлдэгдэл доод хязгаартаа хүрлээ:\n\n${lines.join("\n")}\n\nНөөц нэмэх: ${process.env.NEXT_PUBLIC_APP_URL}/admin/inventory`,
  });
  if (error) console.error("[email] low-stock alert failed:", error.message);
}
