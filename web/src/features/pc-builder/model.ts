import type { CommercialProvenance } from "@/features/catalog/commercial-provenance";
import { azn } from "@/lib/money";
import type { HardwareCategory } from "@/features/catalog/specifications";

export type BuilderProduct = {
  id: string; manufacturer: string; model: string; category: HardwareCategory;
  price_qepik: number | null; stock_quantity: number; availability: string;
  commercialProvenance?: CommercialProvenance | null;
  visualState?: "placeholder" | "product_image";
  selectionType?: "offer" | "reference"; canonicalId?: string; partNumber?: string | null;
  specifications: Record<string, unknown>;
};
export type BuildItem = { product: BuilderProduct; quantity: number };
export type Build = Partial<Record<HardwareCategory, BuildItem[]>>;
export type CompatibilityState = "compatible" | "incompatible" | "unknown";
export type CompatibilityResult = { rule: string; state: CompatibilityState; reasonAz: string; affectedProductIds: string[] };

const singleCategories = new Set<HardwareCategory>(["cpu", "motherboard", "gpu", "psu", "case"]);
const multipleCategories = new Set<HardwareCategory>(["ram", "storage", "accessory"]);

// Canonical model text is already the safe compact label. Never derive it by stripping
// manufacturer words because those tokens can be part of a real variant identifier.
export function productIdentity(product: Pick<BuilderProduct, "manufacturer" | "model">): string {
  return `${product.manufacturer} ${product.model}`;
}

export function compactProductLabel(product: Pick<BuilderProduct, "model">): string {
  return product.model;
}

export function selectedItems(build: Build, category?: HardwareCategory): BuildItem[] {
  return category ? build[category] ?? [] : Object.values(build).flatMap(items => items ?? []);
}

export function selectedProduct(build: Build, category: HardwareCategory): BuilderProduct | undefined {
  return build[category]?.[0]?.product;
}

export function itemCount(build: Build): number {
  return selectedItems(build).reduce((count, item) => count + item.quantity, 0);
}

function isVerifiedCaseFan(product: BuilderProduct): boolean {
  const type = product.specifications.type;
  return typeof type === "string" && ["case fan", "case_fan", "fan"].includes(type.trim().toLowerCase());
}

export function allowsMultiple(product: BuilderProduct): boolean {
  return multipleCategories.has(product.category) || (product.category === "cooling" && isVerifiedCaseFan(product));
}

function lineFor(product: BuilderProduct, quantity = 1): BuildItem {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 64) throw new Error("Etibarsız say");
  return { product, quantity };
}

export function selectProduct(build: Build, product: BuilderProduct): Build {
  const current = build[product.category] ?? [];
  if (singleCategories.has(product.category) || (product.category === "cooling" && !isVerifiedCaseFan(product))) {
    const fans = product.category === "cooling" ? current.filter(item => isVerifiedCaseFan(item.product)) : [];
    return { ...build, [product.category]: [lineFor(product), ...fans] };
  }
  const existing = current.find(item => item.product.id === product.id);
  const items = existing
    ? current.map(item => item.product.id === product.id ? lineFor(item.product, item.quantity + 1) : item)
    : [...current, lineFor(product)];
  return { ...build, [product.category]: items };
}

export function replaceProduct(build: Build, product: BuilderProduct): Build {
  const current = build[product.category] ?? [];
  if (allowsMultiple(product)) return { ...build, [product.category]: [...current.filter(item => item.product.id !== product.id), lineFor(product)] };
  return selectProduct(build, product);
}

export function setQuantity(build: Build, category: HardwareCategory, id: string, quantity: number): Build {
  const current = build[category] ?? [];
  const target = current.find(item => item.product.id === id);
  if (!target) return build;
  if (quantity <= 0) return removeProduct(build, category, id);
  if (!allowsMultiple(target.product)) return build;
  return { ...build, [category]: current.map(item => item.product.id === id ? lineFor(item.product, quantity) : item) };
}

export function removeProduct(build: Build, category: HardwareCategory, id?: string): Build {
  if (!id) { const next = { ...build }; delete next[category]; return next; }
  const items = (build[category] ?? []).filter(item => item.product.id !== id);
  if (!items.length) return removeProduct(build, category);
  return { ...build, [category]: items };
}

