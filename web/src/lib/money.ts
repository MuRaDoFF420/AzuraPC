const whole = new Intl.NumberFormat("az-AZ", { maximumFractionDigits: 0 });

// Keep the two qəpik digits independent of floating-point currency rounding.
export function azn(qepik: number) {
  return `${whole.format(Math.floor(qepik / 100))},${String(qepik % 100).padStart(2, "0")} AZN`;
}
