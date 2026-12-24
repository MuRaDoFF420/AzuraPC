// Public, evidence-reviewed facts only. No manufacturer or product enumeration.
// Existing immutable identity and uniqueness remain authoritative.
export const commonReferenceFields = {
  family: "text", series: "text", subtype: "text", revision: "text", color: "text",
  region: "text", orderingVariant: "text", coolingVariant: "text", interfaceVariant: "text",
  summaryAz: "text", constraints: "list",
} as const;

export const referenceFields = {
  cpu: { architecture: "text", packaging: "text", coreCount: "positiveInteger", threadCount: "positiveInteger", performanceCores: "count", efficiencyCores: "count", baseFrequencyMhz: "positive", boostFrequencyMhz: "positive", cacheMb: "positive", thermalRatingW: "positive", thermalRatingName: "text", memorySpeedsMtS: "list", pcieSupport: "text", integratedGraphicsModel: "text" },
  gpu: { identityKind: "text", architecture: "text", chipsetManufacturer: "text", ocVariant: "text", memoryType: "text", memoryBusBits: "positiveInteger", memorySpeedGbps: "positive", baseFrequencyMhz: "positive", boostFrequencyMhz: "positive", pcieInterface: "text", nativeConnectorStandard: "text", coolingDesign: "text", fanCount: "count", displayOutputs: "list", firmware: "text" },
  motherboard: { memorySpeedsMtS: "list", eccSupport: "text", usbConnectivity: "list", networkControllers: "list", wireless: "text", audio: "text", cpuPowerConnectors: "list", fanHeaders: "list", lightingHeaders: "list", biosRequirements: "list", widthMm: "positive", heightMm: "positive" },
  ram: { casLatency: "positive", timings: "text", rgb: "boolean", heatsink: "text", platformQualification: "list" },
  storage: { pcieGeneration: "text", nvmeVersion: "text", sataGeneration: "text", technology: "text", readMbS: "positive", writeMbS: "positive", enduranceTbw: "positive", cache: "text", controller: "text", powerW: "positive", heatsink: "boolean" },
  psu: { widthMm: "positive", heightMm: "positive", atxVersion: "text", pciePowerVersion: "text", modularity: "text", efficiencyCertification: "text", certification80Plus: "text", certificationCybenetics: "text", peripheralPowerCount: "count", rail12V: "text", fanSizeMm: "positive", fanControl: "text", protections: "list", cableRequirements: "list" },
  case: { widthMm: "positive", heightMm: "positive", depthMm: "positive", panelDesign: "text", gpuSlotClearance: "positive", fanMounts: "list", includedFans: "list", frontConnectors: "list", expansionSlots: "count", verticalGpuRequirements: "list", cableClearanceMm: "positive", dustFilters: "list", conditionalClearances: "list" },
  cooling: { fanSizeMm: "positive", fanCount: "count", combinedThicknessMm: "positive", pump: "text", minSpeedRpm: "positive", maxSpeedRpm: "positive", airflowM3H: "positive", staticPressureMmH2O: "positive", noiseDbA: "positive", connector: "text", pwm: "boolean", lighting: "text", ramClearance: "text", mountingKitRequirements: "list" },
  accessory: { connector: "text", standard: "text", mountingRequirements: "list" },
} as const;
