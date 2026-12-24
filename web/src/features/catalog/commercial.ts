import { z } from "zod";
export function parsePrice(value: string): number {
  if (!/^(0|[1-9]\d{0,7})(\.\d{1,2})?$/.test(value)) throw new Error("Qiyməti ən çox iki onluq rəqəmlə yazın.");
  const [whole, fraction = ""] = value.split(".");
  const result = BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
  if (result > BigInt(2147483647)) throw new Error("Qiymət icazə verilən həddi aşır.");
  return Number(result);
}
export function priceInput(value: number | null): string {
  return value === null ? "" : `${Math.floor(value / 100)}.${String(value % 100).padStart(2, "0")}`;
}
const price = z.string().max(20, "Qiymət ən çox 20 simvoldan ibarət ola bilər.").transform((value, context) => {
  try { return parsePrice(value); } catch { context.addIssue({ code: "custom", message: "Etibarlı AZN qiyməti yazın (0–21474836.47)." }); return z.NEVER; }
});
const stock = z.string().regex(/^(0|[1-9]\d{0,9})$/, "Stok tam, mənfi olmayan ədəd olmalıdır.").transform(Number).pipe(z.number().int().max(2147483647, "Stok 2147483647 ədəddən çox ola bilməz."));
const common = {
  price,
  stock,
  availability: z.enum(["available", "unavailable", "on_request"], { error: "Məhsulun əlçatanlığını seçin." }),
  reason: z.string().trim().min(10, "Səbəb üçün ən azı 10 simvol yazın.").max(1000, "Səbəb ən çox 1000 simvoldan ibarət ola bilər."),
};
export const commercialInput = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("create"), canonicalId: z.uuid(), ...common }),
  z.strictObject({ action: z.literal("update"), id: z.uuid(), version: z.string().regex(/^[1-9]\d{0,17}$/), ...common }),
]).refine(value => value.availability !== "available" || value.stock > 0, { path: ["stock"], message: "Mövcuddur statusu üçün stok sıfırdan böyük olmalıdır." });
