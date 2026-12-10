import { api, conversationIdFromPath, getPid, show } from "./common.js";
import { applyI18n, lang, mountLangSwitch, t } from "./i18n.js";
import { createOpinionMapController, projectLocalParticipant } from "./opinion-map.js";

applyI18n();
mountLangSwitch(document.getElementById("lang-switch"));

const convId = conversationIdFromPath();
const pid = convId ? getPid(convId) : null;
const votesStorageKey = convId ? `polis-serverless:votes:${convId}` : null;

const titleNode = document.getElementById("conv-title");
const descNode = document.getElementById("conv-description");
const loadError = document.getElementById("load-error");
const voteSection = document.getElementById("vote-section");
const doneSection = document.getElementById("done-section");
const submitSection = document.getElementById("submit-section");
const statementText = document.getElementById("statement-text");
const progressFill = document.getElementById("progress-fill");
const progressText = document.getElementById("progress-text");
const submitMessage = document.getElementById("submit-message");
const liveMapSection = document.getElementById("live-map-section");
const liveMapReportLink = document.getElementById("live-map-report-link");

const VALID_VOTE_VALUES = new Set([-1, 0, 1]);

function sanitizeLocalVotes(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const cleaned = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!/^[1-9]\d*$/.test(k)) continue;
    if (!VALID_VOTE_VALUES.has(v)) continue;
    cleaned[k] = v;
  }
  return cleaned;
}

function readLocalVotes(key) {
  if (!key) return {};
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const cleaned = sanitizeLocalVotes(parsed);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed) ||
      Object.keys(cleaned).length !== Object.keys(parsed).length
    ) {
      writeLocalVotes(key, cleaned);
    }
    return cleaned;
  } catch {
    writeLocalVotes(key, {});
    return {};
  }
}

