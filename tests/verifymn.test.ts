import { beforeEach, describe, expect, it } from "vitest";
import { createInvoice, getInvoice, mock, signForTest, verifySignature, VerifyError } from "@/lib/verifymn";

const PATH = "/api/verify/qpay/callback?order=1042&invoiceId=b7e2%2Fx&status=PAID&amount=180000&paidAt=2026-12-18T10%3A00%3A00.000Z";
const SECRET = "current-secret-0123456789";

describe("callback signature", () => {
  it("accepts a valid signature over the raw path and query", () => {
    expect(verifySignature(PATH, signForTest(PATH, SECRET))).toBe(true);
  });

  it("accepts the previous secret during rotation", () => {
    expect(verifySignature(PATH, signForTest(PATH, "previous-secret-0123456789"))).toBe(true);
  });

  it("rejects a wrong secret, a tampered query, and a missing header", () => {
    expect(verifySignature(PATH, signForTest(PATH, "some-other-secret-000000"))).toBe(false);
    expect(verifySignature(PATH.replace("180000", "100"), signForTest(PATH, SECRET))).toBe(false);
    expect(verifySignature(PATH, null)).toBe(false);
    expect(verifySignature(PATH, "garbage")).toBe(false);
  });

  it("must not percent-decode: the decoded form is a different message", () => {
    expect(verifySignature(decodeURIComponent(PATH), signForTest(PATH, SECRET))).toBe(false);
  });

  it("rejects timestamps more than 5 minutes off, either way", () => {
    const now = Date.now();
    const t = Math.floor(now / 1000);
    expect(verifySignature(PATH, signForTest(PATH, SECRET, t - 301), now)).toBe(false);
    expect(verifySignature(PATH, signForTest(PATH, SECRET, t + 301), now)).toBe(false);
    expect(verifySignature(PATH, signForTest(PATH, SECRET, t - 299), now)).toBe(true);
  });
});

describe("mock QPay invoices", () => {
  beforeEach(() => mock.reset());
  const body = { amount: 522_000, description: "Maison ORD-1042", callbackUrl: "https://x.mn/api/verify/qpay/callback?order=1042" };

  it("same Idempotency-Key + same body returns the same invoice (a timeout retry can't double-bill)", async () => {
    const a = await createInvoice("order-1042-1", body);
    const b = await createInvoice("order-1042-1", body);
    expect(b.invoiceId).toBe(a.invoiceId);
  });

  it("same key with a different body is IDEMPOTENCY_CONFLICT", async () => {
    await createInvoice("order-1042-1", body);
    await expect(createInvoice("order-1042-1", { ...body, amount: 1 })).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT", status: 422 });
  });

  it("goes OPEN → PAID only once, and expires after its deadline", async () => {
    const inv = await createInvoice("k1", body);
    expect((await getInvoice(inv.invoiceId)).status).toBe("OPEN");
    expect(mock.pay(inv.invoiceId)).toBe(true);
    expect(mock.pay(inv.invoiceId)).toBe(false);
    expect((await getInvoice(inv.invoiceId)).status).toBe("PAID");

    const other = await createInvoice("k2", body);
    mock.expire(other.invoiceId);
    expect((await getInvoice(other.invoiceId)).status).toBe("EXPIRED");
  });

  it("validates the QPay amount range", async () => {
    await expect(createInvoice("k3", { ...body, amount: 99 })).rejects.toBeInstanceOf(VerifyError);
  });
});

describe("VerifyError classification", () => {
  it("retries only what is safe to repeat with the same key", () => {
    expect(new VerifyError(0, "NETWORK", "").retryable).toBe(true);
    expect(new VerifyError(409, "IDEMPOTENCY_IN_PROGRESS", "").retryable).toBe(true);
    expect(new VerifyError(424, "RESULT_UNKNOWN", "").retryable).toBe(true);
    expect(new VerifyError(422, "IDEMPOTENCY_CONFLICT", "").retryable).toBe(false);
    expect(new VerifyError(402, "INSUFFICIENT_BALANCE", "").retryable).toBe(false);
    expect(new VerifyError(402, "INSUFFICIENT_BALANCE", "").needsOwner).toBe(true);
    expect(new VerifyError(409, "SETTINGS_INCOMPLETE", "").needsOwner).toBe(true);
  });
});
