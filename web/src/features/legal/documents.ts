// Draft identifiers only. An approved revision must have a new, immutable ID.
export const documents = {
  terms: { title: "İstifadə şərtləri", version: "şərtlər-2026-12-13-l1" },
  privacy: { title: "Məxfilik siyasəti", version: "məxfilik-2026-12-13-l1" },
  cookies: { title: "Kuki siyasəti", version: "kuki-2026-12-13-l1" },
  "account-deletion": {
    title: "Hesabın silinməsi və məlumatların saxlanması",
    version: "saxlanma-2026-12-13-l1",
  },
} as const;

export type DocumentKey = keyof typeof documents;
