import type { ReactNode } from "react";

export function ContentState({
  title,
  description,
  kind = "empty",
  children,
}: {
  title: string;
  description: string;
  kind?: "empty" | "loading" | "error";
  children?: ReactNode;
}) {
  return (
    <div
      className={`content-state state-${kind}`}
      role={kind === "error" ? "alert" : "status"}
      aria-busy={kind === "loading"}
    >
      <span className="state-symbol" aria-hidden="true">
        {kind === "error" ? "!" : kind === "loading" ? "…" : "＋"}
      </span>
      <h2>{title}</h2>
      <p>{description}</p>
      {children ? <div className="state-actions">{children}</div> : null}
    </div>
  );
}
