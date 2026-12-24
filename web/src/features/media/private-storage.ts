import { constants } from "node:fs";
import { lstat, realpath, open, unlink } from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { windowsPowerShellEnv } from "./windows-powershell-env";
import { IMAGE_LIMITS, isProductImageKey, type ProductImageKey } from "./validate-product-image";

export interface ProductImageStorage {
  create(key: ProductImageKey, bytes: Uint8Array): Promise<void>;
  read(key: ProductImageKey): Promise<Buffer>;
  remove(key: ProductImageKey): Promise<void>;
}
const exec = promisify(execFile);
export function configuredMediaRoot() {
  const root = process.env.PRODUCT_IMAGE_ROOT;
  if (!root || !path.isAbsolute(root)) throw new Error("Private media storage is not configured");
  return path.resolve(root);
}
// A dedicated root must be provisioned by the operator. Runtime never creates directories.
export async function verifyMediaRoot(root: string) {
  const resolved = path.resolve(root);
  const relative = path.relative(path.resolve(process.cwd(), ".."), resolved);
  if (!relative.startsWith(`..${path.sep}`) && relative !== "..") throw new Error("Media must be outside the application tree");
  for (let current = resolved; ; current = path.dirname(current)) {
    const stat = await lstat(current);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error("Unsafe media directory");
    if (path.dirname(current) === current) break;
  }
  if ((await realpath(resolved)).toLowerCase() !== resolved.toLowerCase()) throw new Error("Media root alias rejected");
  if (process.platform === "win32") {
    await exec("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
      "$ErrorActionPreference='Stop'; $a=Get-Acl -LiteralPath $env:AZURA_CHECK_ROOT; $sid=[System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value; if(-not $a.AreAccessRulesProtected){exit 1}; foreach($r in $a.Access){if($r.AccessControlType -eq 'Allow' -and $r.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value -notin @($sid,'S-1-5-18','S-1-5-32-544')){exit 1}}"],
    { env: windowsPowerShellEnv({ AZURA_CHECK_ROOT: resolved }), timeout: 5000 });
  } else {
    const stat = await lstat(resolved);
    if ((stat.mode & 0o077) !== 0 || stat.uid !== process.getuid?.()) throw new Error("Private owner-only permissions required");
  }
  return resolved;
}
export class LocalProductImageStorage implements ProductImageStorage {
  constructor(private readonly root: string = configuredMediaRoot()) {}
  private async location(key: ProductImageKey) {
    if (!isProductImageKey(key)) throw new Error("Invalid storage key");
    const root = await verifyMediaRoot(this.root);
    // Flat directory: only a validated UUID filename, never a client path.
    return path.join(root, key.slice("products/".length));
  }
  async create(key: ProductImageKey, bytes: Uint8Array) {
    if (!bytes.byteLength || bytes.byteLength > IMAGE_LIMITS.bytes) throw new Error("Invalid stored size");
    const location = await this.location(key);
    const file = await open(location, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY, 0o600);
    // Pending DB record exists before creation; partial writes remain private for recovery.
    try { await file.writeFile(bytes); await file.sync(); } finally { await file.close(); }
  }
  async read(key: ProductImageKey) {
    const location = await this.location(key);
    const stat = await lstat(location);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || stat.size > IMAGE_LIMITS.bytes) throw new Error("Unsafe image object");
    const file = await open(location, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    try {
      const actual = await file.stat();
      if (actual.ino !== stat.ino || actual.dev !== stat.dev || actual.size > IMAGE_LIMITS.bytes) throw new Error("Image changed");
      return await file.readFile();
    } finally { await file.close(); }
  }
  async remove(key: ProductImageKey) {
    const location = await this.location(key);
    try {
      const stat = await lstat(location);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) throw new Error("Unsafe image object");
      await unlink(location);
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  }
}
