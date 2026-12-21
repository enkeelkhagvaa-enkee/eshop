import { describe, expect, it } from "vitest";
import { FREE_SHIPPING_MNT, shippingFor, vatOf } from "@/lib/catalog";
import { formatPrice } from "@/lib/utils";

describe("pricing", () => {
  it("free standard delivery in Ulaanbaatar from the threshold, never for express or countryside", () => {
    expect(shippingFor("ub_standard", FREE_SHIPPING_MNT - 1)).toBe(7_000);
    expect(shippingFor("ub_standard", FREE_SHIPPING_MNT)).toBe(0);
    expect(shippingFor("ub_express", FREE_SHIPPING_MNT * 2)).toBe(15_000);
    expect(shippingFor("countryside", FREE_SHIPPING_MNT * 2)).toBe(15_000);
  });

  it("extracts the 10% VAT contained in a VAT-inclusive price", () => {
    expect(vatOf(110_000)).toBe(10_000);
    expect(vatOf(522_000)).toBe(47_455);
  });

  it("formats whole tugrik", () => {
    expect(formatPrice(522_000)).toBe("₮522,000");
    expect(formatPrice(0)).toBe("₮0");
  });
});
