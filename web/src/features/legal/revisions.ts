import { createHash } from "node:crypto";
import { documents } from "./documents";
import { introduction, sections, status } from "./sections";

export function revisions() {
  return (["terms","privacy"] as const).map(kind=>{
    const { title, version } = documents[kind];
    const content=JSON.stringify([status,title,introduction,sections[kind]]);
    return {kind,version,content,digest:createHash("sha256").update(content).digest("hex")};
  });
}
