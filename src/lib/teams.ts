/**
 * Splitting people into teams (4 by default): friends who named each other («جاي مع صاحبه») stay
 * together, then everyone else is spread at random so the teams come out the same size (4, 4, 3, 3
 * rather than 4, 4, 4, 2). A friend group bigger than a team is split into full teams first.
 */
export type TeamPerson = { id: string; friend?: string | null };

/** Teams in order (A1, A2…): each one's member ids. */
export function makeTeams(people: TeamPerson[], size = 4, rand: () => number = Math.random): string[][] {
  const n = people.length;
  if (!n) return [];
  const cap = Math.max(2, Math.floor(size));
  const ids = new Set(people.map((p) => p.id));
  // Friends: whoever named whoever, either way, in one group (union-find).
  const parent = new Map(people.map((p) => [p.id, p.id]));
  const root = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(x, r);
    return r;
  };
  for (const p of people)
    if (p.friend && ids.has(p.friend) && p.friend !== p.id) parent.set(root(p.id), root(p.friend));
  const groups = new Map<string, string[]>();
  for (const p of people) {
    const r = root(p.id);
    groups.set(r, [...(groups.get(r) ?? []), p.id]);
  }
  const shuffle = <T>(xs: T[]) => {
    const a = [...xs];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  // Friend groups (2+) biggest first, a group too big for one team cut into team-sized pieces.
  const together = shuffle([...groups.values()].filter((g) => g.length > 1))
    .sort((a, b) => b.length - a.length)
    .flatMap((g) =>
      Array.from({ length: Math.ceil(g.length / cap) }, (_, i) => g.slice(i * cap, (i + 1) * cap)),
    );
  const alone = shuffle([...groups.values()].filter((g) => g.length === 1).map((g) => g[0]));

  const teams: string[][] = Array.from({ length: Math.ceil(n / cap) }, () => []);
  // Each friend group into the team with the most room (a new team if none fits).
  for (const g of together) {
    let best = -1;
    for (let i = 0; i < teams.length; i++)
      if (teams[i].length + g.length <= cap && (best < 0 || teams[i].length < teams[best].length)) best = i;
    if (best < 0) {
      teams.push([]);
      best = teams.length - 1;
    }
    teams[best].push(...g);
  }
  // Everyone else into the smallest team, so sizes stay even.
  for (const id of alone) {
    let best = -1;
    for (let i = 0; i < teams.length; i++)
      if (teams[i].length < cap && (best < 0 || teams[i].length < teams[best].length)) best = i;
    if (best < 0) {
      teams.push([]);
      best = teams.length - 1;
    }
    teams[best].push(id);
  }
  return teams.filter((t) => t.length);
}

/** Team names: A1, A2… (or any prefix: «تيم » → تيم 1, تيم 2…). */
export const teamName = (prefix: string, i: number) => `${prefix}${i + 1}`;
/** The tag a team is saved under on each response. */
export const TEAM_TAG = "تيم ";
export const isTeamTag = (t: string) => t.startsWith(TEAM_TAG);
