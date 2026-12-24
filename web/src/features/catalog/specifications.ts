import { z } from "zod";
import { commonReferenceFields, referenceFields } from "./reference-fields";

export const hardwareCategories = ["cpu", "gpu", "motherboard", "ram", "storage", "psu", "case", "cooling", "accessory"] as const;
export type HardwareCategory = typeof hardwareCategories[number];
// Units are part of each key. Missing keys and null both mean unknown; no defaults.
// Counts may be zero (confirmed absence); dimensions/capacities/power must be positive.
const legacySpecificationFields = {
  cpu: { socket: "text", generation: "text", integratedGraphics: "boolean", basePowerW: "positive", maxPowerW: "positive", memoryTypes: "list", maxMemoryGb: "positive" },
  gpu: { chipset: "text", lengthMm: "positive", heightMm: "positive", thicknessMm: "positive", slotWidth: "positive", memoryGb: "positive", boardPowerW: "positive", recommendedPsuW: "positive", pcie6PinCount: "count", pcie8PinCount: "count", power12VhpwrCount: "count", power12V2x6Count: "count" },
  motherboard: { socket: "text", chipset: "text", formFactor: "text", memoryType: "text", memorySlots: "count", maxMemoryGb: "positive", maxMemoryMtS: "positive", pcieSlots: "list", m2Slots: "list", sataPorts: "count", biosSupportReference: "text" },
  ram: { generation: "text", capacityGb: "positive", moduleCapacityGb: "positive", moduleCount: "positiveInteger", speedMtS: "positive", heightMm: "positive", formFactor: "text", ecc: "boolean", registered: "boolean", voltageV: "positive", profiles: "list" },
  storage: { interface: "text", protocol: "text", formFactor: "text", capacityGb: "positive", lengthMm: "positive", widthMm: "positive", thicknessMm: "positive", keying: "text" },
  psu: { wattageW: "positive", formFactor: "text", lengthMm: "positive", atx24PinCount: "count", eps8PinCount: "count", pcie6PinCount: "count", pcie8PinCount: "count", power12VhpwrCount: "count", power12V2x6Count: "count", sataPowerCount: "count" },
  case: { motherboardFormFactors: "list", maxGpuLengthMm: "positive", maxCoolerHeightMm: "positive", psuFormFactors: "list", maxPsuLengthMm: "positive", radiatorMounts: "list", storageMounts: "list" },
  cooling: { type: "text", supportedSockets: "list", heightMm: "positive", widthMm: "positive", depthMm: "positive", radiatorLengthMm: "positive", radiatorWidthMm: "positive", radiatorThicknessMm: "positive", fanThicknessMm: "positive", radiatorMountSizeMm: "positive" },
  accessory: { subtype: "text", interfaces: "list", supportedFormFactors: "list", requiredHeaders: "list", lengthMm: "positive", widthMm: "positive", heightMm: "positive", powerW: "positive", constraints: "list" },
} as const;

export const specificationFields = Object.fromEntries(hardwareCategories.map(category => [category, {
  ...legacySpecificationFields[category], ...commonReferenceFields, ...referenceFields[category],
}])) as unknown as Record<HardwareCategory, Record<string, "text" | "boolean" | "positive" | "positiveInteger" | "count" | "list">>;

const scalar = z.string().trim().min(1).max(200);
const fieldValidators = {
  text: scalar,
  boolean: z.boolean(),
  positive: z.number().finite().positive().max(1_000_000),
  positiveInteger: z.number().int().positive().max(1_000_000),
  count: z.number().int().min(0).max(1000),
  list: z.array(scalar).max(64).refine(values => new Set(values).size === values.length, "Təkrar dəyər olmaz."),
};

export function parseSpecifications(category: HardwareCategory, value: unknown) {
  const shape = Object.fromEntries(Object.entries(specificationFields[category]).map(([key, kind]) => [key, fieldValidators[kind].nullable().optional()]));
  return z.strictObject(shape).parse(value);
}

export const intakeInput = z.strictObject({
  category: z.enum(hardwareCategories),
  manufacturer: scalar,
  model: scalar,
  partNumber: scalar.nullable().optional(),
  sourceUrl: z.url().max(2000).refine(value => { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password; }).nullable().optional(),
  provenance: z.string().trim().min(10).max(4000),
  specifications: z.record(z.string(), z.unknown()),
});

export function parseIntake(value: unknown) {
  const data = intakeInput.parse(value);
  return { ...data, specifications: parseSpecifications(data.category, data.specifications) };
}
