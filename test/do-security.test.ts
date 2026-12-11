import { DatabaseSync } from "node:sqlite";
import { describe, expect, it, vi } from "vitest";

vi.mock("cloudflare:workers", () => ({
  DurableObject: class MockDurableObject {
    ctx: any;
    env: any;
    constructor(ctx: any, env: any) {
      this.ctx = ctx;
      this.env = env;
    }
  },
}));

import { Conversation, type ConversationSettings } from "../src/conversation";
import { sha256Hex } from "../src/service";

class NodeSqliteAdapter {
  private db = new DatabaseSync(":memory:");

  exec(query: string, ...params: unknown[]) {
    const trimmed = query.trim();
    if (
      params.length === 0 &&
      (trimmed.includes(";\n") || trimmed.startsWith("CREATE TABLE") || trimmed.startsWith("CREATE INDEX"))
    ) {
      this.db.exec(trimmed);
      return { toArray: () => [], one: () => ({}) };
    }
    const stmt = this.db.prepare(query);
    if (/^\s*(SELECT|PRAGMA|WITH)\b/i.test(trimmed) || /\bRETURNING\b/i.test(trimmed)) {
      const rows = stmt.all(...(params as any[]));
      return {
        toArray: () => rows,
        one: () => rows[0],
      };
    }
    stmt.run(...(params as any[]));
    return { toArray: () => [], one: () => ({}) };
  }
}

function createDoHarness() {
  const alarms = new Map<string, number>();
  const ctx = {
    storage: {
      sql: new NodeSqliteAdapter(),
      transactionSync: <T>(fn: () => T) => fn(),
      getAlarm: async () => alarms.get("conv") ?? null,
      setAlarm: async (ts: number) => {
        alarms.set("conv", ts);
      },
      deleteAlarm: async () => {
        alarms.delete("conv");
      },
    },
  } as any;

  const registryStub = {
    registerConversation: vi.fn().mockResolvedValue(undefined),
    updateConversationListing: vi.fn().mockResolvedValue(undefined),
  };
  const env = {
    CONVERSATION: {
      getByName: vi.fn((name: string) => (name === "conversation-registry" ? registryStub : conv)),
    },
  } as unknown as Env;
  const conv = new Conversation(ctx, env);

  async function initPoll(
    id = "secpoll001",
    settingsOverrides: Partial<ConversationSettings> = {},
    seeds = ["Seed statement one", "Seed statement two", "Seed statement three"],
    now = Date.UTC(2026, 11, 9, 10, 0, 0),
  ) {
    const token = "a".repeat(32);
    const hash = await sha256Hex(token);
    const settings: ConversationSettings = {
      title: "Security Test Poll",
      description: "Testing DO invariants",
      autoApprove: true,
      allowSubmissions: true,
      openData: false,
      status: "open",
      ...settingsOverrides,
    };
    const res = await conv.initConversation(id, settings, seeds, hash, now);
    expect(res.ok).toBe(true);
    return { id, conv, token, hash };
  }

  return { conv, initPoll };
}

describe("DO Core Security Hardening", () => {
  it("L10-F3: initConversation, submitStatement, addSeedStatement, and updateSettings strip bidi/tag/invisible chars while keeping description line breaks", async () => {
    const { conv, initPoll } = createDoHarness();
    const now = Date.UTC(2026, 11, 9, 10, 0, 0);
    const { token } = await initPoll(
      "l10f3do001",
      {
        title: "Init\u202E\u061C\nTitle",
        description: "Desc1\u{E0001}\nDesc2\u180E",
      },
      ["Seed\u202E\u061C\nA"],
      now,
    );

    const info0 = await conv.publicInfo();
    expect(info0?.title).toBe("Init Title");
    expect(info0?.description).toBe("Desc1\nDesc2");

    const sub = await conv.submitStatement(
      "11111111-2222-3333-4444-555555555555",
      "Submitted\u202E\u200B\u{E0061}\u061C text",
      now + 1000,
    );
    expect(sub.ok).toBe(true);

    const added = await conv.addSeedStatement(token, "Host\u180E\u{E0100} seed", false, now + 2000);
    expect(added.ok).toBe(true);

    const list = await conv.publicStatements();
    expect(list?.statements.map((s) => s.text)).toEqual([
      "Seed A",
      "Submitted text",
      "Host seed",
    ]);

    const updated = await conv.updateSettings(
      token,
      {
        title: "New\u202E\u200B Title\u061C",
        description: "First\u061Ctag\u{E0061}\nSecond\u180E line\u202E",
      },
      false,
      now + 3000,
    );
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.settings.title).toBe("New Title");
    expect(updated.settings.description).toBe("Firsttag\nSecond line");

    const emptied = await conv.updateSettings(token, { title: "\u202E\u200B\u061C" }, false, now + 4000);
    expect(emptied.ok).toBe(false);
    expect((await conv.publicInfo())?.title).toBe("New Title");
  });

  it("L05-F2: rejecting an approved statement forces synchronous math recompute on next getResults", async () => {
    const { conv, initPoll } = createDoHarness();
    const t0 = Date.UTC(2026, 11, 9, 10, 0, 0);
    const { token } = await initPoll("l05f2poll1", {}, ["S1", "S2", "S3"], t0);

    const p1 = "11111111-2222-3333-4444-555555555555";
    for (const sid of [1, 2, 3]) {
      const v = await conv.castVote(p1, sid, 1, t0 + sid * 100);
      expect(v.ok).toBe(true);
    }

    const r1 = await conv.getResults(null, t0 + 500);
    expect(r1?.result.nStatements).toBe(3);

    const mod = await conv.moderateStatement(token, 2, "reject");
    expect(mod.ok).toBe(true);

    // Even 10ms later (well inside normal math throttle interval), approvedShrunk forces recompute
    const r2 = await conv.getResults(null, t0 + 510);
    expect(r2?.result.nStatements).toBe(2);
    expect(r2?.result.statementStats.map((s) => s.sid)).toEqual([1, 3]);
  });

  it("X03-F4: non-admin votes export excludes votes on rejected statements; admin export keeps all votes", async () => {
    const { conv, initPoll } = createDoHarness();
    const t0 = Date.UTC(2026, 11, 9, 10, 0, 0);
    const { token } = await initPoll("x03f4do001", { openData: true }, ["S1", "S2"], t0);

    const p1 = "11111111-2222-3333-4444-555555555555";
    expect((await conv.castVote(p1, 1, 1, t0 + 100)).ok).toBe(true);
    expect((await conv.castVote(p1, 2, -1, t0 + 200)).ok).toBe(true);

    expect((await conv.moderateStatement(token, 1, "reject")).ok).toBe(true);

    const sidSet = (csv: string | null) =>
      new Set((csv ?? "").trim().split("\n").slice(1).filter(Boolean).map((line) => line.split(",")[1]));

    expect(sidSet(await conv.exportVotesCsv(null))).toEqual(new Set(["2"]));
    expect(sidSet(await conv.exportVotesCsv(token))).toEqual(new Set(["1", "2"]));
  });
});
