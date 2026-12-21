import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

// Server-only client for Verify.MN (QPay invoices + eBarimt receipts). There is no SDK and no sandbox:
// VERIFY_MN_MODE=mock swaps in an in-process fake for development and tests (refused in production by env.ts).
// Contract checked against https://verify.mn/openapi.json v1.42.0 on 2026-12-18.

const BASE = "https://api.verify.mn";

export type InvoiceStatus = "OPEN" | "PAID" | "EXPIRED";
export type BankLink = { name: string; logo: string; link: string };
export type CreatedInvoice = {
  invoiceId: string;
  status: InvoiceStatus;
  amount: number;
  description: string;
  qrText: string;
  qrImage: string; // base64 PNG
  urls: BankLink[];
  expiresAt: string;
};
export type Invoice = { invoiceId: string; status: InvoiceStatus; amount: number; description: string; paidAt: string | null; expiresAt: string };
export type ReceiptInput = {
  amount: number;
  items: { name: string; qty: number; unitPrice: number }[];
  customerRegNo?: string;
  consumerNo?: string;
  paymentCode: "BANK_TRANSFER_QPAY";
};
export type Receipt = { ddtd: string; status: string; amount: number; vat: number; lottery: string | null; qrData: string | null; date: string };

/** A Verify.MN error. Branch on `code`, never on the (Mongolian) message. `status` 0 = network failure/timeout. */
export class VerifyError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
  /** Safe to repeat with the same Idempotency-Key and body. */
  get retryable() {
    return this.status === 0 || this.status >= 500 || this.status === 429 || this.code === "IDEMPOTENCY_IN_PROGRESS" || this.code === "THIRD_PARTY" || this.code === "RESULT_UNKNOWN";
  }
  /** Needs the store owner (top up balance, finish console settings, turn the service on). */
  get needsOwner() {
    return ["INSUFFICIENT_BALANCE", "SETTINGS_INCOMPLETE", "SCOPE_NOT_ALLOWED", "IP_NOT_ALLOWED", "UNAUTHORIZED"].includes(this.code);
  }
}

