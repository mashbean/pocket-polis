import { api, conversationIdFromPath, el, groupColor, show, statementRowAttrs } from "./common.js";
import { applyI18n, lang, mountLangSwitch, t } from "./i18n.js";
import { createOpinionMapController } from "./opinion-map.js";

applyI18n();
mountLangSwitch(document.getElementById("lang-switch"));

if (lang === "en") {
  const methodLink = document.getElementById("method-link");
  if (methodLink) methodLink.href = "/en/guide#how-it-works";
}

const convId = conversationIdFromPath();

let statementIndex = new Map();
let currentMathResult = null;
let currentSynthesis = null;
let activeThemeFilter = null;
let infoLoaded = false;
let presentMode = false;
let presentStage = "map";
let presentTheme = "light";
let tensionPage = 0;
let spotlightSid = null;
const openTies = new Set();
let convTitleText = "";
const PRESENT_STAGES = ["map", "tensions", "bridging", "summary", "all"];

function formatNumber(value) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return String(value ?? 0);
  try {
    return num.toLocaleString(lang === "en" ? "en-US" : "zh-TW");
  } catch {
    return String(num);
  }
}

function tf(key, fallbackZh, fallbackEn, vars = {}) {
  const val = t(key, vars);
  if (val !== key) return val;
  let out = lang === "en" ? fallbackEn : fallbackZh;
  for (const [k, v] of Object.entries(vars)) {
    const replacement = String(v);
    out = out.replaceAll(`{${k}}`, () => replacement);
  }
  return out;
}

const reportMap = createOpinionMapController({
  mapContainer: document.getElementById("map-container"),
  legendContainer: document.getElementById("legend"),
  inspectorContainer: document.getElementById("map-inspector"),
  downsampledNote: document.getElementById("map-downsampled-note"),
  getStatementsMap: () => statementIndex,
  onCitationClick: (sid) => focusStatement(sid),
  onSelectChange: () => {
    if (presentMode) updatePresentHud();
  },
  canvasClass: "map-canvas",
});

function setPresentMode(enabled, options = {}) {
  presentMode = Boolean(enabled);
  document.body.classList.toggle("present-mode", presentMode);
  const hud = document.getElementById("present-hud");
  if (hud) show(hud, presentMode);
  const btn = document.getElementById("present-mode-toggle");
  if (btn) {
    btn.setAttribute("aria-pressed", String(presentMode));
    btn.textContent = presentMode
      ? tf("r.exitPresentMode", "退出簡報模式", "Exit present mode")
      : tf("r.presentMode", "簡報模式", "Present mode");
  }
  if (presentMode) {
    const requestedStage = options.stage || presentStage;
    presentStage = PRESENT_STAGES.includes(requestedStage) ? requestedStage : "map";
    document.body.dataset.presentStage = presentStage;
    document.body.dataset.presentTheme = presentTheme;
    if (presentStage === "tensions" || presentStage === "bridging") {
      const deep = document.getElementById("deep-analysis");
      if (deep) deep.open = true;
    }
  } else {
    closeSpotlight();
    delete document.body.dataset.presentStage;
    delete document.body.dataset.presentTheme;
  }
  if (currentSynthesis?.tensions) {
    renderTensions(currentSynthesis.tensions);
  }
  if (currentMathResult) {
    renderBridging(currentMathResult);
    renderDiverseTensions(currentMathResult);
  }
  updatePresentHud();
  if (currentMathResult) {
    reportMap.rerenderTheme();
  }
}

window.matchMedia?.("(prefers-color-scheme: dark)")?.addEventListener?.("change", () => {
  reportMap.rerenderTheme();
});

function fail(message) {
  const box = document.getElementById("load-error");
  box.textContent = message;
  show(box, true);
  show(document.getElementById("stats-row"), false);
  show(document.getElementById("map-container"), false);
}

function renderStats(result) {
  const row = document.getElementById("stats-row");
  row.replaceChildren();
  const items = [
    { label: t("r.participants"), value: formatNumber(result.nParticipantsTotal) },
    { label: t("r.votes"), value: formatNumber(result.nVotes) },
    { label: t("r.statements"), value: formatNumber(result.nStatements) },
    { label: t("r.groups"), value: formatNumber(result.k) },
  ];
  for (const item of items) {
    row.append(
      el("div", { class: "stat" }, [
        el("div", { class: "value", text: String(item.value) }),
        el("div", { class: "label", text: item.label }),
      ]),
    );
  }
}

function renderMap(result) {
  reportMap.setData(result, null);
}

function smoothOrAutoScroll(target, options = { block: "center" }) {
  if (!target) return;
  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  target.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth", ...options });
}

function focusStatement(sid) {
  if (presentMode) {
    openSpotlight(sid);
    return;
  }
  if (activeThemeFilter !== null) {
    activeThemeFilter = null;
    renderThemes(currentSynthesis?.themes || []);
    renderStatements(currentMathResult);
  }
  const target = document.getElementById(`stmt-${sid}`);
  if (target) {
    smoothOrAutoScroll(target, { block: "center" });
    target.classList.add("highlight-target");
    target.focus();
    setTimeout(() => target.classList.remove("highlight-target"), 2400);
  }
}

function citationButton(sid) {
  const btn = el("button", {
    type: "button",
    class: "sid-chip",
    text: `#${sid}`,
    "aria-label": `${t("r.evidenceQuote")} #${sid}`,
  });
  btn.addEventListener("click", () => focusStatement(sid));
  return btn;
}

function percent(x) {
  return `${Math.round(x * 100)}%`;
}

// ---- AI 審議綜整渲染 ----
let pendingPollTimer = null;
let pollIntervalMs = 2000;

