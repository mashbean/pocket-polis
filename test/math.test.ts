import { describe, expect, it } from "vitest";
import { MIN_GROUP_STATS_SIZE, privacySafeMathResult } from "../src/math/pipeline";
import { buildMatrix, inclusionThreshold } from "../src/math/matrix";
import { chooseGroups, K_SMOOTHING_BUFFER, kmeans, selectK, silhouette } from "../src/math/kmeans";
import { computeMath } from "../src/math/pipeline";
import { shortList } from "../src/core/privacy";
import { propTest, twoPropTest, Z_90 } from "../src/math/repness";
import { hashSeed, mulberry32 } from "../src/math/rng";
import type { VoteRow, VoteValue } from "../src/math/types";

describe("inclusionThreshold", () => {
  it("是官方的 7 票門檻，陳述不足 7 句時需全投", () => {
    expect(inclusionThreshold(20)).toBe(7);
    expect(inclusionThreshold(7)).toBe(7);
    expect(inclusionThreshold(3)).toBe(3);
    expect(inclusionThreshold(0)).toBe(1);
  });
});

describe("buildMatrix", () => {
  it("平均插補後置中，插補格為 0", () => {
    const votes: VoteRow[] = [
      { pid: "p1", sid: 1, value: 1 },
      { pid: "p1", sid: 2, value: -1 },
      { pid: "p2", sid: 1, value: 1 },
      { pid: "p2", sid: 2, value: 1 },
      { pid: "p3", sid: 1, value: -1 },
    ];
    const m = buildMatrix(votes, [1, 2], 1);
    expect(m.pids).toHaveLength(3);
    expect(m.colMeans[0]).toBeCloseTo(1 / 3);
    expect(m.colMeans[1]).toBeCloseTo(0);
    const p3 = m.pids.indexOf("p3");
    expect(m.centered[p3]![1]).toBe(0); // p3 沒投 s2 → 插補置中後為 0
    expect(m.centered[p3]![0]).toBeCloseTo(-1 - 1 / 3);
  });

  it("投票數不足門檻的參與者不納入", () => {
    const votes: VoteRow[] = [
      { pid: "p1", sid: 1, value: 1 },
      { pid: "p2", sid: 1, value: 1 },
      { pid: "p2", sid: 2, value: 1 },
    ];
    const m = buildMatrix(votes, [1, 2], 2);
    expect(m.pids).toEqual(["p2"]);
  });
});

describe("統計檢定", () => {
  it("propTest：全體同意時顯著為正、五五波時為零", () => {
    expect(propTest(10, 10)).toBeGreaterThan(Z_90);
    expect(propTest(5, 10)).toBeCloseTo(2 * Math.sqrt(10) * (6 / 12 - 0.5));
    expect(propTest(0, 10)).toBeLessThan(-Z_90);
  });

  it("twoPropTest：群內外一致時為零、群內壓倒性偏高時顯著", () => {
    expect(Math.abs(twoPropTest(5, 10, 5, 10))).toBeLessThan(1e-9);
    expect(twoPropTest(19, 20, 2, 20)).toBeGreaterThan(Z_90);
    expect(twoPropTest(2, 20, 19, 20)).toBeLessThan(-Z_90);
  });
});

