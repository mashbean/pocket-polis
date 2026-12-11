import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

import worker, { _internal } from "../src/index";
import { sanitizeStatementInput } from "../src/cache";
import { canonicalizeClientIp, createConversationFromInput, sha256Hex } from "../src/service";

const VALID_CID = "abc1234567";
const VALID_PID = "11111111-2222-3333-4444-555555555555";

function makeExecCtx(): ExecutionContext {
  return {
    waitUntil: (p: Promise<unknown>) => {
      void p;
    },
    passThroughOnException: () => {},
  } as unknown as ExecutionContext;
}

describe("Edge HTTP & MCP Security Hardening", () => {
  beforeEach(() => {
    _internal.resetEdgeSecurityState();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("X02-F4: canonicalizeClientIp maps IPv6 to /64 prefix and IPv4-mapped addresses to IPv4", () => {
    expect(canonicalizeClientIp("2001:db8:85a3:8d3:1319:8a2e:370:7348")).toBe("2001:db8:85a3:8d3::/64");
    expect(canonicalizeClientIp("2001:0DB8:85a3:08d3:0000:0000:0000:0001")).toBe("2001:db8:85a3:8d3::/64");
    expect(canonicalizeClientIp("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(canonicalizeClientIp("::1")).toBe("0:0:0:0::/64");
    expect(canonicalizeClientIp("::ffff:192.0.2.1")).toBe("192.0.2.1");
    expect(canonicalizeClientIp("192.0.2.1")).toBe("192.0.2.1");
    expect(canonicalizeClientIp("  not-an-ip  ")).toBe("not-an-ip");
    expect(canonicalizeClientIp("fe80::1%eth0")).toBe("fe80::1%eth0");
  });

  it("L01-F1: ?pid= only bypasses edge cache for valid UUIDs on /results and /next", async () => {
    const cacheMatch = vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify({ cached: true }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    const cachePut = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("caches", { default: { match: cacheMatch, put: cachePut } });
    const stub = {
      isConversation: vi.fn().mockResolvedValue(true),
      publicInfo: vi.fn(),
      getResults: vi.fn().mockResolvedValue({ result: { nParticipantsTotal: 0 } }),
    };
    const env = {
      CONVERSATION: { getByName: vi.fn().mockReturnValue(stub) },
      ASSETS: { fetch: vi.fn() },
    } as unknown as Env;

    const cachedUrls = [
      `https://example.test/c/${VALID_CID}?pid=junk`,
      `https://example.test/c/${VALID_CID}?pid=${VALID_PID}`,
      `https://example.test/api/conversations/${VALID_CID}?pid=${VALID_PID}`,
      `https://example.test/api/conversations/${VALID_CID}/results?pid=junk`,
    ];
    for (const url of cachedUrls) {
      cacheMatch.mockClear();
      const res = await worker.fetch(new Request(url), env, makeExecCtx());
      expect(await res.json()).toEqual({ cached: true });
      expect(cacheMatch).toHaveBeenCalledTimes(1);
    }
    expect(stub.publicInfo).not.toHaveBeenCalled();
    expect(stub.getResults).not.toHaveBeenCalled();

    // Valid ?pid= on /results bypasses edge cache and hits DO
    cacheMatch.mockClear();
    const pidRes = await worker.fetch(
      new Request(`https://example.test/api/conversations/${VALID_CID}/results?pid=${VALID_PID}`),
      env,
      makeExecCtx(),
    );
    expect(pidRes.status).toBe(200);
    expect(cacheMatch).not.toHaveBeenCalled();
    expect(stub.getResults).toHaveBeenCalledTimes(1);
  });

  it("X02-F7: GET /results with pid is rate-limited at 60/min per IPv6 /64 before DO call; anonymous stays unlimited", async () => {
    const getResults = vi.fn().mockResolvedValue({ result: { nParticipantsTotal: 10 } });
    const env = {
      CONVERSATION: {
        getByName: vi.fn().mockReturnValue({
          isConversation: vi.fn().mockResolvedValue(true),
          getResults,
        }),
      },
    } as unknown as Env;

    for (let i = 0; i < 60; i++) {
      const res = await worker.fetch(
        new Request(`https://example.test/api/conversations/${VALID_CID}/results?pid=${VALID_PID}`, {
          headers: { "CF-Connecting-IP": `2001:db8:abcd:0001::${(i + 1).toString(16)}` },
        }),
        env,
        makeExecCtx(),
      );
      expect(res.status).toBe(200);
    }
    expect(getResults).toHaveBeenCalledTimes(60);

    // 61st request from another host in the same /64 is throttled before DO call
    const limited = await worker.fetch(
      new Request(`https://example.test/api/conversations/${VALID_CID}/results?pid=${VALID_PID}`, {
        headers: { "CF-Connecting-IP": "2001:db8:abcd:0001:ffff::99" },
      }),
      env,
      makeExecCtx(),
    );
    expect(limited.status).toBe(429);
    expect(((await limited.json()) as any).code).toBe("rate_limited");
    expect(getResults).toHaveBeenCalledTimes(60);

    // Anonymous /results on the same IP is unaffected
    const anon = await worker.fetch(
      new Request(`https://example.test/api/conversations/${VALID_CID}/results`, {
        headers: { "CF-Connecting-IP": "2001:db8:abcd:0001:ffff::99" },
      }),
      env,
      makeExecCtx(),
    );
    expect(anon.status).toBe(200);
    expect(getResults).toHaveBeenCalledTimes(61);
  });

  it("X02-F6: GET /export/* routes share a 12/min per-IP limit across /64 before DO call", async () => {
    const exportCommentsCsv = vi.fn().mockResolvedValue("a,b\n");
    const exportVotesCsv = vi.fn().mockResolvedValue("pid,sid,value\n");
    const stub = {
      isConversation: vi.fn().mockResolvedValue(true),
      exportCommentsCsv,
      exportVotesCsv,
    };
    const env = { CONVERSATION: { getByName: vi.fn().mockReturnValue(stub) } } as unknown as Env;

    for (let i = 0; i < 12; i++) {
      const res = await worker.fetch(
        new Request(`https://example.test/api/conversations/${VALID_CID}/export/comments.csv`, {
          headers: { "CF-Connecting-IP": "198.51.100.12" },
        }),
        env,
        makeExecCtx(),
      );
      expect(res.status).toBe(200);
    }
    expect(exportCommentsCsv).toHaveBeenCalledTimes(12);

    const limitedComments = await worker.fetch(
      new Request(`https://example.test/api/conversations/${VALID_CID}/export/comments.csv`, {
        headers: { "CF-Connecting-IP": "::ffff:198.51.100.12" },
      }),
      env,
      makeExecCtx(),
    );
    expect(limitedComments.status).toBe(429);

    const limitedVotes = await worker.fetch(
      new Request(`https://example.test/api/conversations/${VALID_CID}/export/votes.csv`, {
        headers: { "CF-Connecting-IP": "198.51.100.12" },
      }),
      env,
      makeExecCtx(),
    );
    expect(limitedVotes.status).toBe(429);
    expect(exportVotesCsv).not.toHaveBeenCalled();

    const otherIp = await worker.fetch(
      new Request(`https://example.test/api/conversations/${VALID_CID}/export/comments.csv`, {
        headers: { "CF-Connecting-IP": "198.51.100.13" },
      }),
      env,
      makeExecCtx(),
    );
    expect(otherIp.status).toBe(200);
    expect(exportCommentsCsv).toHaveBeenCalledTimes(13);
  });

  it("X02-F5: POST /mcp enforces batch bounds and 120 msgs/min per IP with valid MCP_ADMIN_TOKEN exemption", async () => {
    const env = { MCP_ADMIN_TOKEN: "mcp-admin-secret-for-test" } as unknown as Env;
    const post = (body: string, extraHeaders: Record<string, string> = {}) =>
      worker.fetch(
        new Request("https://example.test/mcp", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
            "CF-Connecting-IP": "203.0.113.7",
            ...extraHeaders,
          },
          body,
        }),
        env,
        makeExecCtx(),
      );

    expect((await post("[]")).status).toBe(400);
    expect(
      (
        await post(
          JSON.stringify(Array.from({ length: 21 }, (_, i) => ({ jsonrpc: "2.0", id: i + 1, method: "tools/list" }))),
        )
      ).status,
    ).toBe(400);

    const batchOf10 = (offset: number) =>
      JSON.stringify(
        Array.from({ length: 10 }, (_, i) => ({ jsonrpc: "2.0", id: offset + i + 1, method: "tools/list" })),
      );
    const single = JSON.stringify({ jsonrpc: "2.0", id: 999, method: "tools/list" });

    for (let b = 0; b < 12; b++) {
      const res = await post(batchOf10(b * 10));
      expect(res.status).toBe(200);
      await res.text();
    }

    const limited = await post(single);
    expect(limited.status).toBe(429);
    const retryAfter = Number(limited.headers.get("Retry-After"));
    expect(Number.isFinite(retryAfter) && retryAfter > 0).toBe(true);

    // Invalid bearer token is NOT exempt
    expect((await post(single, { Authorization: "Bearer wrong" })).status).toBe(429);
    // Valid global admin bearer token IS exempt
    const adminRes = await post(single, { Authorization: "Bearer mcp-admin-secret-for-test" });
    expect(adminRes.status).toBe(200);
    await adminRes.text();

    // Another IP still succeeds
    const otherIp = await post(single, { "CF-Connecting-IP": "203.0.113.8" });
    expect(otherIp.status).toBe(200);
    await otherIp.text();
  });

  it("L10-F3: sanitizeStatementInput & createConversationFromInput preserve line breaks only in description and strip bidi/tag/control chars", async () => {
    expect(sanitizeStatementInput("Hi\u202E\u200B\u061C\u180E\u{E0001}\u{E0100}\nNext")).toBe("Hi Next");
    expect(
      sanitizeStatementInput("Line1\u202E\nLine2\u061C", { preserveLineBreaks: true }),
    ).toBe("Line1\nLine2");

    const initConversation = vi.fn().mockResolvedValue({ ok: true });
    const reserveCreation = vi.fn().mockResolvedValue({ ok: true });
    const env = {
      CONVERSATION: {
        getByName: vi.fn((name: string) =>
          name === "creation-limiter" ? { reserveCreation } : { initConversation },
        ),
      },
    } as unknown as Env;

    const res = await createConversationFromInput(env, {
      title: "Title\u202E\u061C\nHere",
      description: "First\u202Eline\u200B\nSecond\u{E0061} line",
      seedStatements: ["Seed\u202E\u180E\nOne"],
      autoApprove: true,
      allowSubmissions: true,
      openData: false,
      adminTokenHash: await sha256Hex("tok"),
      conversationId: VALID_CID,
    });
    expect(res.ok).toBe(true);
    const settings = initConversation.mock.calls[0]![1] as { title: string; description: string };
    const seeds = initConversation.mock.calls[0]![2] as string[];
    expect(settings.title).toBe("Title Here");
    expect(settings.description).toBe("Firstline\nSecond line");
    expect(seeds).toEqual(["Seed One"]);
  });
});
