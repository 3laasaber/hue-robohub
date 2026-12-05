import { describe, expect, it } from "vitest";
import { makeEmbeddedTeams, type EmbeddedPerson } from "./embedded-teams";

const people = (count: number, gender: EmbeddedPerson["gender"], prefix = gender): EmbeddedPerson[] =>
  Array.from({ length: count }, (_, i) => ({ id: `${prefix}-${i}`, gender, friends: [] }));
const fixed = () => 0.4;

describe("Embedded five-member teams", () => {
  it("makes full same-gender teams where possible", () => {
    const p = [...people(10, "female"), ...people(10, "male")];
    const result = makeEmbeddedTeams(p, fixed);
    expect(result.teams.map(t => t.length)).toEqual([5, 5, 5, 5]);
    expect(result.mixed).toEqual([]);
    expect(new Set(result.teams.flat()).size).toBe(p.length);
  });
  it("keeps all four requested friends together, ignores duplicates and missing references", () => {
    const p = people(10, "female");
    p[0].friends = [p[1].id, p[2].id, p[3].id, p[4].id, p[1].id, "missing", p[0].id];
    const result = makeEmbeddedTeams(p, fixed);
    expect(result.teams.find(t => t.includes(p[0].id))?.sort()).toEqual(p.slice(0, 5).map(x => x.id).sort());
    expect(result.teams.flat()).toHaveLength(10);
  });
  it("flags a connected friend group above five rather than silently splitting it", () => {
    const p = people(6, "male");
    p.forEach((x, i) => { if (i) x.friends = [p[i - 1].id]; });
    const result = makeEmbeddedTeams(p, fixed);
    expect(result.conflicts).toHaveLength(1);
    expect(result.conflicts[0]).toHaveLength(6);
    expect(result.teams).toEqual([]);
  });
  it("flags mixed and incomplete teams for review", () => {
    const p = [...people(7, "female"), ...people(6, "male")];
    const r = makeEmbeddedTeams(p, fixed);
    expect(r.teams.flat()).toHaveLength(13);
    expect(r.incomplete).toHaveLength(1);
    expect(r.mixed).toHaveLength(1);
    expect(Math.max(...r.teams.map(t => t.length))).toBe(5);
  });
  it("never assigns a participant twice", () => {
    const p = [...people(11, "female"), ...people(14, "male"), ...people(3, "unknown")];
    const r = makeEmbeddedTeams([...p, p[0]], fixed);
    expect(new Set(r.teams.flat()).size).toBe(p.length);
    expect(r.teams.flat()).toHaveLength(p.length);
  });
});
