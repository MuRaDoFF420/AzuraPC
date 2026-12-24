import { IMAGE_LIMITS } from "./validate-product-image";
export class UploadError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}
// Single-process local-development limiter: no queue, bounded map, global ceiling.
const globalState = globalThis as typeof globalThis & { azuraUploads?: { active: number; users: Map<string, { count: number; reset: number }> } };
const state = globalState.azuraUploads ??= { active: 0, users: new Map() };
export function acquireUpload(actor: string) {
  const now = Date.now();
  for (const [key, value] of state.users) if (value.reset <= now) state.users.delete(key);
  const entry = state.users.get(actor) ?? { count: 0, reset: now + 60_000 };
  if (state.active >= 2 || entry.count >= 10 || (!state.users.has(actor) && state.users.size >= 1000)) throw new UploadError(429, "Şəkil xidməti məşğuldur. Bir qədər sonra yenidən cəhd edin.");
  entry.count++; state.users.set(actor, entry); state.active++;
  let released = false;
  return () => { if (!released) { released = true; state.active--; } };
}
export async function readImageBody(request: Request, timeoutMs = 15_000) {
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > IMAGE_LIMITS.bytes)) throw new UploadError(413, "Şəkil ölçüsü 5 MiB həddini aşır.");
  const reader = request.body?.getReader();
  if (!reader) throw new UploadError(400, "Şəkil seçilməyib.");
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => { timer = setTimeout(() => { reject(new UploadError(408, "Yükləmə vaxtı bitdi.")); void reader.cancel().catch(() => {}); }, timeoutMs); });
  try {
    const chunks: Uint8Array[] = []; let size = 0;
    while (true) {
      const part = await Promise.race([reader.read(), deadline]);
      if (part.done) break;
      size += part.value.byteLength;
      if (size > IMAGE_LIMITS.bytes) { void reader.cancel().catch(() => {}); throw new UploadError(413, "Şəkil ölçüsü 5 MiB həddini aşır."); }
      chunks.push(part.value);
    }
    return Buffer.concat(chunks, size);
  } finally { clearTimeout(timer); reader.releaseLock(); }
}