describe("kmeans 與 silhouette", () => {
  it("清楚分開的兩坨點：k-means 完整分開、silhouette 高", () => {
    const rng = mulberry32(42);
    const points = [
      ...Array.from({ length: 10 }, (_, i) => ({ x: 0 + i * 0.01, y: 0 })),
      ...Array.from({ length: 10 }, (_, i) => ({ x: 10 + i * 0.01, y: 10 })),
    ];
    const result = kmeans(points, points.map(() => 1), 2, rng);
    const groupOfFirst = result.assignments[0];
    expect(result.assignments.slice(0, 10).every((a) => a === groupOfFirst)).toBe(true);
    expect(result.assignments.slice(10).every((a) => a !== groupOfFirst)).toBe(true);
    expect(silhouette(points, result.assignments, 2)).toBeGreaterThan(0.8);
  });

  it("chooseGroups 在兩坨點時選 k=2", () => {
    const rng = mulberry32(7);
    const points = [
      ...Array.from({ length: 12 }, (_, i) => ({ x: rngJitter(i), y: rngJitter(i + 99) })),
      ...Array.from({ length: 12 }, (_, i) => ({ x: 8 + rngJitter(i + 7), y: 8 + rngJitter(i + 3) })),
    ];
    const result = chooseGroups(points, rng);
    expect(result.k).toBe(2);
  });

  it("selectK：k-smoothing 在差距未超過 buffer 時保留前一次的 k", () => {
    const scores = [
      { k: 2, sil: 0.4 },
      { k: 3, sil: 0.41 },
      { k: 4, sil: 0.3 },
    ];
    expect(selectK(scores, null)).toBe(3); // 無歷史：取最高
    expect(selectK(scores, 2)).toBe(2); // 差 0.01 ≤ buffer：保留
    expect(selectK([{ k: 2, sil: 0.3 }, { k: 3, sil: 0.3 + K_SMOOTHING_BUFFER + 0.01 }], 2)).toBe(3); // 超過 buffer：換
    expect(selectK(scores, 5)).toBe(3); // 歷史 k 不在候選中：取最高
  });

  it("點太少時不分群", () => {
    const rng = mulberry32(1);
    const result = chooseGroups([{ x: 0, y: 0 }, { x: 1, y: 1 }], rng);
    expect(result.k).toBe(1);
  });
});

function rngJitter(seed: number): number {
  return mulberry32(seed)() * 0.5;
}

