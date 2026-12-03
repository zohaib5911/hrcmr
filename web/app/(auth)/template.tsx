import type { ReactNode } from "react";

/** A template mounts afresh on every navigation, so each page fades and rises in (OWN-5). */
export default function Template({ children }: Readonly<{ children: ReactNode }>) {
  return <div className="page-enter">{children}</div>;
}
