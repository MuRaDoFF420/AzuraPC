import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstat, readdir, realpath, open } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { windowsPowerShellEnv } from "../src/features/media/windows-powershell-env";
import { verifyMediaRoot } from "../src/features/media/private-storage";
const exec = promisify(execFile);

export async function reviewMediaInventory(root: string) {
  const canonicalRoot = await verifyMediaRoot(root);
  const entries: { name: string; kind: string; size: number; hash: string | null; acl: string; device: number; inode: number }[] = [];
  async function visit(location: string, name: string) {
    const before = await lstat(location);
    assert.ok(!before.isSymbolicLink() && (before.isDirectory() || before.isFile()));
    assert.equal(await realpath(location), location);
    let acl: string;
    if (process.platform === "win32") {
      acl = (await exec("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "$ErrorActionPreference='Stop'; (Get-Acl -LiteralPath $env:AZURA_INVENTORY_PATH).Sddl"], { env: windowsPowerShellEnv({ AZURA_INVENTORY_PATH: location }), timeout: 5000 })).stdout.trim();
    } else acl = `${before.uid}:${before.gid}:${before.mode}`;
    let hash: string | null = null;
    if (before.isFile()) {
      assert.equal(before.nlink, 1);
      const handle = await open(location, "r");
      try {
        const actual = await handle.stat();
        assert.equal(actual.ino, before.ino); assert.equal(actual.dev, before.dev);
        hash = createHash("sha256").update(await handle.readFile()).digest("hex");
      } finally { await handle.close(); }
    }
    const after = await lstat(location);
    assert.deepEqual([after.ino,after.dev,after.size,after.mtimeMs,after.ctimeMs], [before.ino,before.dev,before.size,before.mtimeMs,before.ctimeMs]);
    entries.push({ name, kind: before.isDirectory() ? "directory" : "file", size: before.isFile() ? before.size : 0, hash, acl, device: before.dev, inode: before.ino });
    if (before.isDirectory()) {
      const children = (await readdir(location)).sort();
      for (const child of children) await visit(path.join(location,child),name ? `${name}/${child}` : child);
      assert.deepEqual((await readdir(location)).sort(), children);
    }
  }
  await visit(canonicalRoot, "");
  return { canonicalRoot, entries };
}
