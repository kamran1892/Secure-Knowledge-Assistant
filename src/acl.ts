import type { Chunk, DocTeam, UserTeam } from "./types.js";

export function allowedDocTeams(userTeam: UserTeam): DocTeam[] {
  if (userTeam === "hr") return ["hr", "all"];
  if (userTeam === "finance") return ["finance", "all"];
  return ["all"];
}

export function canAccessTeam(userTeam: UserTeam, docTeam: DocTeam): boolean {
  return allowedDocTeams(userTeam).includes(docTeam);
}

export function isSuperseded(status: string | undefined): boolean {
  return (status ?? "").toLowerCase().includes("superseded");
}

export function filterAllowed<T extends { team: DocTeam }>(
  items: T[],
  userTeam: UserTeam,
): T[] {
  const allowed = new Set(allowedDocTeams(userTeam));
  return items.filter((item) => allowed.has(item.team));
}

export function visibleChunks<T extends Chunk>(
  items: T[],
  userTeam: UserTeam,
): T[] {
  return filterAllowed(items, userTeam);
}