describe("computeMath 整條管線", () => {
  it("兩派對立＋一句全體同意：分成兩群、代表性與共識正確", () => {
    // 陣營 X（20 人）：同意 s1..s4、不同意 s5..s8
    // 陣營 Y（20 人）：相反
    // s9：兩派都同意（共識句）
    const votes: VoteRow[] = [];
    const vote = (pid: string, sid: number, value: VoteValue) => votes.push({ pid, sid, value });
    for (let i = 0; i < 20; i++) {
      const x = `x${i}`;
      const y = `y${i}`;
      for (let s = 1; s <= 4; s++) {
        vote(x, s, 1);
        vote(y, s, -1);
      }
      for (let s = 5; s <= 8; s++) {
        vote(x, s, -1);
        vote(y, s, 1);
      }
      vote(x, 9, 1);
      vote(y, 9, 1);
    }
    const { publicResult, pidPoints } = computeMath({
      conversationId: "testconv123",
      votes,
      statementIds: [1, 2, 3, 4, 5, 6, 7, 8, 9],
      computedAt: 1000,
    });

    expect(publicResult.nParticipantsTotal).toBe(40);
    expect(publicResult.nParticipantsClustered).toBe(40);
    expect(publicResult.k).toBe(2);
    expect(publicResult.groups.map((g) => g.size)).toEqual([20, 20]);

    // 兩陣營各自被分到同一群
    const groupOfX = pidPoints["x0"]!.group;
    const groupOfY = pidPoints["y0"]!.group;
    expect(groupOfX).not.toBe(groupOfY);
    for (let i = 0; i < 20; i++) {
      expect(pidPoints[`x${i}`]!.group).toBe(groupOfX);
      expect(pidPoints[`y${i}`]!.group).toBe(groupOfY);
    }

    // 代表性陳述：X 群的代表句應是 s1..s8 其中之一，且方向正確
    const gx = publicResult.groups.find((g) => g.id === groupOfX)!;
    expect(gx.representative.length).toBeGreaterThan(0);
    for (const r of gx.representative) {
      expect(r.sid).not.toBe(9); // 共識句不該是代表性陳述
      if (r.sid <= 4) expect(r.direction).toBe("agree");
      else expect(r.direction).toBe("disagree");
      expect(r.repness).toBeGreaterThan(1);
    }

    // 群內統計：X 群對 s1 應全投同意 (20 票)，對 s5 應全投不同意 (20 票)
    expect(gx.statementStats).toBeDefined();
    expect(gx.statementStats?.find((s) => s.sid === 1)?.agrees).toBe(20);
    expect(gx.statementStats?.find((s) => s.sid === 5)?.disagrees).toBe(20);

    // 共識：s9 應該是同意方向的第一名，且帶 k-匿名 minGroupProb
    expect(publicResult.consensus.agree.length).toBeGreaterThan(0);
    expect(publicResult.consensus.agree[0]!.sid).toBe(9);
    expect(publicResult.consensus.agree[0]!.minGroupProb).toBeCloseTo(21 / 22, 4);
    // 對立句不該出現在共識清單
    for (const c of publicResult.consensus.agree) expect(c.sid).toBe(9);
    // DiverseBJR 多元張力光譜：覆蓋兩大陣營且不含共識句 s9
    expect(publicResult.diverseTensions).not.toBeNull();
    expect(publicResult.diverseTensions!.stances.some((s) => s.sid === 9)).toBe(false);
    expect(publicResult.diverseTensions!.coveredCount).toBe(40);
  });

  it("G01-F1 consensus coverage floor excludes a statement seen by only 5 of 205 participants", () => {
    const votes: VoteRow[] = [];
    const vote = (pid: string, sid: number, value: VoteValue) => votes.push({ pid, sid, value });
    for (let i = 0; i < 100; i++) {
      for (const sid of Array.from({ length: 19 }, (_, j) => j + 1)) vote(`a${i}`, sid, 1);
      vote(`a${i}`, 20, 1);
      for (const sid of Array.from({ length: 19 }, (_, j) => j + 1)) vote(`b${i}`, sid, -1);
      vote(`b${i}`, 20, 1);
    }
    for (let i = 0; i < 5; i++) {
      vote(`atk${i}`, 21, 1);
      for (let sid = 1; sid <= 6; sid++) vote(`atk${i}`, sid, 1);
    }
    const { publicResult } = computeMath({
      conversationId: "g01-f1-consensus-floor",
      votes,
      statementIds: Array.from({ length: 21 }, (_, j) => j + 1),
      computedAt: 1000,
    });
    expect(publicResult.nParticipantsClustered).toBe(205);
    const agreeSids = publicResult.consensus.agree.map((c) => c.sid);
    expect(agreeSids).not.toContain(21);
    expect(agreeSids).toContain(20);
  });

  it("同輸入重算結果一致（決定性）", () => {
    const votes: VoteRow[] = [];
    for (let i = 0; i < 10; i++) {
      for (let s = 1; s <= 7; s++) {
        votes.push({ pid: `p${i}`, sid: s, value: ((i + s) % 3 === 0 ? 1 : -1) as VoteValue });
      }
    }
    const input = { conversationId: "abc", votes, statementIds: [1, 2, 3, 4, 5, 6, 7], computedAt: 0 };
    const a = computeMath(input);
    const b = computeMath(input);
    expect(a.publicResult).toEqual(b.publicResult);
  });

  it("沒有投票時回傳空結果不噴錯", () => {
    const { publicResult } = computeMath({
      conversationId: "abc",
      votes: [],
      statementIds: [1, 2],
      computedAt: 0,
    });
    expect(publicResult.nParticipantsTotal).toBe(0);
    expect(publicResult.k).toBe(0);
    expect(publicResult.points).toEqual([]);
  });
});

describe("rng", () => {
  it("hashSeed 對相同字串穩定", () => {
    expect(hashSeed("abc")).toBe(hashSeed("abc"));
    expect(hashSeed("abc")).not.toBe(hashSeed("abd"));
  });
});

