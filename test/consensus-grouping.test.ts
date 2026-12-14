import { describe, expect, it } from "vitest";
import { chooseGroups } from "../src/math/kmeans";
import { computeMath } from "../src/math/pipeline";
import { mulberry32 } from "../src/math/rng";
import type { VoteRow } from "../src/math/types";

describe("consensus grouping", () => {
  it.each([24, 120])("keeps a continuous cloud of %i voters in one group despite previous factions", (n) => {
    const points = Array.from({ length: n }, (_, i) => ({
      x: Math.cos(2 * Math.PI * i / n),
      y: Math.sin(2 * Math.PI * i / n),
    }));

    const result = chooseGroups(points, mulberry32(7), 2);

    expect(result.k).toBe(1);
    expect(result.assignments).toEqual(Array(n).fill(0));
    expect(result.centers).toHaveLength(1);
    expect(result.silhouette).toBeNull();
  });

  it.each([12, 120])("does not turn scattered passes among %i agreeing voters into factions", (n) => {
    const statementIds = Array.from({ length: 10 }, (_, j) => j + 1);
    const votes: VoteRow[] = Array.from({ length: n }, (_, i) =>
      statementIds.map((sid) => ({
        pid: `p${i}`,
        sid,
        value: i % 10 === sid - 1 ? 0 : 1,
      } satisfies VoteRow)),
    ).flat();

    const { publicResult, pidPoints } = computeMath({
      conversationId: "weak-consensus",
      votes,
      statementIds,
      computedAt: 0,
      previousK: 2,
    });

    expect(publicResult.k).toBe(1);
    expect(publicResult.groups.map((g) => [g.label, g.size])).toEqual([["A", n]]);
    expect(Object.values(pidPoints).map((p) => p.group)).toEqual(Array(n).fill(0));
    expect(publicResult.groups[0]?.statementStats).toEqual(publicResult.statementStats);
    expect(publicResult.consensus.agree).toHaveLength(5);
    expect(publicResult.consensus.disagree).toEqual([]);
  });

  it.each([1, 0, -1] as const)("keeps identical ballots (%i) in one populated group", (value) => {
    const votes: VoteRow[] = Array.from({ length: 8 }, (_, i) => ({ pid: `p${i}`, sid: 1, value }));

    const { publicResult } = computeMath({
      conversationId: "identical",
      votes,
      statementIds: [1],
      computedAt: 0,
    });

    expect(publicResult.groups.map((g) => g.size)).toEqual([8]);
    expect(publicResult.points.every((p) => p.group === 0 && Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
  });

  it("does not invent a faction for a lone outlier", () => {
    const points = [...Array.from({ length: 9 }, () => ({ x: 0, y: 0 })), { x: 10, y: 10 }];

    const result = chooseGroups(points, mulberry32(7), 2);

    expect(result.k).toBe(1);
    expect(result.assignments).toEqual(Array(10).fill(0));
  });

  it("preserves three clearly separated groups", () => {
    const points = [0, 10, 20].flatMap((x) =>
      Array.from({ length: 8 }, (_, i) => ({ x: x + i * 0.001, y: 0 })),
    );

    const result = chooseGroups(points, mulberry32(7));

    expect(result.k).toBe(3);
    expect(result.assignments.slice(0, 8)).toEqual(Array(8).fill(result.assignments[0]));
    expect(new Set([result.assignments[0], result.assignments[8], result.assignments[16]]).size).toBe(3);
  });
});
