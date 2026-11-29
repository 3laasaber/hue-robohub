import { describe, expect, it } from "vitest";
import { makeTeams, teamName } from "./teams";

/** A repeatable "random" for the tests. */
const seeded =
  (seed = 1) =>
  () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
const ppl = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}` }));
const teamOf = (teams: string[][], id: string) => teams.findIndex((t) => t.includes(id));

describe("makeTeams", () => {
  it("puts everyone in exactly one team of at most 4, with even sizes", () => {
    for (const n of [1, 4, 5, 9, 14, 30, 33]) {
      const teams = makeTeams(ppl(n), 4, seeded(n));
      const all = teams.flat();
      expect(all.length).toBe(n);
      expect(new Set(all).size).toBe(n);
      expect(teams.length).toBe(Math.ceil(n / 4));
      const sizes = teams.map((t) => t.length);
      expect(Math.max(...sizes)).toBeLessThanOrEqual(4);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    }
  });

  it("keeps friends together, whichever way they named each other", () => {
    const people = [
      ...ppl(10),
      { id: "a" },
      { id: "b", friend: "a" },
      { id: "c", friend: "b" },
      { id: "x" },
      { id: "y", friend: "x" },
    ];
    for (let s = 1; s < 20; s++) {
      const teams = makeTeams(people, 4, seeded(s));
      expect(teamOf(teams, "a")).toBe(teamOf(teams, "b"));
      expect(teamOf(teams, "b")).toBe(teamOf(teams, "c"));
      expect(teamOf(teams, "x")).toBe(teamOf(teams, "y"));
      expect(teams.flat().length).toBe(people.length);
    }
  });

  it("cuts a friend group bigger than a team into full teams", () => {
    const chain = Array.from({ length: 6 }, (_, i) => ({ id: `f${i}`, friend: i ? `f${i - 1}` : null }));
    const teams = makeTeams(chain, 4, seeded(3));
    expect(teams.map((t) => t.length).sort()).toEqual([2, 4]);
  });

  it("ignores a friend who isn't in the list (refused, or someone else's form)", () => {
    const teams = makeTeams([{ id: "a", friend: "zzz" }, { id: "b" }], 4, seeded(5));
    expect(teams.flat().sort()).toEqual(["a", "b"]);
  });

  it("is random for people without a friend", () => {
    const a = makeTeams(ppl(12), 4, seeded(1));
    const b = makeTeams(ppl(12), 4, seeded(99));
    expect(a).not.toEqual(b);
  });

  it("names teams A1, A2…", () => {
    expect([0, 1, 9].map((i) => teamName("A", i))).toEqual(["A1", "A2", "A10"]);
  });
});
