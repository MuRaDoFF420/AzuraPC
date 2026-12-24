import Link from "next/link";
import { Storefront } from "@/components/layout/storefront";
import type { DocumentKey } from "./documents";
import { displayedDocuments } from "./display";
import { sections, status, introduction } from "./sections";
import styles from "./legal-page.module.css";
import { featureEnabled } from "@/lib/activation";
import { loadApprovedRegistry } from "./registry";
import { db } from "@/db/connection";
import { connection } from "next/server";

export async function LegalPage({ document }: { document: DocumentKey }) {
  await connection();
  const approved = featureEnabled("legal") ? (await loadApprovedRegistry(db.$client))[document] : null;
  const draft = approved ?? displayedDocuments()[document];
  const entries = "sections" in draft ? draft.sections : sections[document];
  return (
    <Storefront>
      <article className={`legal-document ${styles.document}`} aria-labelledby="legal-title">
        <header className={`page-heading ${styles.header}`}>
          <p className={`section-caption ${styles.status}`}>{approved?.status ?? status}</p>
          <h1 id="legal-title" tabIndex={-1}>{draft.title}</h1>
          <p className={styles.introduction}>{approved?.introduction ?? introduction}</p>
          <p className={styles.version}>Versiya: {draft.version}</p>
        </header>
        <details className={styles.contents}>
          <summary>Mündəricat</summary>
          <nav aria-label="Sənədin bölmələri">
            {entries.map(([heading], i) => <a key={heading} href={`#${document}-${i+1}`}>{i+1}. {heading}</a>)}
          </nav>
        </details>
        {entries.map(([heading, body], i) => (
          <section key={heading} className={styles.section} id={`${document}-${i+1}`} tabIndex={-1}>
            <h2>{i+1}. {heading}</h2>
            {body.split("\n\n").map(paragraph => <p key={paragraph}>{paragraph}</p>)}
          </section>
        ))}
        <nav className={styles.end} aria-label="Sənədin sonu">
          <a href="#legal-title">Yuxarı qayıt ↑</a>
          <Link href="/">Ana səhifəyə qayıt</Link>
        </nav>
      </article>
    </Storefront>
  );
}
