import { test, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { realpath, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createPrivateMediaDirectory } from "../scripts/private-media-directory";
import { reviewMediaInventory } from "../scripts/review-media-inventory";

test("media inventory preserves empty root, fingerprints content and detects mutations", async () => {
  const root = path.join(await realpath(tmpdir()),`azurapc-review-media-${randomUUID()}`);
  await createPrivateMediaDirectory(root);
  try {
    const empty = await reviewMediaInventory(root);
    expect(empty.entries).toHaveLength(1);
    expect(await reviewMediaInventory(root)).toEqual(empty);
    await writeFile(path.join(root,"synthetic.bin"), "disposable media only");
    const populated = await reviewMediaInventory(root);
    expect(populated.entries).toHaveLength(2);
    expect(populated.entries[1].hash).toMatch(/^[a-f0-9]{64}$/);
    expect(populated.entries.every(entry => entry.acl.length > 0)).toBe(true);
    expect(await reviewMediaInventory(root)).toEqual(populated);
    await writeFile(path.join(root,"synthetic.bin"), "changed media");
    expect(await reviewMediaInventory(root)).not.toEqual(populated);
  } finally { await rm(root,{recursive:true,force:true}); }
},30000);