async function call<T>(method: "GET" | "POST" | "DELETE", path: string, opts: { body?: unknown; key?: string; timeoutMs?: number } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${env.VERIFY_MN_API_KEY}`,
        ...(opts.body !== undefined && { "Content-Type": "application/json" }),
        ...(opts.key && { "Idempotency-Key": opts.key }),
      },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
      cache: "no-store",
    });
  } catch (err) {
    throw new VerifyError(0, "NETWORK", err instanceof Error ? err.message : "network error");
  }
  const data = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
  if (!res.ok) throw new VerifyError(res.status, data.code ?? `HTTP_${res.status}`, data.message ?? res.statusText);
  return data as T;
}

/* ---------- QPay ---------- */

export type InvoiceInput = { amount: number; description: string; callbackUrl?: string };

export function createInvoice(key: string, input: InvoiceInput): Promise<CreatedInvoice> {
  if (env.VERIFY_MN_MODE === "mock") return mock.createInvoice(key, input);
  return call("POST", "/qpay/invoices", { key, body: input });
}

export function getInvoice(invoiceId: string, timeoutMs?: number): Promise<Invoice> {
  if (env.VERIFY_MN_MODE === "mock") return mock.getInvoice(invoiceId);
  return call("GET", `/qpay/invoices/${encodeURIComponent(invoiceId)}`, { timeoutMs });
}

/* ---------- eBarimt ---------- */

export function createReceipt(key: string, input: ReceiptInput): Promise<Receipt> {
  if (env.VERIFY_MN_MODE === "mock") return mock.createReceipt(input);
  return call("POST", "/ebarimt/receipts", { key, body: input });
}

export async function cancelReceipt(ddtd: string): Promise<void> {
  if (env.VERIFY_MN_MODE === "mock") return;
  try {
    await call("DELETE", `/ebarimt/receipts/${encodeURIComponent(ddtd)}`);
  } catch (err) {
    if (err instanceof VerifyError && err.code === "ALREADY_RETURNED") return; // a retry after a lost response
    throw err;
  }
}

/* ---------- Callback signature ---------- */

const TOLERANCE_S = 5 * 60;

/**
 * Checks `x-verify-signature: t=<unix>,s=<hex64>` where s = HMAC-SHA256(secret, "<t>.<path>?<query>").
 * `pathAndQuery` must be exactly as received (no percent-decoding). Accepts the current and the previous secret
 * while a rotation is in progress.
 */
export function verifySignature(pathAndQuery: string, header: string | null, now = Date.now(), secrets = callbackSecrets()): boolean {
  if (!header || !secrets.length) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.trim().split("=", 2) as [string, string]));
  const t = Number(parts.t);
  const s = parts.s ?? "";
  if (!Number.isInteger(t) || !/^[0-9a-f]{64}$/i.test(s)) return false;
  if (Math.abs(now / 1000 - t) > TOLERANCE_S) return false;
  const given = Buffer.from(s.toLowerCase(), "hex");
  return secrets.some((secret) => {
    const expected = createHmac("sha256", secret).update(`${t}.${pathAndQuery}`).digest();
    return expected.length === given.length && timingSafeEqual(expected, given);
  });
}

export function signForTest(pathAndQuery: string, secret: string, t = Math.floor(Date.now() / 1000)) {
  return `t=${t},s=${createHmac("sha256", secret).update(`${t}.${pathAndQuery}`).digest("hex")}`;
}

function callbackSecrets() {
  return [env.VERIFY_MN_CALLBACK_SECRET, env.VERIFY_MN_CALLBACK_SECRET_PREVIOUS].filter((x): x is string => !!x);
}

/* ---------- Mock (dev/test only) ---------- */

type MockInvoice = Invoice & { key: string; body: string };
const store = ((globalThis as { __verifyMock?: Map<string, MockInvoice> }).__verifyMock ??= new Map());

// 1x1 transparent PNG; the pay page shows a "mock" badge next to it.
const PIXEL = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

export const mock = {
  async createInvoice(key: string, input: InvoiceInput): Promise<CreatedInvoice> {
    const body = JSON.stringify(input);
    const existing = [...store.values()].find((i) => i.key === key);
    if (existing) {
      if (existing.body !== body) throw new VerifyError(422, "IDEMPOTENCY_CONFLICT", "mock: different body for this key");
      return created(existing);
    }
    if (input.amount < 100 || input.amount > 100_000_000) throw new VerifyError(400, "VALIDATION_FAILED", "mock: amount out of range");
    const inv: MockInvoice = {
      invoiceId: `mock_${randomUUID()}`,
      status: "OPEN",
      amount: input.amount,
      description: input.description,
      paidAt: null,
      expiresAt: new Date(Date.now() + 24 * 3_600_000).toISOString(),
      key,
      body,
    };
    store.set(inv.invoiceId, inv);
    return created(inv);
  },
  async getInvoice(invoiceId: string): Promise<Invoice> {
    const inv = store.get(invoiceId);
    if (!inv) throw new VerifyError(404, "NOT_FOUND", "mock: invoice not found");
    if (inv.status === "OPEN" && Date.parse(inv.expiresAt) < Date.now()) inv.status = "EXPIRED";
    return { invoiceId: inv.invoiceId, status: inv.status, amount: inv.amount, description: inv.description, paidAt: inv.paidAt, expiresAt: inv.expiresAt };
  },
  /** Dev helper: pretend the shopper paid (optionally a different amount). */
  pay(invoiceId: string, amount?: number) {
    const inv = store.get(invoiceId);
    if (!inv || inv.status !== "OPEN") return false;
    Object.assign(inv, { status: "PAID", paidAt: new Date().toISOString(), ...(amount !== undefined && { amount }) });
    return true;
  },
  expire(invoiceId: string) {
    const inv = store.get(invoiceId);
    if (inv) inv.expiresAt = new Date(Date.now() - 1000).toISOString();
  },
  async createReceipt(input: ReceiptInput): Promise<Receipt> {
    return {
      ddtd: `MOCK${Date.now()}${Math.floor(Math.random() * 1e6)}`.padEnd(33, "0"),
      status: "ISSUED",
      amount: input.amount,
      vat: Math.round((input.amount * 10) / 11) / 10,
      lottery: "MK 00000000",
      qrData: "MOCK-QR",
      date: new Date().toISOString().replace("T", " ").slice(0, 19),
    };
  },
  reset: () => store.clear(),
};

function created(i: MockInvoice): CreatedInvoice {
  return {
    invoiceId: i.invoiceId,
    status: i.status,
    amount: i.amount,
    description: i.description,
    qrText: `MOCKQR:${i.invoiceId}`,
    qrImage: PIXEL,
    urls: [{ name: "Туршилтын банк", logo: "", link: `/api/verify/qpay/mock-pay?invoice=${i.invoiceId}` }],
    expiresAt: i.expiresAt,
  };
}
