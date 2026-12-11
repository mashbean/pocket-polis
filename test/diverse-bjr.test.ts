import { describe, expect, it } from "vitest";
import {
  DEFAULT_DIVERSE_TENSION_EPS,
  DEFAULT_DIVERSE_TENSION_K,
  diverseBjrTensions,
} from "../src/math/diverse-bjr";
import { buildMatrix } from "../src/math/matrix";
import { computeMath, privacySafeMathResult } from "../src/math/pipeline";
import { mulberry32 } from "../src/math/rng";
import type { VoteRow, VoteValue } from "../src/math/types";

describe("diverseBjrTensions (bipolar Stage-1 ε-deduped DiverseBJR)", () => {
  it("is deterministic and returns null below 4 clustered participants", () => {
    const votes: VoteRow[] = [];
    for (let i = 0; i < 12; i++) {
      const pid = `p${i}`;
      votes.push({ pid, sid: 1, value: i < 6 ? 1 : -1 });
      votes.push({ pid, sid: 2, value: i % 2 === 0 ? 1 : -1 });
    }
    const matrix = buildMatrix(votes, [1, 2], 1);
    const first = diverseBjrTensions(matrix);
    const second = diverseBjrTensions(matrix);
    expect(first).not.toBeNull();
    expect(first).toEqual(second);

    const tiny = buildMatrix(votes.filter((v) => ["p0", "p1", "p2"].includes(v.pid)), [1, 2], 1);
    expect(diverseBjrTensions(tiny)).toBeNull();
  });

  it("filters out high-consensus statements (< 15% minority opposition) and surfaces bipolar stances", () => {
    const votes: VoteRow[] = [];
    // 40 participants:
    // sid 1: consensus (38 agree, 2 disagree => 5% < 15%, must NOT be picked)
    // sid 2: contested A vs C (0..24 agree [25], 25..39 disagree [15])
    // sid 3: contested disagree bloc B (10..24 agree [15], 0..9 disagree [10], 25..39 pass)
    // sid 4: contested remaining bloc (25..39 agree [15], 0..24 disagree [25])
    for (let i = 0; i < 40; i++) {
      const pid = `p${i}`;
      votes.push({ pid, sid: 1, value: i < 38 ? 1 : -1 });
      votes.push({ pid, sid: 2, value: i < 25 ? 1 : -1 });
      votes.push({ pid, sid: 3, value: i < 10 ? -1 : i < 25 ? 1 : 0 });
      votes.push({ pid, sid: 4, value: i >= 25 ? 1 : -1 });
    }
    const matrix = buildMatrix(votes, [1, 2, 3, 4], 1);
    const res = diverseBjrTensions(matrix);
    expect(res).not.toBeNull();
    expect(res!.stances.some((s) => s.sid === 1)).toBe(false);
    expect(res!.stances.some((s) => s.direction === "agree")).toBe(true);
    expect(res!.stances.some((s) => s.direction === "disagree")).toBe(true);
    expect(res!.coveredCount).toBe(40);
    expect(res!.coverageRatio).toBe(1);
    expect(res!.epsilon).toBe(DEFAULT_DIVERSE_TENSION_EPS);
    expect(res!.targetK).toBeLessThanOrEqual(DEFAULT_DIVERSE_TENSION_K);
  });

  it("deduplicates near-identical ε-neighbors during Stage 1 and covers disjoint blocs", () => {
    const votes: VoteRow[] = [];
    // 100 participants in 4 blocs of 25:
    // sid 1 & sid 2: identical bloc 0 (0..24 agree) and minor overlap on 25..29 (Jaccard d <= 0.1)
    // sid 3: bloc 1 (25..49 agree)
    // sid 4: bloc 2 (50..74 agree)
    // sid 5: bloc 3 (75..99 agree)
    for (let i = 0; i < 100; i++) {
      const pid = `p${i}`;
      votes.push({ pid, sid: 1, value: i < 25 ? 1 : -1 });
      votes.push({ pid, sid: 2, value: i < 26 ? 1 : -1 });
      votes.push({ pid, sid: 3, value: i >= 25 && i < 50 ? 1 : -1 });
      votes.push({ pid, sid: 4, value: i >= 50 && i < 75 ? 1 : -1 });
      votes.push({ pid, sid: 5, value: i >= 75 ? 1 : -1 });
    }
    const matrix = buildMatrix(votes, [1, 2, 3, 4, 5], 1);
    const res = diverseBjrTensions(matrix, { targetK: 4, epsilon: 0.55 });
    expect(res).not.toBeNull();
    // Should pick one representative per bloc rather than both sid 1 agree and sid 2 agree
    const agreeSids = res!.stances.filter((s) => s.direction === "agree").map((s) => s.sid);
    expect(agreeSids.includes(1) && agreeSids.includes(2)).toBe(false);
    expect(res!.coveredCount).toBeGreaterThanOrEqual(99);
    if (res!.minPairwiseDistance !== null) {
      expect(res!.minPairwiseDistance).toBeGreaterThan(0.5);
    }
  });

  it("preserves BJR feasibility guard when blocking ε-neighbors would starve remaining budgets, and stops early on zero marginal gain", () => {
    const votes: VoteRow[] = [];
    // 20 participants: all candidates closely overlap (distance <= 0.4), so feasibility guard prevents locking all out,
    // and once all reachable voters are covered, zero-gain Stage 2 candidates stop early before k=5.
    for (let i = 0; i < 20; i++) {
      const pid = `p${i}`;
      votes.push({ pid, sid: 1, value: i < 12 ? 1 : -1 });
      votes.push({ pid, sid: 2, value: i < 11 ? 1 : -1 });
      votes.push({ pid, sid: 3, value: i < 12 ? 1 : -1 });
    }
    const matrix = buildMatrix(votes, [1, 2, 3], 1);
    const res = diverseBjrTensions(matrix, { targetK: 5, epsilon: 0.55 });
    expect(res).not.toBeNull();
    expect(res!.coveredCount).toBe(20);
    // Stops early once all 20 participants are covered (every remaining stance adds 0 new coverage)
    expect(res!.stances.length).toBeLessThan(5);
    for (let idx = 0; idx < res!.stances.length; idx++) {
      // Every selected stance after slot 0 must contribute or meet BJR budget
      expect(res!.stances[idx]!.supportCount).toBeGreaterThanOrEqual(3);
    }
  });

  it("handles a unimodal high-consensus deliberation cleanly via non-consensus tension slicing", () => {
    const rng = mulberry32(42);
    const votes: VoteRow[] = [];
    const sids = Array.from({ length: 20 }, (_, i) => i + 1);
    for (let i = 0; i < 120; i++) {
      const pid = `u${i}`;
      for (const sid of sids) {
        let val: VoteValue = 1;
        if (sid <= 14) {
          // 14 consensus statements (~93% agree, strictly < 15% opposition)
          val = (i + sid) % 15 !== 0 ? 1 : -1;
        } else if (sid === 15) {
          // orthogonal split 1: lottery
          val = i % 3 !== 0 ? 1 : -1;
        } else if (sid === 16) {
          // orthogonal split 2: equal per-person vs country seats
          val = i % 2 === 0 ? 1 : -1;
        } else if (sid === 17) {
          // orthogonal split 3: in-person vs online
          val = (i >> 1) % 3 !== 0 ? 1 : -1;
        } else if (sid === 18) {
          val = i >= 60 ? 1 : -1;
        } else if (sid === 19) {
          val = i < 40 || i >= 80 ? 1 : -1;
        } else {
          val = rng() < 0.6 ? 1 : -1;
        }
        votes.push({ pid, sid, value: val });
      }
    }
    const out = computeMath({
      conversationId: "unimodal-webinar",
      votes,
      statementIds: sids,
      computedAt: 1700000000,
    });
    const safe = privacySafeMathResult(out.publicResult);
    expect(safe.diverseTensions).not.toBeNull();
    expect(safe.diverseTensions!.stances.every((s) => s.sid >= 15)).toBe(true);
    expect(safe.diverseTensions!.coverageRatio).toBeGreaterThanOrEqual(0.85);
    expect(safe.diverseTensions!.stances.length).toBeLessThanOrEqual(DEFAULT_DIVERSE_TENSION_K);
  });

  it("enforces k=3 privacy redaction in privacySafeMathResult", () => {
    const votes: VoteRow[] = [];
    for (let i = 0; i < 12; i++) {
      const pid = `p${i}`;
      votes.push({ pid, sid: 1, value: i < 8 ? 1 : -1 });
      votes.push({ pid, sid: 2, value: i < 6 ? 1 : -1 });
    }
    const out = computeMath({ conversationId: "priv", votes, statementIds: [1, 2], computedAt: 1 });
    expect(out.publicResult.diverseTensions).not.toBeNull();

    // Redact when nParticipantsClustered < k
    const tooFewClustered = privacySafeMathResult({
      ...out.publicResult,
      nParticipantsClustered: 2,
    });
    expect(tooFewClustered.diverseTensions).toBeNull();

    // Redact when any stance has supportCount < k or seen < k
    const withSmallStance = privacySafeMathResult({
      ...out.publicResult,
      diverseTensions: {
        ...out.publicResult.diverseTensions!,
        stances: [
          ...out.publicResult.diverseTensions!.stances,
          {
            sid: 99,
            direction: "disagree",
            supportCount: 2,
            supportShare: 0.16,
            newlyCovered: 2,
            seen: 10,
            agrees: 8,
            disagrees: 2,
            passes: 0,
          },
        ],
      },
    });
    expect(withSmallStance.diverseTensions).toBeNull();
  });

  it("computes 10,000 participants x 30 statements in < 500ms with compact payload (< 2 KB)", () => {
    const rng = mulberry32(999);
    const votes: VoteRow[] = [];
    const sids = Array.from({ length: 30 }, (_, j) => j + 1);
    for (let i = 0; i < 10_000; i++) {
      const pid = `p${i}`;
      for (let j = 0; j < 30; j++) {
        const threshold = j < 10 ? 0.92 : 0.4 + ((j % 5) * 0.1);
        const val: VoteValue = rng() < threshold ? 1 : -1;
        votes.push({ pid, sid: j + 1, value: val });
      }
    }
    const matrix = buildMatrix(votes, sids, 1);
    const t0 = performance.now();
    const res = diverseBjrTensions(matrix);
    const elapsedMs = performance.now() - t0;
    const jsonBytes = new TextEncoder().encode(JSON.stringify(res)).byteLength;
    expect(res).not.toBeNull();
    expect(res!.stances.length).toBeGreaterThan(0);
    expect(res!.stances.length).toBeLessThanOrEqual(5);
    expect(elapsedMs).toBeLessThan(500);
    expect(jsonBytes).toBeLessThan(2048);
  });

  it("G01-F2 Stage-2 fallback requires population-relative support but keeps small-conversation fallbacks", () => {
    // 5,000 honest participants all agree on sid 1-30; 20 attackers split 10/10 on sid 31
    // (support share 0.2%) with sid 1-6 agree filler so all 20 are clustered.
    const votes: VoteRow[] = [];
    for (let i = 0; i < 5_000; i++) {
      for (let sid = 1; sid <= 30; sid++) votes.push({ pid: `h${i}`, sid, value: 1 });
    }
    for (let i = 0; i < 20; i++) {
      votes.push({ pid: `atk${i}`, sid: 31, value: i < 10 ? 1 : -1 });
      for (let sid = 1; sid <= 6; sid++) votes.push({ pid: `atk${i}`, sid, value: 1 });
    }
    const large = computeMath({
      conversationId: "g01-f2-diverse-floor",
      votes,
      statementIds: Array.from({ length: 31 }, (_, j) => j + 1),
      computedAt: 1000,
    });
    expect(large.publicResult.nParticipantsClustered).toBe(5_020);
    const largeSids = (large.publicResult.diverseTensions?.stances ?? []).map((s) => s.sid);
    expect(largeSids).not.toContain(31);

    // Small conversation: sid 1 is split 3 agree / 3 disagree, sid 2-8 are shared filler.
    const smallVotes: VoteRow[] = [];
    for (let i = 0; i < 30; i++) {
      const pid = `s${i}`;
      if (i < 3) smallVotes.push({ pid, sid: 1, value: 1 });
      else if (i < 6) smallVotes.push({ pid, sid: 1, value: -1 });
      for (let sid = 2; sid <= 8; sid++) smallVotes.push({ pid, sid, value: 1 });
    }
    const small = computeMath({
      conversationId: "g01-f2-small-fallback",
      votes: smallVotes,
      statementIds: Array.from({ length: 8 }, (_, j) => j + 1),
      computedAt: 1000,
    });
    const smallStances = small.publicResult.diverseTensions?.stances ?? [];
    expect(smallStances.some((s) => s.sid === 1 && s.supportCount >= 3)).toBe(true);
  });

  it("respects allowedSids whitelist and soft-deduplicates opposite poles of the same statement when alternatives exist", () => {
    const votes: VoteRow[] = [];
    for (let i = 0; i < 100; i++) {
      const pid = `p${i}`;
      votes.push({ pid, sid: 10, value: i < 50 ? 1 : -1 });
      votes.push({ pid, sid: 11, value: i < 35 ? 1 : -1 });
      votes.push({ pid, sid: 12, value: i >= 35 && i < 65 ? 1 : -1 });
      votes.push({ pid, sid: 13, value: i >= 65 && i < 85 ? 1 : -1 });
      votes.push({ pid, sid: 14, value: i >= 85 ? 1 : -1 });
    }
    const matrix = buildMatrix(votes, [10, 11, 12, 13, 14], 1);
    const allowed = new Set([11, 12, 13, 14]);
    const filtered = diverseBjrTensions(matrix, { targetK: 4, allowedSids: allowed });
    expect(filtered).not.toBeNull();
    expect(filtered!.stances.every((s) => allowed.has(s.sid))).toBe(true);

    const softDeduped = diverseBjrTensions(matrix, { targetK: 4 });
    expect(softDeduped).not.toBeNull();
    const sids = softDeduped!.stances.map((s) => s.sid);
    expect(new Set(sids).size).toBe(sids.length);
  });
});