// Only spelling/case normalization: never infer hardware facts or aliases.
const text = (value: unknown) => typeof value === "string" && value.trim() ? value.trim().toUpperCase() : null;
const positiveInteger = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;
const strictList = (value: unknown) => Array.isArray(value) && value.length > 0 && value.every(item => text(item)) ? value.map(item => text(item)!) : null;
const ids = (...products: (BuilderProduct | undefined)[]) => products.flatMap(product => product ? [product.id] : []);

function parseRadiatorSizes(mounts: unknown): number[] | null {
  if (!Array.isArray(mounts)) return null;
  const sizes: number[] = [];
  for (const item of mounts) {
    if (typeof item === "number" && Number.isSafeInteger(item) && item > 0) {
      sizes.push(item);
    } else if (typeof item === "string") {
      const match = item.match(/\b(120|140|240|280|360|420)\b/);
      if (match) sizes.push(Number(match[1]));
      else {
        const num = parseInt(item.replace(/[^0-9]/g, ""), 10);
        if (num > 0) sizes.push(num);
      }
    }
  }
  return sizes;
}

function comparison(rule: string, left: BuilderProduct | undefined, right: BuilderProduct | undefined, a: unknown, b: unknown, label: string): CompatibilityResult {
  const first = text(a);
  const second = text(b);
  const state: CompatibilityState = !left || !right || !first || !second ? "unknown" : first === second ? "compatible" : "incompatible";
  return { rule, state, affectedProductIds: ids(left, right), reasonAz: state === "unknown" ? `${label}: seçim və ya təsdiqlənmiş məlumat çatışmır.` : `${label}: ${first} / ${second} — ${state === "compatible" ? "uyğundur" : "uyğun deyil"}.` };
}

function supportList(rule: string, selected: BuilderProduct | undefined, supporting: BuilderProduct | undefined, value: unknown, support: unknown, label: string): CompatibilityResult {
  const item = text(value);
  const supported = strictList(support);
  const state: CompatibilityState = !selected || !supporting || !item || !supported ? "unknown" : supported.includes(item) ? "compatible" : "incompatible";
  return { rule, state, affectedProductIds: ids(selected, supporting), reasonAz: state === "unknown" ? `${label}: seçim və ya təsdiqlənmiş məlumat çatışmır.` : `${label}: ${item} ${state === "compatible" ? "dəstəklənir" : "dəstəklənmir"}.` };
}

