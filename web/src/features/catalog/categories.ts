// Navigation taxonomy only; these are not products or verified manufacturer data.
export const categories = [
  { id: "cpu", name: "Prosessor", short: "CPU", detail: "Yığımın hesablama mərkəzi" },
  { id: "motherboard", name: "Ana plata", short: "MB", detail: "Komponentləri birləşdirən təməl" },
  { id: "ram", name: "Operativ yaddaş", short: "RAM", detail: "Gündəlik iş üçün yaddaş" },
  { id: "gpu", name: "Videokart", short: "GPU", detail: "Qrafika və görüntü emalı" },
  { id: "storage", name: "Yaddaş qurğusu", short: "SSD / HDD", detail: "Fayllar və proqramlar üçün yer" },
  { id: "psu", name: "Enerji bloku", short: "PSU", detail: "Sistemin enerji təminatı" },
  { id: "case", name: "Korpus", short: "Korpus", detail: "Bütün yığım üçün məkan" },
  { id: "cooling", name: "Soyutma", short: "Soyutma", detail: "Temperaturun idarə olunması" },
  { id: "accessory", name: "Aksesuarlar", short: "Əlavələr", detail: "Yığımın tamamlayıcı detalları" },
] as const;