function isPendingOrRefreshing(res) {
  return Boolean(res && (res.status === "pending" || res.refreshPending === true));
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

/**
 * 套用新的綜整結果：先把主題篩選對齊新主題集（主題若已不存在就清除），
 * 再渲染綜整區與陳述列表，讓主題卡片與篩選後的列表永遠出自同一份綜整。
 */
function applySynthesis(res, mathResult) {
  currentSynthesis = res;
  const themes = res && Array.isArray(res.themes) ? res.themes : null;
  if (activeThemeFilter !== null && !(themes && themes.some((th) => th.id === activeThemeFilter))) {
    activeThemeFilter = null;
  }
  renderAiOverview(res, mathResult);
  renderStatements(mathResult);
}

function schedulePendingPoll() {
  if (pendingPollTimer) return;
  pendingPollTimer = setTimeout(async () => {
    pendingPollTimer = null;
    if (document.hidden) return;
    try {
      const res = await api(`/api/conversations/${convId}/synthesis?lang=${encodeURIComponent(lang)}`, {
        cache: "no-store",
      });
      if (res) {
        if (isOlderReadySynthesis(res, currentSynthesis)) {
          if (isPendingOrRefreshing(currentSynthesis)) {
            pollIntervalMs = Math.min(15000, Math.round(pollIntervalMs * 1.5));
            schedulePendingPoll();
          } else {
            pollIntervalMs = 2000;
          }
          return;
        }
        // 輪詢可能取回不同 mathRevision 的已完成綜整（例如投票／陳述在佇列任務期間變更）：
        // 若為非 stale 的 ready 且 revision 與當前結果不一致，直接重整結果與陳述，避免用舊列表渲染新引用
        if (res.status === "ready" && !res.isStale && res.mathRevision !== currentMathResult?.computedAt) {
          try {
            await refresh({ force: true });
          } catch {
            // refresh 失敗時仍嘗試以現有狀態排程下一次輪詢
          }
          if (isPendingOrRefreshing(currentSynthesis)) {
            pollIntervalMs = Math.min(15000, Math.round(pollIntervalMs * 1.5));
            schedulePendingPoll();
          } else {
            pollIntervalMs = 2000;
          }
          return;
        }
        applySynthesis(res, currentMathResult);
        if (isPendingOrRefreshing(res)) {
          pollIntervalMs = Math.min(15000, Math.round(pollIntervalMs * 1.5));
          schedulePendingPoll();
        } else {
          pollIntervalMs = 2000;
        }
      }
    } catch {
      // Handle transient errors by rescheduling with the bound
      pollIntervalMs = Math.min(15000, Math.round(pollIntervalMs * 1.5));
      schedulePendingPoll();
    }
  }, pollIntervalMs);
}
function setModelBadge(synthesis) {
  const modelBadge = document.getElementById("ai-model-badge");
  if (!modelBadge) return;
  // 只有真正渲染了 ready 結果（模型或統計摘要）才顯示歸屬；其餘狀態一律隱藏，避免誤標 Gemma
  if (!synthesis || !synthesis.overview) {
    modelBadge.textContent = "";
    show(modelBadge, false);
    return;
  }
  modelBadge.textContent =
    synthesis.generationMode === "deterministic" || synthesis.model === "deterministic"
      ? t("r.aiModelDeterministic")
      : t("r.aiModelTag");
  show(modelBadge, true);
}

function clearSynthesisDom() {
  document.getElementById("themes-container")?.replaceChildren();
  const themeDescription = document.getElementById("theme-filter-description");
  if (themeDescription) {
    themeDescription.textContent = "";
    show(themeDescription, false);
  }
  show(document.getElementById("themes-section"), false);
  document.getElementById("common-ground-container")?.replaceChildren();
  document.getElementById("tensions-container")?.replaceChildren();
  document.getElementById("group-portraits-container")?.replaceChildren();
  if (activeThemeFilter !== null) {
    activeThemeFilter = null;
    if (currentMathResult) {
      renderStatements(currentMathResult);
    }
  }
}

function renderAiOverview(synthesis, mathResult) {
  const container = document.getElementById("ai-overview-container");
  const statusBadge = document.getElementById("ai-status-badge");
  container.replaceChildren();

  if (!synthesis || synthesis.status === "unavailable") {
    clearSynthesisDom();
    reportMap.setSynthesis(null);
    setModelBadge(null);
    if (pendingPollTimer) {
      clearTimeout(pendingPollTimer);
      pendingPollTimer = null;
    }
    statusBadge.textContent = t("r.aiUnavailable");
    statusBadge.className = "badge ai-status-badge warning";
    show(statusBadge, true);
    container.append(
      el("div", { class: "card notice" }, [
        el("p", { class: "muted", text: synthesis?.reason || t("r.aiUnavailable") }),
      ]),
    );
    return;
  }

  if (synthesis.status === "insufficient") {
    clearSynthesisDom();
    reportMap.setSynthesis(null);
    setModelBadge(null);
    if (pendingPollTimer) {
      clearTimeout(pendingPollTimer);
      pendingPollTimer = null;
    }
    statusBadge.textContent = t("r.aiInsufficient");
    statusBadge.className = "badge ai-status-badge info";
    show(statusBadge, true);
    container.append(
      el("div", { class: "card notice" }, [
        el("p", { class: "muted", text: synthesis.reason || t("r.aiInsufficient") }),
      ]),
    );
    return;
  }


  if (synthesis.status === "pending") {
    statusBadge.textContent = t("r.aiPending");
    statusBadge.className = "badge ai-status-badge info pulse";
    show(statusBadge, true);

    // 若先前已有快取內容，展示快取並加上更新中標記
    if (synthesis.overview && synthesis.themes) {
      setModelBadge(synthesis);
      const staleNotice = el("div", { class: "notice stale-banner" }, [
        el("p", { class: "muted", text: t("r.aiPending") }),
      ]);
      const overviewChildren = [
        el("p", { class: "lead-text", text: synthesis.overview.summary }),
      ];
      if (synthesis.overview.citedStatementIds && synthesis.overview.citedStatementIds.length > 0) {
        overviewChildren.push(
          el("div", { class: "citations-row" }, [
            el("span", { class: "muted label", text: t("r.evidenceQuote") + ":" }),
            ...synthesis.overview.citedStatementIds.map((sid) => citationButton(sid)),
          ]),
        );
      }

      const card = el("div", { class: "card ai-overview-card" }, [
        staleNotice,
        el("div", { class: "ai-overview-summary" }, overviewChildren),
        synthesis.overview.participantContext
          ? el("p", { class: "muted", text: synthesis.overview.participantContext })
          : null,
      ]);
      container.append(card);
      renderThemes(synthesis.themes);
      renderCommonGroundSynthesis(synthesis.commonGround, synthesis);
      renderTensions(synthesis.tensions);
      renderGroupPortraits(synthesis.groupPortraits);
      reportMap.setSynthesis(synthesis);
    } else {
      clearSynthesisDom();
      reportMap.setSynthesis(null);
      setModelBadge(null);
      container.append(
        el("div", { class: "card notice" }, [
          el("p", { class: "lead-text", text: t("r.aiPending") }),
        ]),
      );
    }

    schedulePendingPoll();
    return;
  }

  // 狀態：ready
  if (synthesis.refreshPending) {
    statusBadge.textContent = t("r.aiPending");
    statusBadge.className = "badge ai-status-badge info pulse";
    schedulePendingPoll();
  } else if (synthesis.isStale) {
    if (pendingPollTimer) {
      clearTimeout(pendingPollTimer);
      pendingPollTimer = null;
    }
    statusBadge.textContent = t("r.aiStale");
    statusBadge.className = "badge ai-status-badge warning";
  } else {
    if (pendingPollTimer) {
      clearTimeout(pendingPollTimer);
      pendingPollTimer = null;
    }
    statusBadge.textContent = t("r.aiGeneratedAt", {
      time: new Date(synthesis.generatedAt).toLocaleTimeString(lang === "en" ? "en-US" : "zh-TW", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    });
    statusBadge.className = "badge ai-status-badge ready";
  }
  show(statusBadge, true);

  setModelBadge(synthesis);

  const cardChildren = [];
  if (synthesis.isStale) {
    cardChildren.push(
      el("div", { class: "notice stale-banner" }, [
        el("p", { class: "muted", text: t("r.aiStaleNotice") }),
      ]),
    );
  }

  const overviewSummaryChildren = [
    el("p", { class: "lead-text", text: synthesis.overview.summary }),
  ];
  if (synthesis.overview.citedStatementIds && synthesis.overview.citedStatementIds.length > 0) {
    overviewSummaryChildren.push(
      el("div", { class: "citations-row" }, [
        el("span", { class: "muted label", text: t("r.evidenceQuote") + ":" }),
        ...synthesis.overview.citedStatementIds.map((sid) => citationButton(sid)),
      ]),
    );
  }

  cardChildren.push(el("div", { class: "ai-overview-summary" }, overviewSummaryChildren));

  if (synthesis.overview.participantContext) {
    cardChildren.push(el("p", { class: "muted", text: synthesis.overview.participantContext }));
  }

  if (synthesis.provenance) {
    cardChildren.push(
      el("p", {
        class: "muted provenance-line",
        text: t("r.provenance", {
          s: synthesis.provenance.statementCount,
          v: synthesis.provenance.voteCount,
          p: synthesis.provenance.participantCount,
        }),
      }),
    );
  }

  const card = el("div", { class: "card ai-overview-card" }, cardChildren);
  container.append(card);

  renderThemes(synthesis.themes);
  renderCommonGroundSynthesis(synthesis.commonGround, synthesis);
  renderTensions(synthesis.tensions);
  renderGroupPortraits(synthesis.groupPortraits);
  reportMap.setSynthesis(synthesis);
}

function renderThemes(themes) {
  const section = document.getElementById("themes-section");
  const container = document.getElementById("themes-container");
  const description = document.getElementById("theme-filter-description");
  container.replaceChildren();
  description.textContent = "";
  show(description, false);

  if (!themes || themes.length === 0) {
    show(section, false);
    return;
  }
  show(section, true);

  const filters = el("div", { class: "theme-filter-list", role: "group", "aria-label": t("r.themesTitle") });
  const allButton = el("button", {
    type: "button",
    class: `theme-filter-chip ${activeThemeFilter === null ? "active" : ""}`,
    text: t("r.allThemes"),
    "aria-pressed": activeThemeFilter === null ? "true" : "false",
  });
  allButton.addEventListener("click", () => {
    activeThemeFilter = null;
    renderThemes(themes);
    renderStatements(currentMathResult);
  });
  filters.append(allButton);

  for (const th of themes) {
    const isSelected = activeThemeFilter === th.id;
    // 依 de-duplicated union 計算總數；詳細內容留在清單，不讓主題目錄搶走地圖主流程。
    const unionSids = th.statementIds && th.statementIds.length > 0
      ? th.statementIds
      : [...new Set([...th.primaryStatementIds, ...(th.secondaryStatementIds || [])])];

    const totalCount = unionSids.length;
    const filterBtn = el("button", {
      type: "button",
      class: `theme-filter-chip ${isSelected ? "active" : ""}`,
      "aria-pressed": isSelected ? "true" : "false",
      title: th.description,
    }, [
      el("span", { text: th.title }),
      el("span", { class: "badge count-badge", text: t("r.themeStatements", { n: totalCount }) }),
    ]);

    filterBtn.addEventListener("click", () => {
      activeThemeFilter = activeThemeFilter === th.id ? null : th.id;
      renderThemes(themes);
      renderStatements(currentMathResult);
      if (activeThemeFilter !== null) {
        smoothOrAutoScroll(document.getElementById("all-statements-section"));
      }
    });
    filters.append(filterBtn);

    if (isSelected && th.description) {
      description.textContent = th.description;
      show(description, true);
    }
  }

  container.append(filters);
}

function renderCommonGroundSynthesis(cg, synthesis = currentSynthesis) {
  const container = document.getElementById("common-ground-container");
  container.replaceChildren();
  if (!cg) return;

  const card = el("div", { class: "card common-ground-card" });
  if (cg.summary) {
    card.append(el("p", { class: "cg-summary lead-text", text: cg.summary }));
  }

  if (cg.keyPoints && cg.keyPoints.length > 0) {
    const list = el("div", { class: "cg-points-list" });
    for (const kp of cg.keyPoints) {
      const dir = kp.direction || "agree";
      const tagText = dir === "disagree" ? t("r.mostlyDisagree") : t("r.mostlyAgree");
      const dirTag = el("span", { class: `tag ${dir}`, text: tagText });
      const primarySid =
        Array.isArray(kp.citedStatementIds) && kp.citedStatementIds.length === 1
          ? kp.citedStatementIds[0]
          : null;
      const primaryStmt = primarySid ? statementIndex.get(primarySid) : null;
      const useFullPrimaryTitle =
        Boolean(primaryStmt?.text) &&
        (synthesis?.generationMode === "deterministic" ||
          (Boolean(kp.title) &&
            primaryStmt.text.length > kp.title.length &&
            primaryStmt.text.startsWith(kp.title)));
      const pointTitle = useFullPrimaryTitle ? primaryStmt.text : kp.title;
      const header = el("div", { class: "cg-point-header" }, [
        el("h4", { dir: "auto", text: pointTitle }),
        dirTag,
      ]);
      const item = el("div", { class: "cg-point-item" }, [
        header,
        el("p", { text: kp.description }),
        kp.citedStatementIds && kp.citedStatementIds.length > 0
          ? el("div", { class: "citations-row" }, [
              el("span", { class: "muted label", text: t("r.evidenceQuote") + ":" }),
              ...kp.citedStatementIds.map((sid) => citationButton(sid)),
            ])
          : null,
      ]);
      list.append(item);
    }
    card.append(list);
  }

  container.append(card);
}

function perspectiveLabel(label, color) {
  const node = el("strong", { text: t("r.groupPerspective", { label }) });
  node.style.color = color;
  return node;
}

function renderTensions(tensions) {
  const container = document.getElementById("tensions-container");
  const pager = document.getElementById("tensions-pager");
  container.replaceChildren();
  if (pager) {
    pager.replaceChildren();
    show(pager, false);
  }

  if (!tensions || tensions.length === 0) {
    container.append(el("p", { class: "muted card", text: t("r.tensionsEmpty") }));
    return;
  }

  let items = tensions;
  const pageSize = 2;
  if (presentMode && tensions.length > pageSize) {
    const totalPages = Math.ceil(tensions.length / pageSize);
    if (tensionPage >= totalPages) tensionPage = Math.max(0, totalPages - 1);
    const start = tensionPage * pageSize;
    items = tensions.slice(start, start + pageSize);
    if (pager) {
      const prevBtn = el(
        "button",
        { type: "button", class: "present-btn" },
        [el("span", { class: "rtl-flip", "aria-hidden": "true", text: "←" }), " ", t("r.presentPrev")],
      );
      prevBtn.disabled = tensionPage === 0;
      prevBtn.addEventListener("click", () => {
        if (tensionPage > 0) {
          tensionPage--;
          renderTensions(currentSynthesis?.tensions || []);
          updatePresentHud();
        }
      });
      const nextBtn = el(
        "button",
        { type: "button", class: "present-btn" },
        [t("r.presentNext"), " ", el("span", { class: "rtl-flip", "aria-hidden": "true", text: "→" })],
      );
      nextBtn.disabled = tensionPage >= totalPages - 1;
      nextBtn.addEventListener("click", () => {
        if (tensionPage < totalPages - 1) {
          tensionPage++;
          renderTensions(currentSynthesis?.tensions || []);
          updatePresentHud();
        }
      });
      const label = el("span", {
        class: "pager-status",
        text: t("r.tensionsPage", {
          page: formatNumber(tensionPage + 1),
          total: formatNumber(totalPages),
        }),
      });
      pager.append(prevBtn, label, nextBtn);
      show(pager, true);
    }
  }

  for (const tn of items) {
    const colorA = groupColor(tn.groupAId);
    const colorB = groupColor(tn.groupBId);

    const card = el("div", { class: "card tension-card" }, [
      el("h4", { class: "tension-topic", text: tn.topic }),
      tn.groupAPerspective || tn.groupBPerspective
        ? el("div", { class: "tension-perspectives" }, [
            tn.groupAPerspective
              ? el("div", { class: "perspective-box group-a" }, [
                  perspectiveLabel(tn.groupALabel, colorA),
                  el("span", { text: tn.groupAPerspective }),
                ])
              : null,
            tn.groupBPerspective
              ? el("div", { class: "perspective-box group-b" }, [
                  perspectiveLabel(tn.groupBLabel, colorB),
                  el("span", { text: tn.groupBPerspective }),
                ])
              : null,
          ])
        : null,
      tn.tensions ? el("p", { class: "tension-explanation", text: tn.tensions }) : null,
      tn.bridgingQuestion
        ? el("div", { class: "bridging-question-box" }, [
            el("span", { class: "bq-badge", text: "✦" }),
            el("div", { class: "bq-content" }, [
              el("strong", { text: t("r.bridgingQuestionLabel") }),
              el("span", { text: tn.bridgingQuestion }),
            ]),
          ])
        : null,
      renderTensionCitations(tn),
    ]);
    container.append(card);
  }
}

function renderTensionCitations(tn) {
  if (!tn.citedStatementIds || tn.citedStatementIds.length === 0) return null;
  // Avoid overlaying re-clustered group percentages onto stale synthesis snapshots
  // whose cluster IDs/letters (e.g. B vs C) may have shifted since generation.
  const isMathAligned =
    !currentSynthesis?.isStale &&
    (typeof currentSynthesis?.mathRevision !== "number" ||
      typeof currentMathResult?.computedAt !== "number" ||
      currentSynthesis.mathRevision === currentMathResult.computedAt);
  const groupA = currentMathResult?.groups.find((g) => g.id === tn.groupAId);
  const groupB = currentMathResult?.groups.find((g) => g.id === tn.groupBId);
  const colorA = groupColor(tn.groupAId);
  const colorB = groupColor(tn.groupBId);

  const statMap = new Map((currentMathResult?.statementStats || []).map((s) => [s.sid, s]));
  const rows = [];
  for (const sid of tn.citedStatementIds) {
    const statA = groupA?.statementStats?.find((s) => s.sid === sid);
    const statB = groupB?.statementStats?.find((s) => s.sid === sid);
    const globalStat = statMap.get(sid);

    const chip = citationButton(sid);
    const nodes = [chip];

    if (isMathAligned && statA && statA.seen > 0 && statB && statB.seen > 0) {
      const aPct = Math.round((statA.agrees / statA.seen) * 100);
      const bPct = Math.round((statB.agrees / statB.seen) * 100);
      const labelA = tn.groupALabel;
      const labelB = tn.groupBLabel;

      const pillA = el("span", {
        class: "group-stat-pill",
        text: `${labelA}: ${aPct}% ${t("r.agreeWord")}`,
      });
      pillA.style.color = colorA;

      const pillB = el("span", {
        class: "group-stat-pill",
        text: `${labelB}: ${bPct}% ${t("r.agreeWord")}`,
      });
      pillB.style.color = colorB;

      const comp = el("span", { class: "tension-stat-compare muted" }, [
        pillA,
        el("span", { class: "vs-divider", text: " · " }),
        pillB,
      ]);
      nodes.push(comp);
    }

    if (presentMode && globalStat && globalStat.seen > 0) {
      nodes.push(
        el("span", {
          class: "tally-chip",
          text: t("r.tallyShort", {
            a: formatNumber(globalStat.agrees ?? 0),
            d: formatNumber(globalStat.disagrees ?? 0),
            p: formatNumber(globalStat.passes ?? 0),
            n: formatNumber(globalStat.seen),
          }),
        }),
      );
    }

    const row = el("div", { class: "tension-citation-item" }, nodes);
    if (presentMode) {
      row.classList.add("is-clickable");
      row.addEventListener("click", (event) => {
        if (event.target.closest("button")) return;
        focusStatement(sid);
      });
    }
    rows.push(row);
  }

  return el("div", { class: "tension-citations-list citations-row" }, [
    el("span", { class: "muted label", text: t("r.evidenceQuote") + ":" }),
    ...rows,
  ]);
}

function renderGroupPortraits(portraits) {
  const container = document.getElementById("group-portraits-container");
  container.replaceChildren();

  if (!portraits || portraits.length === 0) return;

  const grid = el("div", { class: "portraits-grid" });
  for (const p of portraits) {
    const color = groupColor(p.groupId);
    const card = el("div", { class: "card portrait-card" });
    card.style.borderTop = `4px solid ${color}`;

    const title = el("h4", { text: `${t("r.groupLabel", { label: p.groupLabel, size: p.size })} · ${p.title}` });
    title.style.color = color;
    card.append(title);

    if (p.summary) {
      card.append(el("p", { class: "portrait-summary", text: p.summary }));
    }

    if (p.keyStances && p.keyStances.length > 0) {
      const stancesList = el("div", { class: "portrait-stances" });
      for (const st of p.keyStances) {
        const row = el("div", { class: "stance-item" }, [
          citationButton(st.sid),
          el("span", {
            class: `tag ${st.stance}`,
            text: st.stance === "agree" ? t("r.agreeWord") : t("r.disagreeWord"),
          }),
          st.summary ? el("span", { class: "stance-desc", text: st.summary }) : null,
        ]);
        stancesList.append(row);
      }
      card.append(stancesList);
    }
    grid.append(card);
  }
  container.append(grid);
}

/** 清單與其後的同分意見；展開狀態記在 openTies，定時更新重繪時不會收合。 */
function shortListNodes(key, shown, tied, toLine) {
  const nodes = shown.map(toLine).filter(Boolean);
  const more = (tied || []).map(toLine).filter(Boolean);
  if (more.length > 0) {
    const details = el("details", { class: "tied-more" }, [
      el("summary", { text: t("r.tiedMore", { n: formatNumber(more.length) }) }),
      el("p", { class: "muted", text: t("r.tiedHint") }),
      ...more,
    ]);
    details.open = openTies.has(key);
    details.addEventListener("toggle", () => {
      if (details.open) openTies.add(key);
      else openTies.delete(key);
    });
    nodes.push(details);
  }
  return nodes;
}

function renderConsensus(result) {
  const container = document.getElementById("consensus-container");
  container.replaceChildren();
  const { agree, disagree, tied } = result.consensus;
  if (agree.length + disagree.length === 0) {
    container.append(el("p", { class: "muted", text: t("r.consensusEmpty") }));
    return;
  }
  const lineWith = (cls, tag) => (c) =>
    statementLine(c.sid, [el("span", { class: `tag ${cls}`, text: `${tag} ${percent(c.prob)}` })]);
  container.append(
    ...shortListNodes("agree", agree, tied?.agree, lineWith("agree", t("r.mostlyAgree"))),
    ...shortListNodes("disagree", disagree, tied?.disagree, lineWith("disagree", t("r.mostlyDisagree"))),
  );
}

function renderBridging(result) {
  const container = document.getElementById("bridging-container");
  if (!container) return;
  container.replaceChildren();
  const bridging = result.bridging;
  if (!bridging || bridging.statements.length === 0) {
    container.append(el("p", { class: "muted", text: t("r.bridgingEmpty") }));
    return;
  }
  const statMap = new Map((result.statementStats || []).map((s) => [s.sid, s]));
  for (const s of bridging.statements.slice(0, 8)) {
    const score = (s.score >= 0 ? "+" : "") + s.score.toFixed(2);
    const stat = statMap.get(s.sid);
    const tallyNode = stat && stat.seen > 0
      ? el("span", {
          class: "tally-chip",
          text: t("r.tallyShort", {
            a: formatNumber(stat.agrees),
            d: formatNumber(stat.disagrees),
            p: formatNumber(stat.passes),
            n: formatNumber(stat.seen),
          }),
        })
      : null;
    const line = statementLine(s.sid, [
      el("span", { class: `tag ${s.score >= 0 ? "agree" : "disagree"}`, text: t("r.bridgingScore", { score }) }),
      el("span", { class: "tag pending", text: t("r.bridgingPolarity", { polarity: Math.round(s.polarity * 100) }) }),
      tallyNode,
    ]);
    if (line) {
      if (presentMode) {
        line.classList.add("is-clickable");
        line.addEventListener("click", (event) => {
          if (event.target.closest("button")) return;
          focusStatement(s.sid);
        });
      }
      container.append(line);
    }
  }
}

function buildDiverseTensionsCard(result) {
  const dt = result?.diverseTensions;
  if (!dt || !Array.isArray(dt.stances) || dt.stances.length === 0) return null;

  const pct = Math.round((dt.coverageRatio || 0) * 100);
  const header = el("div", { class: "diverse-tensions-header" }, [
    el("h3", {
      text: tf("r.diverseTensionsTitle", "多元張力光譜", "Diverse tension spectrum"),
    }),
    el("span", {
      class: "badge diverse-coverage-badge",
      text: tf(
        "r.diverseTensionsCoverage",
        "精選 {count} 則立場 · 涵蓋 {pct}%（{covered}／{total} 人）",
        "{count} stances · covers {pct}% ({covered}/{total} placed)",
        {
          count: formatNumber(dt.stances.length),
          pct: formatNumber(pct),
          covered: formatNumber(dt.coveredCount),
          total: formatNumber(dt.nParticipants),
        },
      ),
    }),
  ]);

  const hint = el("p", {
    class: "muted",
    text: tf(
      "r.diverseTensionsHint",
      "不依賴分群切塊，以 DiverseBJR (arXiv:2602.15439) 挑出互不重複的分歧立場，與跨群共識互補。",
      "Selected directly from contested statements via DiverseBJR (arXiv:2602.15439) without cluster slicing, complementing uncommon ground.",
    ),
  });

  const globalStatMap = new Map((result.statementStats || []).map((s) => [s.sid, s]));
  const list = el("div", { class: "diverse-stance-list" });
  dt.stances.forEach((stance, idx) => {
    const stmt = statementIndex.get(stance.sid);
    const stat = globalStatMap.get(stance.sid) || stance;
    const seen = Math.max(1, stat.seen || 1);
    const dirVotes = stance.direction === "agree" ? stat.agrees : stat.disagrees;
    const dirPct = Math.round((dirVotes / seen) * 100);
    const dirTagText =
      stance.direction === "agree"
        ? tf("r.stanceAgree", "同意立場 · {pct}%", "Agree stance · {pct}%", { pct: formatNumber(dirPct) })
        : tf("r.stanceDisagree", "不同意立場 · {pct}%", "Disagree stance · {pct}%", { pct: formatNumber(dirPct) });

    const bar = el("div", { class: "vote-bar" });
    for (const [cls, n] of [
      ["agree", stat.agrees],
      ["disagree", stat.disagrees],
      ["pass", stat.passes],
    ]) {
      const seg = el("div", { class: cls });
      seg.style.width = `${(n / seen) * 100}%`;
      bar.append(seg);
    }

    const tallyText = tf(
      "r.tallyShort",
      "{a} 同意 · {d} 不同意 · {p} 略過／{n}",
      "{a} agree · {d} disagree · {p} pass / {n}",
      {
        a: formatNumber(stat.agrees),
        d: formatNumber(stat.disagrees),
        p: formatNumber(stat.passes),
        n: formatNumber(stat.seen),
      },
    );

    const row = el("div", { class: `diverse-stance-row stance-${stance.direction}` }, [
      el("span", { class: "diverse-stance-rank", text: String(idx + 1) }),
      el("div", { class: "text" }, [
        el("div", { class: "diverse-stance-top" }, [
          citationButton(stance.sid),
          el("span", { class: `tag ${stance.direction}`, text: dirTagText }),
          el("span", { class: "tally-chip", text: tallyText }),
        ]),
        el("div", { class: "statement-body", dir: "auto", text: stmt ? stmt.text : `#${stance.sid}` }),
        bar,
      ]),
    ]);
    if (presentMode) {
      row.classList.add("is-clickable");
      row.addEventListener("click", (event) => {
        if (event.target.closest("button")) return;
        focusStatement(stance.sid);
      });
    }
    list.append(row);
  });

  return el("div", { class: "card diverse-tensions-card" }, [header, hint, list]);
}

function renderDiverseTensions(result) {
  const container = document.getElementById("diverse-tensions-present");
  if (!container) return;
  container.replaceChildren();
  const card = buildDiverseTensionsCard(result);
  if (card) container.append(card);
}

function renderGroups(result) {
  const container = document.getElementById("groups-container");
  container.replaceChildren();
  if (result.k < 2) {
    container.append(el("p", { class: "muted card", text: t(result.k === 1 ? "r.singleGroup" : "r.groupsEmpty") }));
    return;
  }
  for (const g of result.groups) {
    const card = el("div", { class: "card" });
    const heading = el("h3", { text: t("r.groupLabel", { label: g.label, size: g.size }) });
    heading.style.marginTop = "0";
    heading.style.color = groupColor(g.id);
    card.append(heading);
    if (g.statsRedacted) {
      card.append(el("p", { class: "muted", text: t("r.groupTooSmall") }));
    } else if (g.representative.length === 0) {
      card.append(el("p", { class: "muted", text: t("r.groupNone") }));
    }
    const repLine = (r) => {
      const dirText = r.direction === "agree" ? t("r.agreeWord") : t("r.disagreeWord");
      return statementLine(r.sid, [
        el("span", {
          class: `tag ${r.direction}`,
          text: t("r.repLine", { p: Math.round(r.prob * 100), dir: dirText, x: r.repness.toFixed(1) }),
        }),
      ]);
    };
    card.append(...shortListNodes(`group-${g.id}`, g.representative, g.representativeTied, repLine));
    container.append(card);
  }
}

function statementLine(sid, extraNodes) {
  const stat = statementIndex.get(sid);
  if (!stat) return null;
  return el("div", statementRowAttrs(sid, { canonical: false }), [
    citationButton(sid),
    el("div", { class: "text" }, [stat.text, el("div", {}, extraNodes)]),
  ]);
}

function renderStatements(result) {
  if (!result) return;
  const container = document.getElementById("statements-container");
  const clearBtn = document.getElementById("clear-theme-filter");
  container.replaceChildren();

  let stats = [...result.statementStats].sort((a, b) => b.agrees - a.agrees);

  if (activeThemeFilter !== null && currentSynthesis && currentSynthesis.themes) {
    const activeTheme = currentSynthesis.themes.find((t) => t.id === activeThemeFilter);
    if (activeTheme) {
      const unionSids = activeTheme.statementIds && activeTheme.statementIds.length > 0
        ? activeTheme.statementIds
        : [...new Set([...activeTheme.primaryStatementIds, ...(activeTheme.secondaryStatementIds || [])])];
      const sids = new Set(unionSids);
      stats = stats.filter((s) => sids.has(s.sid));
      show(clearBtn, true);
    } else {
      show(clearBtn, false);
    }
  } else {
    show(clearBtn, false);
  }

  if (stats.length === 0) {
    container.append(el("p", { class: "muted", text: t("r.allEmpty") }));
    return;
  }

  for (const s of stats) {
    const total = Math.max(s.seen, 1);
    const bar = el("div", { class: "vote-bar" });
    for (const [cls, n] of [
      ["agree", s.agrees],
      ["disagree", s.disagrees],
      ["pass", s.passes],
    ]) {
      const seg = el("div", { class: cls });
      seg.style.width = `${(n / total) * 100}%`;
      bar.append(seg);
    }
    const stat = statementIndex.get(s.sid);
    container.append(
      el("div", statementRowAttrs(s.sid, { canonical: true }), [
        citationButton(s.sid),
        el("div", { class: "text" }, [
          el("div", { class: "statement-body", text: stat ? stat.text : `#${s.sid}` }),
          bar,
          el("div", {
            class: "muted counts-line",
            text: t("r.counts", {
              a: s.agrees,
              d: s.disagrees,
              p: s.passes,
              ap: Math.round((s.agrees / total) * 100),
              dp: Math.round((s.disagrees / total) * 100),
            }),
          }),
        ]),
      ]),
    );
  }
}

async function loadStatementTexts(fetchOptions = {}) {
  const data = await api(`/api/conversations/${convId}/statements-public`, {
    cache: "no-store",
    ...fetchOptions,
  });
  statementIndex = new Map(data.statements.map((s) => [s.sid, s]));
}

async function refresh(options = {}) {
  const fetchOptions = options.force
    ? { cache: "no-store", headers: { "Cache-Control": "no-cache" } }
    : { cache: "no-store" };

  if (!infoLoaded) {
    const info = await api(`/api/conversations/${convId}`, fetchOptions);
    convTitleText = info.title;
    document.getElementById("conv-title").textContent = info.title;
    document.getElementById("conv-description").textContent = info.description;
    document.title = `${info.title} · ${t("r.title")} — Pocket Polis`;
    document.getElementById("participate-link").href = `/c/${convId}`;
    if (info.altUrl) {
      document.getElementById("alt-link").href = info.altUrl;
      show(document.getElementById("alt-banner"), true);
    }
    // 主持人開啟「公開資料下載」時才出現 comments.csv 入口（伺服器端另有把關）
    if (info.openData) {
      document.getElementById("export-comments").href = `/api/conversations/${convId}/export/comments.csv`;
      document.getElementById("export-tttc").href = `/api/conversations/${convId}/export/tttc.csv`;
      document.getElementById("export-statements").href = `/api/conversations/${convId}/export/statements.csv`;
      document.getElementById("export-votes").href = `/api/conversations/${convId}/export/votes.csv`;
      show(document.getElementById("export-section"), true);
    }
    infoLoaded = true;
  }

  // /r/ 是共享視圖：不帶 pid、不做本地投影，確保每位閱覽者都讀到同一份公開 /results 載荷。
  const [resultsRes, synthesisRes] = await Promise.allSettled([
    api(`/api/conversations/${convId}/results`, fetchOptions),
    api(`/api/conversations/${convId}/synthesis?lang=${encodeURIComponent(lang)}`, fetchOptions),
  ]);

  if (resultsRes.status === "rejected") {
    throw resultsRes.reason;
  }

  const { result } = resultsRes.value;
  currentMathResult = result;

  if (result.statementStats.some((s) => !statementIndex.has(s.sid))) {
    await loadStatementTexts(fetchOptions);
  }

  renderStats(result);
  renderMap(result);
  renderDiverseTensions(result);
  renderConsensus(result);
  renderBridging(result);
  renderGroups(result);

  // applySynthesis 會在對齊主題篩選後渲染陳述列表；不在此先渲染，避免列表用舊綜整、卡片用新綜整
  if (synthesisRes.status === "fulfilled" && synthesisRes.value) {
    if (isOlderReadySynthesis(synthesisRes.value, currentSynthesis)) {
      applySynthesis(currentSynthesis, result);
    } else {
      applySynthesis(synthesisRes.value, result);
    }
  } else {
    applySynthesis({ status: "unavailable" }, result);
  }

  document.getElementById("computed-at").textContent = t("r.computedAt", {
    time: new Date(result.computedAt).toLocaleString(lang === "en" ? "en-US" : "zh-TW"),
    n: formatNumber(result.nParticipantsClustered),
    m: formatNumber(result.inclusionThreshold),
  });
  updatePresentHud();
  if (spotlightSid !== null) {
    renderSpotlight();
  }
}

document.getElementById("clear-theme-filter")?.addEventListener("click", () => {
  activeThemeFilter = null;
  renderThemes(currentSynthesis?.themes || []);
  renderStatements(currentMathResult);
});

document.getElementById("refresh").addEventListener("click", () => refresh({ force: true }).catch((e) => fail(e.message)));

function stageUrlSync() {
  try {
    const url = new URL(location.href);
    if (presentMode) {
      url.searchParams.set("present", "1");
      if (presentStage !== "map") url.searchParams.set("stage", presentStage);
      else url.searchParams.delete("stage");
    } else {
      url.searchParams.delete("present");
      url.searchParams.delete("stage");
    }
    history.replaceState(null, "", url.toString());
  } catch {
    /* ignore */
  }
}

function buildPresenterSteps() {
  const steps = [{ stage: "map", groupId: null, label: tf("m.uncommonGround", "罕見共識", "Uncommon ground") }];
  const groups = currentMathResult?.groups || [];
  for (const g of groups) {
    steps.push({
      stage: "map",
      groupId: g.id,
      label: t("r.groupChip", { label: g.label, size: formatNumber(g.size) }),
    });
  }
  const tCount = currentSynthesis?.tensions?.length || 0;
  const tPages = tCount > 2 ? Math.ceil(tCount / 2) : 1;
  for (let p = 0; p < tPages; p++) {
    steps.push({
      stage: "tensions",
      page: p,
      label: tPages > 1 ? `${t("r.stageTensions")} ${p + 1}/${tPages}` : t("r.stageTensions"),
    });
  }
  steps.push({ stage: "bridging", label: t("r.stageBridging") });
  steps.push({ stage: "summary", label: t("r.stageSummary") });
  return steps;
}

function findCurrentStepIndex(steps) {
  if (presentStage === "map") {
    const gid = reportMap.getSelectedGroupId();
    const idx = steps.findIndex((s) => s.stage === "map" && s.groupId === gid);
    return idx >= 0 ? idx : 0;
  }
  if (presentStage === "tensions") {
    const idx = steps.findIndex((s) => s.stage === "tensions" && s.page === tensionPage);
    return idx >= 0 ? idx : steps.findIndex((s) => s.stage === "tensions");
  }
  return steps.findIndex((s) => s.stage === presentStage);
}

function setPresentStage(nextStage, opts = {}) {
  const stage = PRESENT_STAGES.includes(nextStage) ? nextStage : "map";
  const stageChanged = stage !== presentStage;
  presentStage = stage;
  if (stage === "tensions" && (stageChanged || typeof opts.page === "number")) {
    tensionPage = typeof opts.page === "number" ? Math.max(0, opts.page) : 0;
  }
  if (presentMode) {
    document.body.dataset.presentStage = presentStage;
    if (presentStage === "tensions" || presentStage === "bridging") {
      const deep = document.getElementById("deep-analysis");
      if (deep) deep.open = true;
    }
  }
  if (presentStage === "tensions") {
    if (currentSynthesis?.tensions) renderTensions(currentSynthesis.tensions);
    if (currentMathResult) renderDiverseTensions(currentMathResult);
  }
  stageUrlSync();
  updatePresentHud();
  window.scrollTo({ top: 0, behavior: "auto" });
}

function setPresentTheme(theme) {
  presentTheme = theme === "dark" ? "dark" : "light";
  if (presentMode) {
    document.body.dataset.presentTheme = presentTheme;
  }
  const toggleBtn = document.getElementById("present-theme-toggle");
  if (toggleBtn) {
    toggleBtn.textContent = presentTheme === "dark" ? t("r.presentLight") : t("r.presentDark");
  }
  if (currentMathResult) {
    reportMap.rerenderTheme();
  }
}

function stepPresenter(delta) {
  const steps = buildPresenterSteps();
  if (steps.length === 0) return;
  let cur = findCurrentStepIndex(steps);
  if (cur < 0) cur = delta > 0 ? -1 : 0;
  const nextIdx = Math.max(0, Math.min(steps.length - 1, cur + delta));
  const step = steps[nextIdx];
  if (!step) return;
  if (step.stage === "map") {
    if (presentStage !== "map") setPresentStage("map");
    reportMap.selectGroup(step.groupId);
  } else if (step.stage === "tensions") {
    setPresentStage("tensions", { page: step.page ?? 0 });
  } else {
    setPresentStage(step.stage);
  }
}

function updatePresentHud() {
  const titleEl = document.getElementById("present-title");
  if (titleEl && convTitleText) titleEl.textContent = convTitleText;
  const kpisEl = document.getElementById("present-kpis");
  if (kpisEl && currentMathResult) {
    const clusteredNote =
      currentMathResult.nParticipantsClustered > 0 &&
      currentMathResult.nParticipantsClustered < currentMathResult.nParticipantsTotal
        ? ` (${t("r.onMap", { n: formatNumber(currentMathResult.nParticipantsClustered) })})`
        : "";
    kpisEl.textContent = [
      `${formatNumber(currentMathResult.nParticipantsTotal)} ${t("r.participants")}${clusteredNote}`,
      `${formatNumber(currentMathResult.nVotes)} ${t("r.votes")}`,
      `${formatNumber(currentMathResult.nStatements)} ${t("r.statements")}`,
      `${formatNumber(currentMathResult.k)} ${t("r.groups")}`,
    ].join(" · ");
  }
  for (const pill of document.querySelectorAll(".stage-pill")) {
    const s = pill.getAttribute("data-stage");
    const active = s === presentStage;
    pill.classList.toggle("active", active);
    pill.setAttribute("aria-selected", String(active));
  }
  const steps = buildPresenterSteps();
  const curIdx = findCurrentStepIndex(steps);
  const stepLabel = document.getElementById("present-step-label");
  if (stepLabel) {
    stepLabel.textContent = curIdx >= 0 ? `${steps[curIdx].label} (${curIdx + 1}/${steps.length})` : t("r.stageAll");
  }
  const prevBtn = document.getElementById("present-prev");
  const nextBtn = document.getElementById("present-next");
  if (prevBtn) prevBtn.disabled = curIdx <= 0;
  if (nextBtn) nextBtn.disabled = curIdx >= steps.length - 1;

  const themeBtn = document.getElementById("present-theme-toggle");
  if (themeBtn) {
    themeBtn.textContent = presentTheme === "dark" ? t("r.presentLight") : t("r.presentDark");
  }
}

function renderSpotlight() {
  const modal = document.getElementById("statement-spotlight");
  if (!modal) return;
  if (spotlightSid === null || !currentMathResult) {
    modal.replaceChildren();
    show(modal, false);
    return;
  }
  const allStats = (currentMathResult.statementStats || []).slice().sort((a, b) => a.sid - b.sid);
  const stat = allStats.find((s) => s.sid === spotlightSid);
  const st = statementIndex.get(spotlightSid);
  if (!stat && !st) {
    spotlightSid = null;
    modal.replaceChildren();
    show(modal, false);
    return;
  }
  const curIdx = allStats.findIndex((s) => s.sid === spotlightSid);
  const total = Math.max(stat?.seen ?? 0, 1);
  const agrees = stat?.agrees ?? 0;
  const disagrees = stat?.disagrees ?? 0;
  const passes = stat?.passes ?? 0;
  const seen = stat?.seen ?? 0;

  const quoteNode = el("p", {
    id: "spotlight-quote",
    class: "spotlight-quote",
    dir: "auto",
    text: st ? st.text : `#${spotlightSid}`,
  });

  const bar = el("div", { class: "spotlight-bar vote-bar" });
  for (const [cls, n] of [
    ["agree", agrees],
    ["disagree", disagrees],
    ["pass", passes],
  ]) {
    const seg = el("div", { class: cls });
    seg.style.width = `${(n / total) * 100}%`;
    bar.append(seg);
  }

  const prevStmtBtn = el(
    "button",
    { type: "button", class: "present-btn" },
    [el("span", { class: "rtl-flip", "aria-hidden": "true", text: "←" }), " ", t("r.presentPrev")],
  );
  prevStmtBtn.disabled = curIdx <= 0;
  prevStmtBtn.addEventListener("click", () => {
    if (curIdx > 0) openSpotlight(allStats[curIdx - 1].sid);
  });

  const nextStmtBtn = el(
    "button",
    { type: "button", class: "present-btn" },
    [t("r.presentNext"), " ", el("span", { class: "rtl-flip", "aria-hidden": "true", text: "→" })],
  );
  nextStmtBtn.disabled = curIdx < 0 || curIdx >= allStats.length - 1;
  nextStmtBtn.addEventListener("click", () => {
    if (curIdx >= 0 && curIdx < allStats.length - 1) openSpotlight(allStats[curIdx + 1].sid);
  });

  const closeBtn = el("button", { type: "button", class: "present-btn spotlight-close", text: `${t("r.spotlightClose")} (Esc)` });
  closeBtn.addEventListener("click", closeSpotlight);

  const header = el("div", { class: "spotlight-header" }, [
    el("div", { class: "spotlight-id-row" }, [
      el("span", { class: "sid-chip", text: `#${spotlightSid}` }),
    ]),
    el("div", { class: "spotlight-nav" }, [prevStmtBtn, nextStmtBtn, closeBtn]),
  ]);

  const countsRow = el("div", { class: "spotlight-counts-row" }, [
    el("span", {
      class: "spotlight-counts-main",
      text: t("r.counts", {
        a: formatNumber(agrees),
        d: formatNumber(disagrees),
        p: formatNumber(passes),
        ap: Math.round((agrees / total) * 100),
        dp: Math.round((disagrees / total) * 100),
      }),
    }),
    el("span", { class: "spotlight-total", text: t("r.votesTotal", { n: formatNumber(seen) }) }),
  ]);

  const groupNodes = [];
  for (const g of currentMathResult.groups || []) {
    if (g.statsRedacted || !Array.isArray(g.statementStats)) continue;
    const gs = g.statementStats.find((x) => x.sid === spotlightSid);
    if (!gs || gs.seen <= 0) continue;
    const dot = el("span", { class: "dot" });
    dot.style.backgroundColor = groupColor(g.id);
    const card = el("div", { class: "spotlight-group-chip" }, [
      el("span", { class: "spotlight-group-head" }, [
        dot,
        el("strong", { text: t("r.groupChip", { label: g.label, size: formatNumber(g.size) }) }),
      ]),
      el("span", {
        class: "tally-chip",
        text: t("r.tallyShort", {
          a: formatNumber(gs.agrees),
          d: formatNumber(gs.disagrees),
          p: formatNumber(gs.passes),
          n: formatNumber(gs.seen),
        }),
      }),
    ]);
    groupNodes.push(card);
  }

  const cardChildren = [header, quoteNode, bar, countsRow];
  if (groupNodes.length > 0) {
    cardChildren.push(el("div", { class: "spotlight-groups" }, groupNodes));
  }

  const dialogCard = el("div", { class: "card spotlight-card" }, cardChildren);
  modal.replaceChildren(dialogCard);
  show(modal, true);
  closeBtn.focus();
}

function openSpotlight(sid) {
  spotlightSid = Number(sid);
  renderSpotlight();
}

function closeSpotlight() {
  if (spotlightSid === null) return;
  spotlightSid = null;
  renderSpotlight();
}

document.getElementById("present-mode-toggle")?.addEventListener("click", () => {
  setPresentMode(!presentMode);
  stageUrlSync();
});

document.getElementById("present-exit")?.addEventListener("click", () => {
  setPresentMode(false);
  stageUrlSync();
});

document.getElementById("present-refresh")?.addEventListener("click", () => {
  refresh({ force: true }).catch((e) => fail(e.message));
});

document.getElementById("present-theme-toggle")?.addEventListener("click", () => {
  setPresentTheme(presentTheme === "dark" ? "light" : "dark");
});

document.getElementById("present-prev")?.addEventListener("click", () => stepPresenter(-1));
document.getElementById("present-next")?.addEventListener("click", () => stepPresenter(1));

for (const stageBtn of document.querySelectorAll(".stage-pill")) {
  stageBtn.addEventListener("click", () => {
    const s = stageBtn.getAttribute("data-stage");
    if (s) setPresentStage(s);
  });
}

document.getElementById("statement-spotlight")?.addEventListener("click", (event) => {
  if (event.target.id === "statement-spotlight") {
    closeSpotlight();
  }
});

document.addEventListener("keydown", (event) => {
  if (!presentMode) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const tag = event.target?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

  if (spotlightSid !== null) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeSpotlight();
    } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const allStats = (currentMathResult?.statementStats || []).slice().sort((a, b) => a.sid - b.sid);
      const idx = allStats.findIndex((s) => s.sid === spotlightSid);
      if (idx >= 0) {
        const nextIdx = event.key === "ArrowRight" ? idx + 1 : idx - 1;
        if (nextIdx >= 0 && nextIdx < allStats.length) openSpotlight(allStats[nextIdx].sid);
      }
    }
    return;
  }

  if (event.key === "ArrowRight" || event.key === "PageDown") {
    event.preventDefault();
    stepPresenter(1);
  } else if (event.key === "ArrowLeft" || event.key === "PageUp") {
    event.preventDefault();
    stepPresenter(-1);
  } else if (event.key >= "1" && event.key <= "5") {
    event.preventDefault();
    setPresentStage(PRESENT_STAGES[Number(event.key) - 1]);
  } else if (event.key === "0" || event.key === "u" || event.key === "U") {
    event.preventDefault();
    if (presentStage !== "map") setPresentStage("map");
    reportMap.selectGroup(null);
  } else if (/^[a-eA-E]$/.test(event.key)) {
    const gIds = reportMap.getGroupIds();
    const gIdx = event.key.toUpperCase().charCodeAt(0) - 65;
    if (gIdx >= 0 && gIdx < gIds.length) {
      event.preventDefault();
      if (presentStage !== "map") setPresentStage("map");
      reportMap.selectGroup(gIds[gIdx]);
    }
  } else if (event.key === "t" || event.key === "T") {
    event.preventDefault();
    setPresentTheme(presentTheme === "dark" ? "light" : "dark");
  } else if (event.key === "r" || event.key === "R") {
    event.preventDefault();
    refresh({ force: true }).catch((e) => fail(e.message));
  } else if (event.key === "Escape") {
    event.preventDefault();
    if (presentStage !== "map") setPresentStage("map");
    reportMap.selectGroup(null);
  }
});

(async () => {
  const params = new URLSearchParams(location.search);
  const initialStage = params.get("stage") || "map";
  presentTheme = params.get("theme") === "dark" ? "dark" : "light";
  setPresentMode(params.get("present") === "1", { stage: initialStage });

  if (!convId) return fail(t("app.badUrl"));
  try {
    await refresh();
    setInterval(() => {
      if (!document.hidden) refresh().catch(() => {});
    }, 30000);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) refresh().catch(() => {});
    });
  } catch (error) {
    fail(error.message);
  }
})();
