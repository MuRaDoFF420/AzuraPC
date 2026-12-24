export const statuses={new:"Yeni",under_review:"Baxılır",responded:"Cavablandırılıb",closed:"Bağlanıb",cancelled:"Ləğv edilib"} as const;
export type Status=keyof typeof statuses;
export const transitions: Record<Status,readonly Status[]>={new:["under_review","cancelled"],under_review:["responded","cancelled"],responded:["closed"],closed:[],cancelled:[]};