export function evaluateCompatibility(build: Build): CompatibilityResult[] {
  const cpu = selectedProduct(build, "cpu");
  const board = selectedProduct(build, "motherboard");
  const ram = selectedItems(build, "ram");
  const caseProduct = selectedProduct(build, "case");
  const gpu = selectedProduct(build, "gpu");
  const psu = selectedProduct(build, "psu");
  const cooler = selectedItems(build, "cooling").find(item => !isVerifiedCaseFan(item.product))?.product;
  const storage = selectedItems(build, "storage");
  const socket = comparison("cpu-socket", cpu, board, cpu?.specifications.socket, board?.specifications.socket, "Prosessor və ana plata yuvası");
  const memoryTypes = ram.map(item => text(item.product.specifications.generation));
  const boardMemoryType = text(board?.specifications.memoryType);
  const memoryState: CompatibilityState = boardMemoryType && memoryTypes.some(type => type && type !== boardMemoryType) ? "incompatible" : !board || !ram.length || !boardMemoryType || memoryTypes.some(type => !type) ? "unknown" : "compatible";
  const memory: CompatibilityResult = { rule: "ram-generation", state: memoryState, affectedProductIds: ids(board, ...ram.map(item => item.product)), reasonAz: memoryState === "unknown" ? "Operativ yaddaş nəsli: seçim və ya təsdiqlənmiş məlumat çatışmır." : memoryState === "compatible" ? `Operativ yaddaş nəsli ${boardMemoryType} ana plata ilə uyğundur.` : `Operativ yaddaş nəsli ${boardMemoryType} ana plata ilə uyğun deyil.` };
  const formFactor = supportList("board-case", board, caseProduct, board?.specifications.formFactor, caseProduct?.specifications.motherboardFormFactors, "Ana plata form-faktoru");
  const coolerSocket = supportList("cooler-socket", cooler, cpu, cpu?.specifications.socket, cooler?.specifications.supportedSockets, "CPU soyuducu yuvası");

  let coolerHeightRule: CompatibilityResult | null = null;
  const coolerHeight = positiveInteger(cooler?.specifications.heightMm);
  const caseMaxCooler = positiveInteger(caseProduct?.specifications.maxCoolerHeightMm);
  if (coolerHeight || caseMaxCooler) {
    const state: CompatibilityState = !cooler || !caseProduct || !coolerHeight || !caseMaxCooler ? "unknown" : coolerHeight <= caseMaxCooler ? "compatible" : "incompatible";
    coolerHeightRule = {
      rule: "cooler-height",
      state,
      affectedProductIds: ids(cooler, caseProduct),
      reasonAz: state === "unknown"
        ? "Soyuducu hündürlüyü və korpus: təsdiqlənmiş hündürlük məlumatı çatışmır."
        : `Soyuducu hündürlüyü ${coolerHeight} mm, korpus limiti ${caseMaxCooler} mm — ${state === "compatible" ? "uyğundur" : "uyğun deyil"}.`,
    };
  }

  let radiatorCaseRule: CompatibilityResult | null = null;
  const isAio = cooler?.specifications.type === "aio" || cooler?.specifications.radiatorMountSizeMm !== undefined;
  if (isAio) {
    const radSize = positiveInteger(cooler?.specifications.radiatorMountSizeMm);
    const caseMounts = parseRadiatorSizes(caseProduct?.specifications.radiatorMounts);
    const state: CompatibilityState = !cooler || !caseProduct || !radSize || !caseMounts ? "unknown" : caseMounts.includes(radSize) ? "compatible" : "incompatible";
    radiatorCaseRule = {
      rule: "radiator-case",
      state,
      affectedProductIds: ids(cooler, caseProduct),
      reasonAz: state === "unknown"
        ? "Maye soyuducu radiatoru və korpus: təsdiqlənmiş radiator montaj məlumatı çatışmır."
        : `Radiator ölçüsü ${radSize} mm korpus tərəfindən ${state === "compatible" ? "dəstəklənir" : "dəstəklənmir"}.`,
    };
  }

  const gpuLength = positiveInteger(gpu?.specifications.lengthMm);
  const caseGpuLength = positiveInteger(caseProduct?.specifications.maxGpuLengthMm);
  const gpuCase: CompatibilityResult = { rule: "gpu-case-length", state: !gpu || !caseProduct || !gpuLength || !caseGpuLength ? "unknown" : gpuLength <= caseGpuLength ? "compatible" : "incompatible", affectedProductIds: ids(gpu, caseProduct), reasonAz: !gpu || !caseProduct || !gpuLength || !caseGpuLength ? "Video kart və korpus: təsdiqlənmiş uzunluq məlumatı çatışmır." : `Video kart uzunluğu ${gpuLength} mm, korpus limiti ${caseGpuLength} mm — ${gpuLength <= caseGpuLength ? "uyğundur" : "uyğun deyil"}.` };
  const psuCase = supportList("psu-case-form-factor", psu, caseProduct, psu?.specifications.formFactor, caseProduct?.specifications.psuFormFactors, "Qida bloku form-faktoru");
  const countFact = (v:unknown) => typeof v==="number" && Number.isSafeInteger(v) && v>=0 ? v : null;
  const storageInterfaces = storage.map(item => ({ interface: /^M\.2(?:\s|$)/.test(text(item.product.specifications.formFactor) ?? "") ? "M.2" : text(item.product.specifications.interface), quantity: item.quantity }));
  const m2Known = countFact(board?.specifications.m2Slots);
  const sataKnown = countFact(board?.specifications.sataPorts);
  const m2Count = storageInterfaces.reduce((count, item) => count + (item.interface === "M.2" ? item.quantity : 0), 0);
  const sataCount = storageInterfaces.reduce((count, item) => count + (item.interface === "SATA" ? item.quantity : 0), 0);
  const storageState: CompatibilityState = (m2Known!==null && m2Count>m2Known)||(sataKnown!==null && sataCount>sataKnown) ? "incompatible" : !board || !storage.length || storageInterfaces.some(item => !item.interface || !["M.2", "SATA"].includes(item.interface)) || (m2Count && m2Known===null) || (sataCount && sataKnown===null) ? "unknown" : "compatible";
  const storagePorts: CompatibilityResult = { rule: "storage-connections", state: storageState, affectedProductIds: ids(board, ...storage.map(item => item.product)), reasonAz: storageState === "unknown" ? "Yaddaş bağlantıları: interfeys və ya ana platanın təsdiqlənmiş port sayı çatışmır." : storageState === "compatible" ? "Yaddaş bağlantılarının sayı təsdiqlənmiş ana plata limitlərini aşmır." : "Yaddaş bağlantılarının sayı ana platanın təsdiqlənmiş limitini aşır." };
  const ramCapacity = ram.reduce((sum, item) => sum + ((positiveInteger(item.product.specifications.capacityGb) ?? 0) * item.quantity), 0);
  const slots = positiveInteger(board?.specifications.memorySlots);
  const maxMemory = positiveInteger(board?.specifications.maxMemoryGb);
  const moduleMin=ram.reduce((sum,i)=>sum+i.quantity*(positiveInteger(i.product.specifications.moduleCount) ?? 1),0);
  const ramState: CompatibilityState = (slots!==null && moduleMin>slots)||(maxMemory!==null && ramCapacity>maxMemory) ? "incompatible" : !board || !ram.length || ram.some(item => !positiveInteger(item.product.specifications.capacityGb) || !positiveInteger(item.product.specifications.moduleCount)) || !slots || !maxMemory ? "unknown" : "compatible";
  const ramLimits: CompatibilityResult = { rule: "ram-limits", state: ramState, affectedProductIds: ids(board, ...ram.map(item => item.product)), reasonAz: ramState === "unknown" ? "RAM yuvaları və tutumu: təsdiqlənmiş modul və ya ana plata limiti çatışmır." : ramState === "compatible" ? "RAM modul sayı və ümumi tutum ana plata limitlərini aşmır." : "RAM modul sayı və ya ümumi tutum ana plata limitini aşır." };

  const results: CompatibilityResult[] = [socket, memory, formFactor, coolerSocket];
  if (coolerHeightRule) results.push(coolerHeightRule);
  if (radiatorCaseRule) results.push(radiatorCaseRule);
  results.push(gpuCase, psuCase, storagePorts, ramLimits);
  if (cpu && board) results.push({rule:"cpu-bios",state:"unknown",affectedProductIds:ids(cpu,board),reasonAz:"Quraşdırılmış BIOS versiyası və bu prosessorun dəstək siyahısı ayrıca yoxlanmalıdır."});
  if (psu && gpu) {
    const power=positiveInteger(psu.specifications.wattageW), gpuPower=positiveInteger(gpu.specifications.boardPowerW),cpuPower=positiveInteger(cpu?.specifications.maxPowerW);
    const minimum=positiveInteger(gpu.specifications.recommendedPsuW);
    const state:CompatibilityState=power && gpuPower && power<gpuPower+(cpuPower ?? 0) ? "incompatible" : power && minimum && power>=minimum ? "compatible" : "unknown";
    results.push({rule:"psu-rating",state,affectedProductIds:ids(psu,gpu,cpu),reasonAz:state==="incompatible"?"Təsdiqlənmiş komponent gücü enerji blokunun həddini aşır.":state==="compatible"?"Enerji bloku videokart üçün göstərilən güc tövsiyəsini qarşılayır; bu, bütün sistemin güc hesabı deyil.":"Enerji blokunun gücü ayrıca yoxlanmalıdır."});
    const keys=["pcie6PinCount","pcie8PinCount","power12VhpwrCount","power12V2x6Count"];
    const pairs=keys.map(k=>[countFact(gpu.specifications[k]),countFact(psu.specifications[k])]);
    const connectors:CompatibilityState=pairs.some(([need,have])=>need!==null && have!==null && need>have)?"incompatible":pairs.every(([need,have])=>need===0 || (need!==null && have!==null && have>=need))?"compatible":"unknown";
    results.push({rule:"gpu-power-connectors",state:connectors,affectedProductIds:ids(gpu,psu),reasonAz:connectors==="incompatible"?"Göstərilən yerli enerji konnektorlarının sayı kifayət etmir.":connectors==="compatible"?"Göstərilən yerli enerji konnektorlarının sayı kifayətdir.":"Enerji konnektorları haqqında tam məlumat yoxdur."});
  }
  return results;
}

export function totalQepik(build: Build): number {
  return selectedItems(build).reduce((sum, { product, quantity }) => {
    if (product.selectionType === "reference" && product.price_qepik === null) return sum;
    if (product.price_qepik === null || !Number.isSafeInteger(product.price_qepik) || product.price_qepik < 0 || !Number.isSafeInteger(quantity) || quantity < 1 || !Number.isSafeInteger(product.price_qepik * quantity) || !Number.isSafeInteger(sum + product.price_qepik * quantity)) throw new Error("Etibarsız qiymət");
    return sum + product.price_qepik * quantity;
  }, 0);
}
export function formatPrice(qepik: number | null): string {
  if (qepik === null) return "Qiymət mövcud deyil";
  return azn(qepik);
}
