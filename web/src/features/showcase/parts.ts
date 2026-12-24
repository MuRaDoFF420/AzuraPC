export const parts = {
  cooling: "Soyutma",
  cpu: "Prosessor",
  ram: "Operativ yaddaş",
  motherboard: "Ana plata",
  storage: "Yaddaş qurğusu",
  gpu: "Videokart",
  psu: "Enerji bloku",
  case: "Korpus",
} as const;

export type Part = keyof typeof parts;
export const keys = Object.keys(parts) as Part[];