describe("短名單與同分", () => {
  const all = Array.from({ length: 20 }, (_, i) => i + 1);
  const unanimous = [1, 5, 6, 9, 12, 13, 17, 18];
  const split = all.filter((sid) => !unanimous.includes(sid));
  const votes: VoteRow[] = Array.from({ length: 40 }, (_, i) =>
    all.map((sid): VoteRow => ({ pid: `p${i}`, sid, value: unanimous.includes(sid) || i < 20 ? 1 : -1 })),
  ).flat();
  const run = (statementIds: number[]) =>
    computeMath({ conversationId: "ties", votes, statementIds, computedAt: 0 }).publicResult;
  const everyone = ({ agree, tied }: ReturnType<typeof run>["consensus"]) =>
    [...agree, ...tied!.agree].map((c) => c.sid).sort((a, b) => a - b);

  it("八則同分爭五席：輸入順序怎麼輪替，前五則加同分者都是同一批", () => {
    for (let turn = 0; turn < unanimous.length; turn++) {
      const { consensus } = run([...unanimous.slice(turn), ...unanimous.slice(0, turn), ...split]);
      expect(consensus.agree).toHaveLength(5);
      expect(consensus.tied!.agree).toHaveLength(3);
      expect(everyone(consensus)).toEqual(unanimous);
    }
  });

  it("各群代表性陳述的同分者同樣另列", () => {
    for (const g of run(all).groups) {
      expect(g.representative).toHaveLength(5);
      expect([...g.representative, ...g.representativeTied!].map((r) => r.sid).sort((a, b) => a - b)).toEqual(split);
    }
  });

  it("分數較低者不算同分，連乘順序造成的末位誤差仍算同分", () => {
    const list = (...metrics: number[]) => metrics.map((metric) => ({ metric }));
    expect(shortList(list(5, 4, 3, 2, 1, 1, 0.9), 5).tied).toEqual(list(1));
    expect(shortList(list(1, 1), 5)).toEqual({ shown: list(1, 1), tied: [] });
    expect(0.1 * 0.2 * 0.3).not.toBe(0.3 * 0.2 * 0.1);
    expect(shortList(list(0.1 * 0.2 * 0.3, 0.3 * 0.2 * 0.1), 1).tied).toHaveLength(1);
  });

  it("有小群被抑制時，小群的同分者不外流，共識的同分者仍完整", () => {
    const raw = run(all);
    const secret = raw.groups[0]!.representative;
    const tiny = { id: 2, label: "C", size: 1, center: [0, 0] as [number, number], representative: secret, representativeTied: secret, statementStats: [] };
    const safe = privacySafeMathResult({ ...raw, groups: [...raw.groups, tiny] });
    expect(safe.groups[2]!.representativeTied).toEqual([]);
    expect(everyone(safe.consensus)).toEqual(unanimous);
  });
});