function writeLocalVotes(key, value) {
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

const localVotes = readLocalVotes(votesStorageKey);
let liveStatementMap = new Map();
let currentLiveSynthesis = null;
let liveMapRefreshTimer = null;
let lastLiveMapFetchAt = 0;

const liveMap = createOpinionMapController({
  mapContainer: document.getElementById("live-map-container"),
  legendContainer: document.getElementById("live-map-legend"),
  inspectorContainer: document.getElementById("live-map-inspector"),
  statusNode: document.getElementById("live-you-status"),
  downsampledNote: document.getElementById("live-map-downsampled-note"),
  getStatementsMap: () => liveStatementMap,
});

window.matchMedia?.("(prefers-color-scheme: dark)")?.addEventListener?.("change", () => {
  liveMap.rerenderTheme();
});

let current = null;
let busy = false;

function fail(message) {
  titleNode.textContent = t("p.loadFail");
  loadError.textContent = message;
  show(loadError, true);
}

function isOlderReadySynthesis(candidate, current) {
  return Boolean(
    candidate &&
      candidate.status === "ready" &&
      current &&
      current.status === "ready" &&
      Number.isFinite(candidate.generatedAt) &&
      Number.isFinite(current.generatedAt) &&
      candidate.generatedAt < current.generatedAt,
  );
}

async function refreshLiveMap() {
  if (!convId || !liveMapSection) return;
  lastLiveMapFetchAt = Date.now();
  const fetchOptions = { cache: "no-store" };
  const [resultsRes, statementsRes, synthesisRes] = await Promise.allSettled([
    api(`/api/conversations/${convId}/results`, fetchOptions),
    api(`/api/conversations/${convId}/statements-public`, fetchOptions),
    api(`/api/conversations/${convId}/synthesis?lang=${encodeURIComponent(lang)}`, fetchOptions),
  ]);
  if (statementsRes.status === "fulfilled" && Array.isArray(statementsRes.value?.statements)) {
    liveStatementMap = new Map(statementsRes.value.statements.map((s) => [s.sid, s]));
  }
  if (resultsRes.status === "fulfilled" && resultsRes.value?.result) {
    const { result, you: serverYou } = resultsRes.value;
    const projectedYou =
      projectLocalParticipant(localVotes, result.pcaModel, 1, result.inclusionThreshold) ||
      serverYou ||
      null;
    show(liveMapSection, true);
    liveMap.setData(result, projectedYou);
  }
  if (synthesisRes.status === "fulfilled" && synthesisRes.value) {
    if (!isOlderReadySynthesis(synthesisRes.value, currentLiveSynthesis)) {
      currentLiveSynthesis = synthesisRes.value;
      liveMap.setSynthesis(synthesisRes.value);
    }
  }
}

function scheduleLiveMapRefresh() {
  if (liveMapRefreshTimer) return;
  const elapsed = Date.now() - lastLiveMapFetchAt;
  const delay = Math.max(5000, 15000 - elapsed);
  liveMapRefreshTimer = setTimeout(() => {
    liveMapRefreshTimer = null;
    if (!document.hidden) refreshLiveMap().catch(() => {});
  }, delay);
}

async function loadInfo() {
  const info = await api(`/api/conversations/${convId}`, { cache: "no-store" });
  titleNode.textContent = info.title;
  descNode.textContent = info.description;
  document.title = `${info.title} — Pocket Polis`;
  if (info.altUrl) {
    document.getElementById("alt-link").href = info.altUrl;
    show(document.getElementById("alt-banner"), true);
  }
  const reportUrl = `/r/${convId}`;
  document.getElementById("report-link").href = reportUrl;
  document.getElementById("footer-report").href = reportUrl;
  if (liveMapReportLink) liveMapReportLink.href = reportUrl;
  if (info.status !== "open") {
    show(document.getElementById("closed-note"), true);
    return { open: false, info };
  }
  show(submitSection, info.allowSubmissions);
  return { open: true, info };
}

function renderProgress(progress) {
  const percent = progress.total > 0 ? Math.round((progress.voted / progress.total) * 100) : 0;
  progressFill.style.width = `${percent}%`;
  progressText.textContent = t("p.progress", { voted: progress.voted, total: progress.total });
}

async function loadNext() {
  const data = await api(`/api/conversations/${convId}/next?pid=${pid}`);
  showNext(data.statement, data.progress);
}

function showNext(statement, progress) {
  renderProgress(progress);
  if (statement) {
    current = statement;
    statementText.textContent = statement.text;
    show(voteSection, true);
    show(doneSection, false);
  } else {
    current = null;
    show(voteSection, false);
    show(doneSection, true);
  }
}

document.querySelector(".vote-buttons").addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-vote]");
  if (!button || !current || busy) return;
  busy = true;
  const votedSid = current.sid;
  const voteVal = Number(button.dataset.vote);
  if (!VALID_VOTE_VALUES.has(voteVal)) {
    busy = false;
    return;
  }
  try {
    localVotes[String(votedSid)] = voteVal;
    writeLocalVotes(votesStorageKey, localVotes);
    liveMap.updateYou(localVotes);
    const result = await api(`/api/conversations/${convId}/votes`, {
      method: "POST",
      body: { pid, sid: votedSid, value: voteVal },
    });
    // 投票回應直接帶下一句，省一次請求
    if (result.next !== undefined) showNext(result.next, result.progress);
    else await loadNext();
    scheduleLiveMapRefresh();
  } catch (error) {
    fail(t("p.voteFail", { msg: error.message }));
  } finally {
    busy = false;
  }
});

document.getElementById("check-again").addEventListener("click", () => loadNext().catch((e) => fail(e.message)));

document.getElementById("submit-statement").addEventListener("click", async () => {
  const textarea = document.getElementById("new-statement");
  const text = textarea.value.trim();
  if (!text || busy) return;
  busy = true;
  try {
    const result = await api(`/api/conversations/${convId}/statements`, {
      method: "POST",
      body: { pid, text },
    });
    textarea.value = "";
    submitMessage.textContent = result.status === "approved" ? t("p.submitApproved") : t("p.submitPending");
    show(submitMessage, true);
    if (result.status === "approved") {
      await loadNext();
      refreshLiveMap().catch(() => {});
    }
  } catch (error) {
    submitMessage.textContent = t("p.submitFail", { msg: error.message });
    show(submitMessage, true);
  } finally {
    busy = false;
  }
});

(async () => {
  if (!convId) return fail(t("app.badUrl"));
  try {
    const { open } = await loadInfo();
    refreshLiveMap().catch(() => {});
    if (open) await loadNext();
    else {
      show(voteSection, false);
      show(doneSection, true);
    }
  } catch (error) {
    fail(error.message);
  }
})();
