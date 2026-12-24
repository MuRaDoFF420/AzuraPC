import { describe, expect, test } from "vitest";
import { commercialInput, parsePrice, priceInput } from "@/features/catalog/commercial";

describe("Price and Stock exact input contract", () => {
  test.each([["0", 0], ["0.01", 1], ["12.30", 1230], ["21474836.47", 2147483647]] as const)("%s uses exact minor units", (input, expected) => {
    expect(parsePrice(input)).toBe(expected);
    expect(parsePrice(priceInput(expected))).toBe(expected);
  });
  test.each(["-1", "1.001", "1e3", "NaN", "Infinity", "21474836.48", "01", "", "1,50"])("rejects invalid price %s", input => {
    expect(() => parsePrice(input)).toThrow();
  });
  test("missing price remains distinct from zero", () => {
    expect(priceInput(null)).toBe("");
    expect(priceInput(0)).toBe("0.00");
  });
  test.each(["-1", "1.5", "2147483648", "1e2"])("rejects invalid stock %s", stock => {
    expect(commercialInput.safeParse({ action: "create", canonicalId: "a0000000-0000-4000-8000-000000000001", price: "1.00", stock, availability: "available", reason: "Disposable validation fixture" }).success).toBe(false);
  });
  test("draft field messages are localized even after trimming and numeric conversion", () => {
    const parsed = commercialInput.safeParse({
      action: "create", canonicalId: "a0000000-0000-4000-8000-000000000001",
      price: "-20", stock: "2147483648", availability: "invalid", reason: "           ",
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.flatten().fieldErrors).toMatchObject({
      price: ["Etibarlı AZN qiyməti yazın (0–21474836.47)."],
      stock: ["Stok 2147483647 ədəddən çox ola bilməz."],
      availability: ["Məhsulun əlçatanlığını seçin."],
      reason: ["Səbəb üçün ən azı 10 simvol yazın."],
    });
  });
});
