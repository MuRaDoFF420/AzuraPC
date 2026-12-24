import type { HardwareCategory } from "./specifications";

// Original category symbols. Each pair describes a silhouette and one accent;
// neither path is derived from a particular model or its specifications.
const drawings = {
  cpu: [
    "M10 36Q8 34 11 32L45 12Q48 10 51 12L85 32Q88 34 86 36V44Q86 46 83 48L51 67Q48 69 45 67L13 48Q10 46 10 44ZM10 36L45 57Q48 59 51 57L86 36M21 43V49M29 48V54M37 53V59M59 53V59M67 48V54M75 43V49",
    "M24 34L48 20L72 34L48 48ZM24 34V38L48 52L72 38V34",
  ],
  motherboard: [
    "M18 13H75Q78 13 78 16V64Q78 67 75 67H21Q18 67 18 64ZM25 20V39M60 20V40M67 20V40M25 49H56M25 57H49M62 49H71V58H62Z",
    "M33 21H51V39H33ZM38 26H46V34H38Z",
  ],
  ram: [
    "M9 25H87V36Q80 40 87 44V55H53V51H47V55H9V44Q16 40 9 36ZM20 31H29V44H20ZM36 31H45V44H36ZM52 31H61V44H52ZM68 31H77V44H68Z",
    "M17 50H40M60 50H80",
  ],
  gpu: [
    "M5 19H13V64M13 24H84Q88 24 88 28V51Q88 55 84 55H13M22 55V61H31V55M36 55V61H69V55M51 31H58M51 39H58M51 47H58M65 31H79M65 39H79M65 47H79",
    "M45 39.5A12 12 0 1 1 21 39.5A12 12 0 1 1 45 39.5ZM37 39.5A4 4 0 1 1 29 39.5A4 4 0 1 1 37 39.5Z",
  ],
  storage: [
    "M20 24C20 8 76 8 76 24V56C76 72 20 72 20 56ZM20 40C20 56 76 56 76 40M20 24C20 40 76 40 76 24",
    "M48 24m-8 0a8 3.5 0 1 0 16 0a8 3.5 0 1 0-16 0",
  ],
  psu: [
    "M13 25L32 14H80Q83 14 83 17V53L64 65H16Q13 65 13 62ZM13 25H64L82 15M72 31L77 28M72 39L77 36M72 47L77 44",
    "M41 31L28 47H38L35 59L49 42H39Z",
  ],
  case: [
    "M22 17L40 8H72Q74 8 74 10V61L56 71H24Q22 71 22 69ZM23 17H56L73 9M29 25H49M29 63H49M63 28L68 25M63 35L68 32M63 42L68 39",
    "M50 44A11 11 0 1 1 28 44A11 11 0 1 1 50 44ZM35 44H43M39 40V48",
  ],
  cooling: [
    "M26 10H70Q78 10 78 18V62Q78 70 70 70H26Q18 70 18 62V18Q18 10 26 10ZM72 40A24 24 0 1 1 24 40A24 24 0 1 1 72 40Z",
    "M54 40A6 6 0 1 1 42 40A6 6 0 1 1 54 40ZM48 34Q62 30 58 18M54 40Q58 54 70 50M48 46Q34 50 38 62M42 40Q38 26 26 30",
  ],
  accessory: [
    "M20 38V50C20 69 48 69 48 50V30C48 11 76 11 76 30V42M11 25H29V32Q29 38 23 38H17Q11 38 11 32ZM67 55H85V48Q85 42 79 42H73Q67 42 67 48Z",
    "M14 25V15H26V25M70 55V65H82V55",
  ],
} satisfies Record<HardwareCategory, [string, string]>;

export function CategoryDiagram({ category }: { category?: string }) {
  if (!category || !Object.hasOwn(drawings, category)) {
    return <>
      <path d="M15 18 53 8l27 9v45L42 73l-27-9zM15 18l27 9 38-10M42 27v46M21 26l15 5v33l-15-5z"/>
      <path d="M50 32l23-6v30l-23 7zM24 35l9 3m-9 3 9 3m-9 3 9 3" stroke="var(--media-line)"/>
      <path d="M42 67V27l32-8" stroke="var(--edge)" strokeWidth="2.5"/>
    </>;
  }
  const [outline, accent] = drawings[category as HardwareCategory];
  return <g strokeLinecap="round">
    <path d={outline} />
    <path d={accent} stroke="var(--edge)" strokeWidth="2" />
  </g>;
}
