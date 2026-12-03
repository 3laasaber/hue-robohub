/** Embedded training cohorts: keep requested friends together, fill teams of five first. */
export type EmbeddedPerson = { id: string; friends: string[]; gender: "female" | "male" | "unknown" };
export function makeEmbeddedTeams(people: EmbeddedPerson[], rand: () => number = Math.random) {
  const cap = 5;
  const byId = new Map(people.map(p => [p.id, p]));
  const parent = new Map([...byId.keys()].map(id => [id, id]));
  const root = (id: string): string => {
    const p = parent.get(id)!;
    if (p === id) return id;
    const r = root(p);
    parent.set(id, r);
    return r;
  };
  for (const p of byId.values()) {
    for (const f of new Set(p.friends)) {
      if (byId.has(f) && f !== p.id) parent.set(root(p.id), root(f));
    }
  }
  const groups = new Map<string, string[]>();
  for (const id of byId.keys()) {
    const r = root(id);
    groups.set(r, [...(groups.get(r) ?? []), id]);
  }
  const gender = (ids: string[]) => {
    const kinds = new Set(ids.map(id => byId.get(id)!.gender));
    return kinds.size === 1 ? [...kinds][0] : "mixed";
  };
  const shuffle = <T>(xs: T[]) => {
    const a = [...xs];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const all = [...groups.values()];
  const conflicts = all.filter(g => g.length > cap);
  const valid = all.filter(g => g.length <= cap);
  const teams: string[][] = [];
  const pack = (items: string[][], bins: string[][]) => {
    for (const g of shuffle(items).sort((a, b) => b.length - a.length)) {
      const fit = bins.filter(t => t.length + g.length <= cap).sort((a, b) => b.length - a.length)[0];
      if (fit) fit.push(...g);
      else bins.push([...g]);
    }
  };
  // Preserve same-gender groups wherever possible. Only combine incomplete groups afterwards.
  const remainder: string[][] = [];
  for (const kind of ["female", "male", "unknown", "mixed"]) {
    const bins: string[][] = [];
    pack(valid.filter(g => gender(g) === kind), bins);
    for (const t of bins) (t.length === cap ? teams : remainder).push(t);
  }
  const finalBins: string[][] = [];
  pack(remainder, finalBins);
  teams.push(...finalBins);
  return { teams, conflicts, incomplete: teams.filter(t => t.length !== cap), mixed: teams.filter(t => gender(t) === "mixed") };
}