describe("privacySafeMathResult（k-匿名）", () => {
  it(`size < ${MIN_GROUP_STATS_SIZE} 的群移除 statementStats，其餘群與其他欄位原樣保留`, () => {
    // 可報告群的格 seen = k（可公佈）；全體 seen = 2k，餘數 k（= 小群那格 + 未分群者，可推導但 >= k）
    const stat = { sid: 1, agrees: MIN_GROUP_STATS_SIZE, disagrees: 0, passes: 0, seen: MIN_GROUP_STATS_SIZE };
    const total = { sid: 1, agrees: MIN_GROUP_STATS_SIZE * 2, disagrees: 0, passes: 0, seen: MIN_GROUP_STATS_SIZE * 2 };
    const result: any = {
      computedAt: 1,
      k: 2,
      nParticipantsClustered: 4,
      nParticipantsTotal: 4,
      nVotes: 4,
      points: [],
      statementStats: [total],
      consensus: { agree: [], disagree: [] },
      groups: [
        { id: 0, label: "A", size: MIN_GROUP_STATS_SIZE, center: [0, 0], representative: [], statementStats: [stat] },
        { id: 1, label: "B", size: 1, center: [0, 0], representative: [], statementStats: [stat] },
      ],
    };
    result.groups[1].representative = [{ sid: 1, direction: "agree", prob: 0.67, probTest: 0.5, repness: 2, repnessTest: 0.5, metric: 1, nSuccess: 1, nSeen: 1 }];
    const redacted = privacySafeMathResult(result);
    expect(redacted.groups[0]!.statementStats).toEqual([stat]);
    expect(redacted.groups[0]!.statsRedacted).toBeUndefined();
    expect("statementStats" in redacted.groups[1]!).toBe(false);
    // 代表性陳述也一併遮蔽（單人群的代表性方向就是那個人的投票），並標記給前端
    expect(redacted.groups[1]!.representative).toEqual([]);
    expect(redacted.groups[1]!.statsRedacted).toBe(true);
    expect(redacted.groups[1]!.size).toBe(1);
    expect(redacted.statementStats).toEqual([total]);
    // 原物件不被修改
    expect(result.groups[1].statementStats).toEqual([stat]);
  });

  it("逐格下限與互補差分：任一群格 seen < k 或餘數落在 1..k-1 即整列抑制；代表性陳述 nSeen < k 移除", () => {
    const k = MIN_GROUP_STATS_SIZE;
    const cell = (sid: number, agrees: number, disagrees: number, passes = 0) => ({ sid, agrees, disagrees, passes, seen: agrees + disagrees + passes });
    const rep = (sid: number, nSeen: number) => ({ sid, direction: "agree" as const, prob: 0.9, probTest: 1, repness: 2, repnessTest: 1, metric: 1, nSuccess: nSeen, nSeen });
    const result: any = {
      computedAt: 1, k: 2, nParticipantsClustered: 12, nParticipantsTotal: 13, nVotes: 0, points: [],
      consensus: { agree: [], disagree: [] },
      // s1：兩群格皆 >= k，餘數 0 → 公佈
      // s2：群 B 的格 seen = 2 (< k) → 整列抑制（A 的格也不公佈，否則 total − A 就是 B 那兩個人）
      // s3：兩群格皆 >= k，但餘數 = 1（一位未分群者）→ 整列抑制
      // s4：兩群格皆 >= k，餘數 = k → 公佈
      statementStats: [cell(1, 8, 4), cell(2, 6, 2), cell(3, 8, 5), cell(4, 9, 6)],
      groups: [
        { id: 0, label: "A", size: 6, center: [0, 0], representative: [rep(1, 6), rep(2, 2)],
          statementStats: [cell(1, 4, 2), cell(2, 5, 1), cell(3, 4, 2), cell(4, 4, 2)] },
        { id: 1, label: "B", size: 6, center: [0, 0], representative: [rep(3, 3)],
          statementStats: [cell(1, 4, 2), cell(2, 1, 1), cell(3, 4, 2), cell(4, 3, 3)] },
      ],
    };
    const safe = privacySafeMathResult(result, k);
    const sidsOf = (g: any) => g.statementStats.map((s: any) => s.sid).sort();
    expect(sidsOf(safe.groups[0])).toEqual([1, 4]);
    expect(sidsOf(safe.groups[1])).toEqual([1, 4]);
    expect(safe.groups[0]!.statsRedacted).toBeUndefined();
    // 全體統計不動（本來就是公開的）
    expect(safe.statementStats).toEqual(result.statementStats);
    // 代表性陳述：nSeen < k 或非 publishableSids（逐格抑制／互補差分）者一併移除
    expect(safe.groups[0]!.representative.map((r) => r.sid)).toEqual([1]);
    expect(safe.groups[1]!.representative.map((r) => r.sid)).toEqual([]);
    // 不變量：每個公佈格 >= k；每個可推導餘數為 0 或 >= k
    for (const s of safe.statementStats) {
      const cells = safe.groups.map((g) => g.statementStats?.find((c) => c.sid === s.sid)).filter(Boolean) as any[];
      for (const c of cells) expect(c.seen).toBeGreaterThanOrEqual(k);
      const residual = s.seen - cells.reduce((a, c) => a + c.seen, 0);
      expect(residual === 0 || residual >= k || cells.length === 0).toBe(true);
    }
  });

  it("X03-F3 / G01-F3: suppressed group votes not recoverable from bridging/consensus; residual 1..k-1 uses totals", () => {
    const cellA = { sid: 1, agrees: 4, disagrees: 1, passes: 0, seen: 5 };
    const cellB = { sid: 1, agrees: 3, disagrees: 2, passes: 0, seen: 5 };
    const cellSmall = { sid: 1, agrees: 2, disagrees: 0, passes: 0, seen: 2 };
    const repAgrees = cellA.agrees + cellB.agrees;
    const repDisagrees = cellA.disagrees + cellB.disagrees;
    const result: any = {
      computedAt: 1,
      k: 3,
      nParticipantsClustered: 12,
      nParticipantsTotal: 14,
      nVotes: 14,
      nStatements: 1,
      inclusionThreshold: 1,
      silhouette: null,
      points: [],
      statementStats: [{ sid: 1, agrees: 10, disagrees: 4, passes: 0, seen: 14 }],
      bridging: {
        method: "matrix-factorization-1d",
        nParticipants: 12,
        minSeen: 3,
        iterations: 20,
        statements: [{ sid: 1, score: 0.42, polarity: 0.1, seen: 12, agrees: 9, disagrees: 3 }],
      },
      consensus: {
        agree: [
          {
            sid: 1,
            direction: "agree",
            prob: 10 / 14,
            probTest: 1.48,
            metric: (5 / 7) * (4 / 7) * (3 / 4),
            minGroupProb: 4 / 7,
          },
        ],
        disagree: [],
      },
      groups: [
        { id: 0, label: "A", size: 5, center: [0, 0], representative: [], statementStats: [cellA] },
        { id: 1, label: "B", size: 5, center: [0, 0], representative: [], statementStats: [cellB] },
        { id: 2, label: "C", size: 2, center: [0, 0], representative: [], statementStats: [cellSmall] },
      ],
    };
    const safe = privacySafeMathResult(result);
    expect(safe.groups[0]!.statementStats).toEqual([cellA]);
    expect(safe.groups[1]!.statementStats).toEqual([cellB]);
    expect(safe.groups[2]!.statsRedacted).toBe(true);

    // Bridging uses already-public totals
    const b = safe.bridging?.statements.find((s) => s.sid === 1);
    expect(b).toBeDefined();
    expect(b!.agrees).toBe(10);
    expect(b!.disagrees).toBe(4);
    expect(b!.seen).toBe(14);
    expect(b!.agrees - repAgrees).not.toBe(2);
    expect(b!.disagrees - repDisagrees).not.toBe(0);

    // Consensus recomputes metric over reportable groups, and uses totals for prob/probTest since unclustered residual is 2 (< k)
    const cons = safe.consensus.agree.find((c) => c.sid === 1);
    expect(cons).toBeDefined();
    expect(cons!.metric).toBeCloseTo((5 / 7) * (4 / 7));
    expect(cons!.prob).toBeCloseTo(11 / 16);
    expect(cons!.probTest).toBeCloseTo(propTest(10, 14));
    expect(cons!.minGroupProb).toBeCloseTo(4 / 7);

    // Without suppressed group: bridging still uses totals; consensus unchanged when unclustered residual >= k (residual = 4)
    const noSmall: any = { ...result, nParticipantsClustered: 10, groups: [result.groups[0], result.groups[1]] };
    const safe2 = privacySafeMathResult(noSmall);
    expect(safe2.bridging).toEqual({
      ...noSmall.bridging,
      statements: [{ ...noSmall.bridging.statements[0], seen: 14, agrees: 10, disagrees: 4 }],
    });
    expect(safe2.consensus).toEqual(noSmall.consensus);
  });

  it("G01-F3: unclustered residual 1..k-1 uses totals for consensus prob/probTest while residual >= k keeps clustered stats", () => {
    const buildVotes = (extra: { pid: string; sid: number; value: VoteValue }[]) => {
      const votes: VoteRow[] = [];
      const vote = (pid: string, sid: number, value: VoteValue) => votes.push({ pid, sid, value });
      for (let i = 0; i < 10; i++) {
        for (let s = 1; s <= 4; s++) vote(`a${i}`, s, 1);
        for (let s = 5; s <= 8; s++) vote(`a${i}`, s, -1);
        vote(`a${i}`, 9, 1);
        vote(`a${i}`, 10, 1);
      }
      for (let i = 0; i < 10; i++) {
        for (let s = 1; s <= 4; s++) vote(`b${i}`, s, -1);
        for (let s = 5; s <= 8; s++) vote(`b${i}`, s, 1);
        vote(`b${i}`, 9, 1);
        vote(`b${i}`, 10, 1);
      }
      for (const e of extra) vote(e.pid, e.sid, e.value);
      return votes;
    };
    const run = (extra: { pid: string; sid: number; value: VoteValue }[]) =>
      computeMath({
        conversationId: "g01f3conv",
        votes: buildVotes(extra),
        statementIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        computedAt: 1000,
      }).publicResult;

    const raw1 = run([{ pid: "u1", sid: 9, value: 1 }]);
    const safe1 = privacySafeMathResult(raw1);
    const total9 = raw1.statementStats.find((s) => s.sid === 9)!;
    const safe9 = safe1.consensus.agree.find((c) => c.sid === 9)!;
    expect(safe9.prob).toBeCloseTo((total9.agrees + 1) / (total9.seen + 2));
    expect(safe9.probTest).toBeCloseTo(propTest(total9.agrees, total9.seen));

    const safe10 = safe1.consensus.agree.find((c) => c.sid === 10)!;
    const raw10 = raw1.consensus.agree.find((c) => c.sid === 10)!;
    expect(safe10.prob).toBe(raw10.prob);

    const raw3 = run([
      { pid: "u1", sid: 9, value: 1 },
      { pid: "u2", sid: 9, value: -1 },
      { pid: "u3", sid: 9, value: 1 },
    ]);
    const safe3 = privacySafeMathResult(raw3);
    expect(safe3.consensus.agree.find((c) => c.sid === 9)!.prob).toBe(
      raw3.consensus.agree.find((c) => c.sid === 9)!.prob,
    );
  });

  it("當納入分群者低於 k-匿名下限時隱藏 pcaModel 以避免外洩少數人的平均值向量", () => {
    const baseModel = {
      sids: [1, 2],
      colMeans: [0.5, -0.5],
      comp1: [1, 0],
      comp2: [0, 1],
      groupCenters: [[0, 0]] as [number, number][],
    };
    const safeEnough = privacySafeMathResult({
      computedAt: 1,
      nParticipantsTotal: 5,
      nParticipantsClustered: MIN_GROUP_STATS_SIZE,
      nVotes: 6,
      nStatements: 2,
      inclusionThreshold: 2,
      k: 1,
      silhouette: null,
      points: [],
      groups: [],
      consensus: { agree: [], disagree: [] },
      statementStats: [],
      pcaModel: baseModel,
    });
    expect(safeEnough.pcaModel).toEqual(baseModel);

    const tooSmall = privacySafeMathResult({
      computedAt: 1,
      nParticipantsTotal: 2,
      nParticipantsClustered: MIN_GROUP_STATS_SIZE - 1,
      nVotes: 4,
      nStatements: 2,
      inclusionThreshold: 2,
      k: 1,
      silhouette: null,
      points: [],
      groups: [],
      consensus: { agree: [], disagree: [] },
      statementStats: [],
      pcaModel: baseModel,
    });
    expect(tooSmall.pcaModel).toBeUndefined();
  });

  it("diverseTensions 在 computeMath 預先排除未分群餘數 1..k-1 陳述，且 privacySafeMathResult 守住 coveredCount >= max(supportCount)", () => {
    const votes: VoteRow[] = [];
    const sids = [1, 2, 3, 4];
    for (let i = 0; i < 12; i++) {
      const pid = `c${i}`;
      const half = i < 6;
      votes.push(
        { pid, sid: 1, value: half ? 1 : -1 },
        { pid, sid: 2, value: half ? -1 : 1 },
        { pid, sid: 3, value: i % 2 === 0 ? 1 : -1 },
        { pid, sid: 4, value: 1 },
      );
    }
    votes.push({ pid: "unclustered-1", sid: 1, value: 1 });

    const { publicResult } = computeMath({
      conversationId: "pr13-diverse-residual-safe",
      votes,
      statementIds: sids,
      computedAt: 1000,
    });
    expect(publicResult.diverseTensions).not.toBeNull();
    expect(publicResult.diverseTensions!.stances.map((s) => s.sid)).not.toContain(1);

    const safeFromCompute = privacySafeMathResult(publicResult);
    expect(safeFromCompute.diverseTensions!.stances.map((s) => s.sid)).not.toContain(1);

    const strippedSafe = privacySafeMathResult({
      computedAt: 1,
      nParticipantsTotal: 415,
      nParticipantsClustered: 414,
      nVotes: 1000,
      nStatements: 3,
      inclusionThreshold: 1,
      k: 2,
      silhouette: 0.5,
      points: [],
      groups: [
        {
          id: 0, label: "A", size: 207, center: [1, 0], representative: [],
          statementStats: [
            { sid: 1, agrees: 120, disagrees: 50, passes: 0, seen: 170 },
            { sid: 2, agrees: 120, disagrees: 50, passes: 0, seen: 170 },
            { sid: 3, agrees: 20, disagrees: 120, passes: 0, seen: 140 },
          ],
        },
        {
          id: 1, label: "B", size: 207, center: [-1, 0], representative: [],
          statementStats: [
            { sid: 1, agrees: 110, disagrees: 62, passes: 0, seen: 172 },
            { sid: 2, agrees: 84, disagrees: 85, passes: 0, seen: 169 },
            { sid: 3, agrees: 20, disagrees: 178, passes: 0, seen: 198 },
          ],
        },
      ],
      consensus: { agree: [], disagree: [] },
      statementStats: [
        { sid: 1, agrees: 231, disagrees: 112, passes: 0, seen: 343 },
        { sid: 2, agrees: 204, disagrees: 135, passes: 0, seen: 339 },
        { sid: 3, agrees: 40, disagrees: 298, passes: 0, seen: 338 },
      ],
      diverseTensions: {
        method: "diverse-bjr-bipolar",
        targetK: 5,
        epsilon: 0.55,
        nParticipants: 414,
        minSeen: 20,
        coveredCount: 367,
        coverageRatio: 0.8865,
        minPairwiseDistance: 0.65,
        stances: [
          { sid: 1, direction: "agree", supportCount: 230, supportShare: 0.5556, newlyCovered: 230, seen: 342, agrees: 230, disagrees: 112, passes: 0 },
          { sid: 2, direction: "agree", supportCount: 204, supportShare: 0.4928, newlyCovered: 80, seen: 339, agrees: 204, disagrees: 135, passes: 0 },
          { sid: 3, direction: "disagree", supportCount: 143, supportShare: 0.3454, newlyCovered: 15, seen: 338, agrees: 195, disagrees: 143, passes: 0 },
        ],
      },
    });
    expect(strippedSafe.diverseTensions!.stances.map((s) => s.sid)).toEqual([2, 3]);
    expect(strippedSafe.diverseTensions!.coveredCount).toBe(204);
    expect(strippedSafe.diverseTensions!.coverageRatio).toBeCloseTo(204 / 414);
  });
});
