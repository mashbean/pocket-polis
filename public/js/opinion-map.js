import { accessibleTextColor, el, groupColor, show } from "./common.js";
import { lang, t } from "./i18n.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const CANVAS_THRESHOLD = 400;
const W = 860;
const H = 520;
const MAP_PAD = 56;
const EMPTY_MAP = new Map();

function isZhLocale() {
  return lang === "zh" || lang === "zh-TW" || lang === "zh-CN";
}

function formatCount(value) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return String(value ?? 0);
  try {
    return num.toLocaleString(lang === "en" ? "en-US" : lang === "zh" ? "zh-TW" : lang);
  } catch {
    return String(num);
  }
}

function tf(key, fallbackZh, fallbackEn, vars = {}) {
  const val = t(key, vars);
  if (val !== key) return val;
  let out = isZhLocale() ? fallbackZh : fallbackEn;
  for (const [k, v] of Object.entries(vars)) {
    const replacement = String(v);
    out = out.replaceAll(`{${k}}`, () => replacement);
  }
  return out;
}

/** 某方向的共識短名單全數列出時，註明還有幾則與最後一則同分而未列出。 */
function tiedNote(consensus, listedSids) {
  const listed = new Set(listedSids);
  let hidden = 0;
  for (const direction of ["agree", "disagree"]) {
    const shown = consensus?.[direction] ?? [];
    if (!shown.every((c) => listed.has(c.sid))) continue;
    hidden += (consensus?.tied?.[direction] ?? []).filter((c) => !listed.has(c.sid)).length;
  }
  return hidden > 0 ? el("p", { class: "muted", text: t("r.tiedMore", { n: hidden }) }) : null;
}

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  return node;
}

/**
 * Project a participant's local votes into 2D opinion space using the public pcaModel.
 * Works starting from `minVotes` (default 1) so voters see where they land immediately.
 */
export function projectLocalParticipant(votesObj, model, minVotes = 1, inclusionThreshold = 1) {
  if (
    !votesObj ||
    !model ||
    !Array.isArray(model.sids) ||
    model.sids.length === 0 ||
    !Array.isArray(model.colMeans) ||
    !Array.isArray(model.comp1) ||
    !Array.isArray(model.comp2)
  ) {
    return null;
  }
  const sids = model.sids;
  let nVoted = 0;
  let x = 0;
  let y = 0;
  for (let j = 0; j < sids.length; j++) {
    const key = String(sids[j]);
    if (!Object.prototype.hasOwnProperty.call(votesObj, key)) continue;
    const v = votesObj[key];
    if (v !== 1 && v !== -1 && v !== 0) continue;
    nVoted++;
    const centered = v - model.colMeans[j];
    x += centered * model.comp1[j];
    y += centered * model.comp2[j];
  }
  const required = Number.isFinite(minVotes) ? Math.max(1, minVotes) : 1;
  if (nVoted < required || nVoted === 0) return null;

  const scale = Math.sqrt(sids.length / nVoted);
  const px = x * scale;
  const py = y * scale;

  let group = 0;
  if (Array.isArray(model.groupCenters) && model.groupCenters.length > 0) {
    let bestDist = Infinity;
    for (let g = 0; g < model.groupCenters.length; g++) {
      const center = model.groupCenters[g];
      if (!center) continue;
      const dx = px - center[0];
      const dy = py - center[1];
      const dist = dx * dx + dy * dy;
      if (dist < bestDist) {
        bestDist = dist;
        group = g;
      }
    }
  }
  const threshold = Number.isFinite(inclusionThreshold) ? Math.max(1, inclusionThreshold) : 1;
  return { x: px, y: py, group, nVoted, tentative: nVoted < threshold };
}

/** Andrew monotone chain convex hull. */
function convexHull(points) {
  if (points.length <= 2) return points.slice();
  const sorted = points.slice().sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/** Outward-padded smooth closed path for clickable group clouds. */
function hullPath(points, padding) {
  if (points.length < 3) return null;
  const hull = convexHull(points);
  if (hull.length < 3) return null;

  let sx = 0;
  let sy = 0;
  for (let i = 0; i < hull.length; i++) {
    sx += hull[i].x;
    sy += hull[i].y;
  }
  const cx = sx / hull.length;
  const cy = sy / hull.length;

  const expanded = hull.map((p) => {
    const dx = p.x - cx;
    const dy = p.y - cy;
    const d = Math.hypot(dx, dy) || 1;
    return { x: p.x + (dx / d) * padding, y: p.y + (dy / d) * padding };
  });

  const n = expanded.length;
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  let d = "";
  for (let i = 0; i < n; i++) {
    const cur = expanded[i];
    const next = expanded[(i + 1) % n];
    const m = mid(cur, next);
    if (i === 0) {
      const prev = expanded[n - 1];
      const m0 = mid(prev, cur);
      d += `M ${m0.x.toFixed(1)} ${m0.y.toFixed(1)} `;
    }
    d += `Q ${cur.x.toFixed(1)} ${cur.y.toFixed(1)}, ${m.x.toFixed(1)} ${m.y.toFixed(1)} `;
  }
  return `${d}Z`;
}

function drawCanvasDots(canvas, points, toScreen, w, h, selectedGroupId = null) {
  const dpr = Math.max(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const surfaceColor =
    getComputedStyle(document.body || document.documentElement).getPropertyValue("--surface").trim() || "#ffffff";
  const groupColors = new Map();
  const radius = points.length > 900 ? 4.2 : 5.0;

  ctx.lineWidth = 1.2;
  ctx.strokeStyle = surfaceColor;

  const passes = selectedGroupId === null ? [null] : [false, true];
  for (const wantSelected of passes) {
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const isSelected = selectedGroupId === null || p.group === selectedGroupId;
      if (wantSelected !== null && isSelected !== wantSelected) continue;
      let color = groupColors.get(p.group);
      if (!color) {
        color = groupColor(p.group);
        groupColors.set(p.group, color);
      }
      const pos = toScreen(p);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
      ctx.globalAlpha = selectedGroupId === null ? 0.85 : isSelected ? 0.92 : 0.44;
      ctx.fillStyle = color;
      ctx.fill();
      ctx.globalAlpha = selectedGroupId === null ? 0.92 : isSelected ? 0.96 : 0.5;
      ctx.stroke();
    }
  }
}

function clampYouScreen(pos, w, h) {
  return {
    x: Math.max(24, Math.min(w - 24, pos.x)),
    y: Math.max(36, Math.min(h - 24, pos.y)),
  };
}

function computeViewport(points, w, h, pad) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  return {
    w,
    h,
    toScreen: (p) => ({
      x: spanX > 0 ? pad + ((p.x - minX) / spanX) * (w - 2 * pad) : w / 2,
      y: spanY > 0 ? h - pad - ((p.y - minY) / spanY) * (h - 2 * pad) : h / 2,
    }),
  };
}

function isGenericPortrait(portrait, gSize) {
  if (!portrait) return true;
  const summary = String(portrait.summary || "").trim();
  const title = String(portrait.title || "").trim();
  if (!summary) return true;
  if (
    new RegExp(`^${gSize}\\s+(participants|位參與者)`).test(summary) ||
    /^Group [A-E] Perspective$/i.test(title) ||
    /^第\s*[A-E]\s*群觀點$/.test(title)
  ) {
    return true;
  }
  return false;
}

export function createOpinionMapController(options) {
  const {
    mapContainer,
    legendContainer,
    inspectorContainer,
    statusNode = null,
    downsampledNote = null,
    getStatementsMap = () => EMPTY_MAP,
    onCitationClick = null,
    onSelectChange = null,
    canvasClass = "map-canvas",
  } = options;

  let mathResult = null;
  let you = null;
  let synthesis = null;
  let selectedGroupId = null;
  let viewport = null;
  let svgNode = null;
  let canvasNodeRef = null;
  let youMarkerEl = null;
  let youWasVisible = false;
  let renderedStamp = "";

  function colorSchemeKey() {
    const bodyTheme = document.body?.dataset?.presentTheme || "";
    const darkMedia = window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ? "dark" : "light";
    return `${darkMedia}:${bodyTheme}`;
  }

  function findGlobalStat(sid) {
    return mathResult?.statementStats?.find((s) => s.sid === sid) || null;
  }

  function findGroupStat(group, sid) {
    if (!group || group.statsRedacted || !Array.isArray(group.statementStats)) return null;
    return group.statementStats.find((s) => s.sid === sid) || null;
  }

  function makeTallyPill(stat) {
    if (!stat || !Number.isFinite(stat.seen) || stat.seen <= 0) return null;
    return el("span", {
      class: "tally-chip",
      text: tf("r.tallyShort", "{a} 同意 · {d} 不同意 · {p} 略過／{n}", "{a} agree · {d} disagree · {p} pass / {n}", {
        a: formatCount(stat.agrees ?? 0),
        d: formatCount(stat.disagrees ?? 0),
        p: formatCount(stat.passes ?? 0),
        n: formatCount(stat.seen),
      }),
    });
  }

  function bindCardClick(item, sid) {
    if (!onCitationClick || !sid) return;
    item.classList.add("is-clickable");
    item.addEventListener("click", (event) => {
      if (event.target.closest("button")) return;
      onCitationClick(sid);
    });
  }

  function repTagNode(pPct, dirText, xRatio) {
    const full = t("r.repLine", { p: pPct, dir: dirText, x: xRatio });
    const sep = full.search(/\s*[（(]/);
    if (sep <= 0) {
      return el("span", { class: "tag", text: full });
    }
    return [full.slice(0, sep), full.slice(sep)];
  }

  function makeCitationChip(sid) {
    const btn = el("button", {
      type: "button",
      class: "sid-chip",
      text: `#${sid}`,
      "aria-label": `${t("r.evidenceQuote")} #${sid}`,
    });
    btn.addEventListener("click", () => onCitationClick(sid));
    return btn;
  }

  function positionYouMarker() {
    if (!youMarkerEl || !viewport) return;
    if (!you) {
      show(youMarkerEl, false);
      youWasVisible = false;
      return;
    }
    const screen = clampYouScreen(viewport.toScreen(you), viewport.w, viewport.h);
    const tx = `translate(${screen.x.toFixed(1)}px, ${screen.y.toFixed(1)}px)`;
    if (!youWasVisible) {
      youMarkerEl.style.transition = "none";
      show(youMarkerEl, true);
      youMarkerEl.style.transform = tx;
      requestAnimationFrame(() => {
        if (youMarkerEl) youMarkerEl.style.transition = "";
      });
      youWasVisible = true;
    } else {
      show(youMarkerEl, true);
      youMarkerEl.style.transform = tx;
    }
  }

  function buildYouMarker() {
    const g = svgEl("g", { class: "you-marker hidden", "aria-hidden": "true" });
    const pulse = svgEl("circle", { cx: "0", cy: "0", r: "14", class: "you-pulse" });
    const dot = svgEl("circle", { cx: "0", cy: "0", r: "6.5", class: "you-dot" });
    const labelText = t("r.you");
    const pillW = Math.max(30, labelText.length * 9 + 18);
    const labelBg = svgEl("rect", {
      x: (-pillW / 2).toFixed(1),
      y: "-32",
      width: pillW.toFixed(1),
      height: "21",
      rx: "10.5",
      class: "you-label-bg",
    });
    const text = svgEl("text", {
      x: "0",
      y: "-17.5",
      "text-anchor": "middle",
      class: "you-label-text",
    });
    text.textContent = labelText;
    g.append(pulse, dot, labelBg, text);
    return g;
  }

  function syncSelectionVisuals() {
    if (svgNode) {
      svgNode.classList.toggle("has-selection", selectedGroupId !== null);
      for (const node of svgNode.querySelectorAll(".map-cluster")) {
        const gid = Number(node.getAttribute("data-group-id"));
        const isSel = selectedGroupId === gid;
        node.classList.toggle("is-selected", isSel);
        node.setAttribute("aria-pressed", String(isSel));
      }
      for (const badge of svgNode.querySelectorAll(".map-cluster-badge")) {
        const gid = Number(badge.getAttribute("data-group-id"));
        const isSel = selectedGroupId === gid;
        badge.classList.toggle("is-selected", isSel);
        const color = badge.getAttribute("data-color") || groupColor(gid);
        const fg = accessibleTextColor(color);
        const bg = badge.querySelector(".cluster-chip-bg");
        const dot = badge.querySelector(".cluster-chip-dot");
        const txt = badge.querySelector(".cluster-chip-text");
        if (bg) bg.setAttribute("fill", isSel ? color : "var(--surface)");
        if (dot) dot.setAttribute("fill", isSel ? fg : color);
        if (txt) txt.setAttribute("fill", isSel ? fg : "var(--text)");
      }
      for (const dot of svgNode.querySelectorAll("circle.dot")) {
        const gid = Number(dot.getAttribute("data-group-id"));
        const isDimmed = selectedGroupId !== null && gid !== selectedGroupId;
        dot.classList.toggle("is-dimmed", isDimmed);
      }
    }
    if (canvasNodeRef && viewport && Array.isArray(mathResult?.points)) {
      drawCanvasDots(canvasNodeRef, mathResult.points, viewport.toScreen, W, H, selectedGroupId);
    }
    if (legendContainer) {
      for (const pill of legendContainer.querySelectorAll(".legend-pill")) {
        const raw = pill.getAttribute("data-group-id");
        const isSel = raw === "" ? selectedGroupId === null : Number(raw) === selectedGroupId;
        pill.classList.toggle("is-selected", isSel);
        pill.setAttribute("aria-pressed", String(isSel));
      }
    }
  }

  function renderStatus() {
    if (!statusNode) return;
    if (!mathResult || !Array.isArray(mathResult.points) || mathResult.points.length === 0) {
      statusNode.textContent = "";
      show(statusNode, false);
      return;
    }
    if (!you) {
      if (document.body?.classList.contains("present-mode")) {
        statusNode.textContent = "";
        show(statusNode, false);
        return;
      }
      statusNode.textContent = tf(
        "m.voteToAppear",
        "投下第一票後，地圖會即時顯示「你」所在的位置。",
        "Cast a vote to see where you land on the map.",
      );
      show(statusNode, true);
      return;
    }
    const matchedGroup = mathResult.groups?.find((g) => g.id === you.group);
    const label = matchedGroup?.label || "A";
    const voted = formatCount(you.nVoted ?? 1);
    statusNode.textContent = you.tentative
      ? tf(
          "m.youTentative",
          "已依你目前的 {voted} 票暫時定位在第 {label} 群（繼續投票會即時移動）。",
          "Early placement in Group {label} after {voted} vote(s) — keeps updating live as you vote.",
          { label, voted },
        )
      : tf(
          "m.youCluster",
          "你的位置在第 {label} 群（已投 {voted} 票）。",
          "You are placed in Group {label} ({voted} votes).",
          { label, voted },
        );
    show(statusNode, true);
  }

  function renderLegend() {
    if (!legendContainer) return;
    legendContainer.replaceChildren();
    if (!mathResult || !Array.isArray(mathResult.points) || mathResult.points.length === 0) return;

    const uncommonBtn = el(
      "button",
      {
        type: "button",
        class: "legend-pill uncommon-pill",
        "data-group-id": "",
        "aria-pressed": String(selectedGroupId === null),
      },
      [
        el("span", { class: "pill-spark", text: "✦" }),
        tf("m.uncommonGround", "罕見共識", "Uncommon ground"),
      ],
    );
    uncommonBtn.addEventListener("click", () => selectGroup(null));
    legendContainer.append(uncommonBtn);

    const isPresent = Boolean(document.body?.classList.contains("present-mode"));
    for (const g of mathResult.groups || []) {
      const dot = el("span", { class: "dot" });
      dot.style.backgroundColor = groupColor(g.id);
      const isYou = Boolean(you && you.group === g.id);
      const children = [
        dot,
        t(isPresent ? "r.groupChip" : "r.groupLabel", { label: g.label, size: formatCount(g.size) }),
        isYou ? el("span", { class: "you-pill-tag", text: t("r.you") }) : null,
      ];
      const pill = el(
        "button",
        {
          type: "button",
          class: "legend-pill",
          "data-group-id": String(g.id),
          "aria-pressed": String(selectedGroupId === g.id),
        },
        children,
      );
      pill.addEventListener("click", () => selectGroup(selectedGroupId === g.id ? null : g.id));
      legendContainer.append(pill);
    }
    syncSelectionVisuals();
  }

  function renderUncommonInspector(stmtMap) {
    const header = el("div", { class: "map-inspector-header" }, [
      el("div", {}, [
        el("h3", {
          text: `✦ ${tf("m.uncommonGround", "罕見共識", "Uncommon ground")}`,
        }),
        el("p", {
          class: "muted map-inspector-sub",
          text: mathResult?.k === 1 ? t("r.singleGroup") : tf(
            "m.uncommonHint",
            "不同立場群組之間依然共同認同的原則與意見。",
            "Principles and statements shared across otherwise divided groups.",
          ),
        }),
      ]),
    ]);

    const bodyNodes = [];
    const cg = synthesis?.status === "ready" ? synthesis.commonGround : null;
    if (cg && Array.isArray(cg.keyPoints) && cg.keyPoints.length > 0) {
      if (cg.summary) {
        bodyNodes.push(el("p", { class: "cg-summary lead-text", text: cg.summary }));
      }
      const isPresent = Boolean(document.body?.classList.contains("present-mode"));
      const list = el("div", { class: "inspector-points-list" });
      for (const kp of cg.keyPoints) {
        const dir = kp.direction === "disagree" ? "disagree" : "agree";
        const tagText = dir === "disagree" ? t("r.mostlyDisagree") : t("r.mostlyAgree");
        const primarySid = Array.isArray(kp.citedStatementIds) && kp.citedStatementIds.length > 0
          ? kp.citedStatementIds[0]
          : null;
        const primaryStmt = primarySid ? stmtMap.get(primarySid) : null;
        const useFullPrimaryTitle =
          kp.citedStatementIds?.length === 1 &&
          Boolean(primaryStmt?.text) &&
          (synthesis?.generationMode === "deterministic" ||
            (Boolean(kp.title) &&
              primaryStmt.text.length > kp.title.length &&
              primaryStmt.text.startsWith(kp.title)));
        const pointTitle = useFullPrimaryTitle ? primaryStmt.text : kp.title;
        const bodyDesc =
          isPresent && kp.citedStatementIds?.length === 1 && primaryStmt?.text && !useFullPrimaryTitle
            ? primaryStmt.text
            : kp.description;
        const cites =
          onCitationClick && Array.isArray(kp.citedStatementIds) && kp.citedStatementIds.length > 0
            ? el("div", { class: "citations-row" }, [
                ...kp.citedStatementIds.map(makeCitationChip),
                makeTallyPill(findGlobalStat(primarySid)),
              ])
            : primarySid
              ? el("div", { class: "citations-row" }, [makeTallyPill(findGlobalStat(primarySid))])
              : null;
        const item = el("div", { class: "inspector-point-item" }, [
          el("div", { class: "cg-point-header" }, [
            el("strong", { dir: "auto", text: pointTitle }),
            el("span", { class: `tag ${dir}`, text: tagText }),
          ]),
          bodyDesc ? el("p", { class: "muted", dir: "auto", text: bodyDesc }) : null,
          cites,
        ]);
        bindCardClick(item, primarySid);
        list.append(item);
      }
      bodyNodes.push(list, tiedNote(mathResult?.consensus, cg.keyPoints.flatMap((kp) => kp.citedStatementIds ?? [])));
    } else {
      const agrees = Array.isArray(mathResult?.consensus?.agree) ? mathResult.consensus.agree : [];
      const disagrees = Array.isArray(mathResult?.consensus?.disagree) ? mathResult.consensus.disagree : [];
      const entries = [
        ...agrees.map((c) => ({ ...c, cls: "agree", label: t("r.mostlyAgree") })),
        ...disagrees.map((c) => ({ ...c, cls: "disagree", label: t("r.mostlyDisagree") })),
      ].slice(0, 5);
      if (entries.length > 0) {
        const list = el("div", { class: "inspector-points-list" });
        for (const entry of entries) {
          const st = stmtMap.get(entry.sid);
          const pct = `${Math.round(entry.prob * 100)}%`;
          const dirCls = entry.cls === "disagree" ? "stance-disagree" : "stance-agree";
          const item = el("div", { class: `inspector-point-item inspector-stmt-card ${dirCls}` }, [
            el("div", { class: "inspector-stmt-line" }, [
              el("span", { dir: "auto", text: st ? st.text : `#${entry.sid}` }),
            ]),
            el("div", { class: "statement-meta-row" }, [
              el("span", { class: `tag ${entry.cls}`, text: `${entry.label} ${pct}` }),
              onCitationClick ? makeCitationChip(entry.sid) : null,
              makeTallyPill(findGlobalStat(entry.sid)),
            ]),
          ]);
          bindCardClick(item, entry.sid);
          list.append(item);
        }
        bodyNodes.push(list, tiedNote(mathResult.consensus, entries.map((entry) => entry.sid)));
      } else {
        const bridges = Array.isArray(mathResult?.bridging?.statements)
          ? mathResult.bridging.statements.filter((s) => s.score > 0).slice(0, 4)
          : [];
        if (bridges.length > 0) {
          const list = el("div", { class: "inspector-points-list" });
          for (const b of bridges) {
            const st = stmtMap.get(b.sid);
            const score = (b.score >= 0 ? "+" : "") + b.score.toFixed(2);
            const item = el("div", { class: "inspector-point-item" }, [
              el("div", { class: "inspector-stmt-line" }, [
                el("span", { dir: "auto", text: st ? st.text : `#${b.sid}` }),
              ]),
              el("div", { class: "statement-meta-row" }, [
                el("span", { class: "tag agree", text: t("r.bridgingScore", { score }) }),
                onCitationClick ? makeCitationChip(b.sid) : null,
                makeTallyPill(findGlobalStat(b.sid)),
              ]),
            ]);
            bindCardClick(item, b.sid);
            list.append(item);
          }
          bodyNodes.push(list);
        } else {
          bodyNodes.push(el("p", { class: "muted", text: t("r.consensusEmpty") }));
        }
      }
    }

    const diverseSub = buildDiverseTensionsSubSection(stmtMap);
    if (diverseSub) bodyNodes.push(diverseSub);

    return el(
      "div",
      { class: "card map-inspector-card mode-uncommon", "data-mode": "uncommon-ground" },
      [header, ...bodyNodes],
    );
  }

  function buildDiverseTensionsSubSection(stmtMap) {
    const dt = mathResult?.diverseTensions;
    if (!dt || !Array.isArray(dt.stances) || dt.stances.length === 0) return null;
    const count = dt.stances.length;
    const pct = Math.round((dt.coverageRatio || 0) * 100);
    const covText = tf(
      "r.diverseTensionsCoverage",
      "精選 {count} 則立場 · 涵蓋 {pct}%（{covered}／{total} 人）",
      "{count} stances · covers {pct}% ({covered}/{total} placed)",
      {
        count: formatCount(count),
        pct: formatCount(pct),
        covered: formatCount(dt.coveredCount),
        total: formatCount(dt.nParticipants),
      },
    );

    const subHeader = el("div", { class: "inspector-sub-header" }, [
      el("h4", {
        text: `◈ ${tf("r.diverseTensionsTitle", "多元張力光譜", "Diverse tension spectrum")}`,
      }),
      el("span", { class: "badge diverse-coverage-badge", text: covText }),
    ]);

    const hint = el("p", {
      class: "muted map-inspector-sub",
      text: tf(
        "r.diverseTensionsHint",
        "不依賴分群切塊，以 DiverseBJR (arXiv:2602.15439) 挑出互不重複的分歧立場，與跨群共識互補。",
        "Selected directly from contested statements via DiverseBJR (arXiv:2602.15439) without cluster slicing, complementing uncommon ground.",
      ),
    });

    const list = el("div", { class: "inspector-points-list" });
    for (const stance of dt.stances) {
      const stmt = stmtMap.get(stance.sid);
      const globalStat = findGlobalStat(stance.sid) || {
        agrees: stance.agrees,
        disagrees: stance.disagrees,
        passes: stance.passes,
        seen: stance.seen,
      };
      const seen = Math.max(1, globalStat.seen || 1);
      const dirVotes = stance.direction === "agree" ? globalStat.agrees : globalStat.disagrees;
      const dirPct = Math.round((dirVotes / seen) * 100);
      const dirTagText =
        stance.direction === "agree"
          ? tf("r.stanceAgree", "同意立場 · {pct}%", "Agree stance · {pct}%", { pct: formatCount(dirPct) })
          : tf("r.stanceDisagree", "不同意立場 · {pct}%", "Disagree stance · {pct}%", { pct: formatCount(dirPct) });
      const dirCls = stance.direction === "disagree" ? "stance-disagree" : "stance-agree";
      const bar = el("div", { class: "vote-bar inspector-vote-bar" });
      for (const [cls, n] of [
        ["agree", globalStat.agrees],
        ["disagree", globalStat.disagrees],
        ["pass", globalStat.passes],
      ]) {
        const seg = el("div", { class: cls });
        seg.style.width = `${(n / seen) * 100}%`;
        bar.append(seg);
      }
      const item = el("div", { class: `inspector-point-item inspector-stmt-card ${dirCls}` }, [
        el("div", { class: "inspector-stmt-line" }, [
          el("span", { dir: "auto", text: stmt ? stmt.text : `#${stance.sid}` }),
        ]),
        el("div", { class: "statement-meta-row" }, [
          el("span", { class: `tag ${stance.direction}`, text: dirTagText }),
          onCitationClick ? makeCitationChip(stance.sid) : null,
          makeTallyPill(globalStat),
        ]),
        bar,
      ]);
      bindCardClick(item, stance.sid);
      list.append(item);
    }

    return el("div", { class: "inspector-subsection inspector-diverse-sub" }, [
      subHeader,
      hint,
      list,
    ]);
  }

  function renderGroupInspector(group, stmtMap) {
    const color = groupColor(group.id);
    const isYouGroup = Boolean(you && you.group === group.id);
    const heading = el("h3", {
      text: t("r.groupLabel", { label: group.label, size: formatCount(group.size) }),
    });
    heading.style.color = color;

    const backBtn = el("button", {
      type: "button",
      class: "pill-toggle",
      text: tf("m.backToUncommon", "回到罕見共識", "Show uncommon ground"),
    });
    backBtn.addEventListener("click", () => selectGroup(null));

    const headerActions = el("div", { class: "map-inspector-actions" }, [
      isYouGroup
        ? el("span", { class: "badge your-group-badge", text: tf("m.yourGroup", "你的群組", "Your group") })
        : null,
      backBtn,
    ]);

    const header = el("div", { class: "map-inspector-header" }, [heading, headerActions]);
    const bodyNodes = [];

    if (group.statsRedacted) {
      bodyNodes.push(el("p", { class: "muted", text: t("r.groupTooSmall") }));
    } else {
      const portrait =
        synthesis?.status === "ready" && Array.isArray(synthesis.groupPortraits)
          ? synthesis.groupPortraits.find((p) => p.groupId === group.id)
          : null;
      if (portrait && !isGenericPortrait(portrait, group.size)) {
        if (portrait.title) {
          bodyNodes.push(el("p", { class: "lead-text inspector-portrait-title", text: portrait.title }));
        }
        if (portrait.summary) {
          bodyNodes.push(el("p", { class: "portrait-summary", text: portrait.summary }));
        }
      }

      const reps = Array.isArray(group.representative) ? group.representative.slice(0, 4) : [];
      if (reps.length > 0) {
        const list = el("div", { class: "inspector-points-list" });
        for (const r of reps) {
          const st = stmtMap.get(r.sid);
          const groupTally = findGroupStat(group, r.sid);
          const tally = groupTally || findGlobalStat(r.sid);
          const rawCount = r.direction === "agree" ? groupTally?.agrees : groupTally?.disagrees;
          const rawPct = groupTally && groupTally.seen > 0
            ? Math.round((rawCount / groupTally.seen) * 100)
            : Math.round(r.prob * 100);
          const dirText = r.direction === "agree" ? t("r.agreeWord") : t("r.disagreeWord");
          const parts = repTagNode(rawPct, dirText, r.repness.toFixed(1));
          const tagEl = Array.isArray(parts)
            ? el("span", { class: `tag ${r.direction}` }, [
                el("span", { class: "rep-main", text: parts[0] }),
                el("span", { class: "rep-ratio", text: parts[1] }),
              ])
            : el("span", {
                class: `tag ${r.direction}`,
                text: t("r.repLine", { p: rawPct, dir: dirText, x: r.repness.toFixed(1) }),
              });
          const dirCls = r.direction === "disagree" ? "stance-disagree" : "stance-agree";
          const item = el("div", { class: `inspector-point-item inspector-stmt-card ${dirCls}` }, [
            el("div", { class: "inspector-stmt-line" }, [
              el("span", { dir: "auto", text: st ? st.text : `#${r.sid}` }),
            ]),
            el("div", { class: "statement-meta-row" }, [
              tagEl,
              onCitationClick ? makeCitationChip(r.sid) : null,
              makeTallyPill(tally),
            ]),
          ]);
          bindCardClick(item, r.sid);
          list.append(item);
        }
        bodyNodes.push(list);
      } else if (bodyNodes.length === 0) {
        bodyNodes.push(el("p", { class: "muted", text: t("r.groupNone") }));
      }
    }

    const card = el(
      "div",
      {
        class: "card map-inspector-card mode-group",
        "data-mode": "group",
        "data-group-id": String(group.id),
      },
      [header, ...bodyNodes],
    );
    card.style.borderInlineStartColor = color;
    return card;
  }

  function renderInspector() {
    if (!inspectorContainer) return;
    inspectorContainer.replaceChildren();
    if (!mathResult || !Array.isArray(mathResult.points) || mathResult.points.length === 0) return;

    const stmtMap = getStatementsMap() || EMPTY_MAP;
    const selectedGroup =
      selectedGroupId !== null ? mathResult.groups?.find((g) => g.id === selectedGroupId) ?? null : null;

    inspectorContainer.append(
      selectedGroup ? renderGroupInspector(selectedGroup, stmtMap) : renderUncommonInspector(stmtMap),
    );
  }

  function selectGroup(groupId) {
    const next = groupId === null || groupId === undefined ? null : Number(groupId);
    if (next !== null && (!mathResult?.groups || !mathResult.groups.some((g) => g.id === next))) {
      selectedGroupId = null;
    } else {
      selectedGroupId = next;
    }
    syncSelectionVisuals();
    renderInspector();
    if (typeof onSelectChange === "function") onSelectChange(selectedGroupId);
  }

  function renderMapGeometry() {
    if (!mapContainer) return;
    mapContainer.replaceChildren();
    svgNode = null;
    canvasNodeRef = null;
    youMarkerEl = null;
    youWasVisible = false;
    viewport = null;

    if (!mathResult || !Array.isArray(mathResult.points) || mathResult.points.length === 0) {
      mapContainer.append(el("p", { class: "muted card", text: t("r.mapEmpty") }));
      if (downsampledNote) show(downsampledNote, false);
      renderLegend();
      renderStatus();
      renderInspector();
      return;
    }

    const w = W;
    const h = H;
    viewport = computeViewport(mathResult.points, w, h, MAP_PAD);
    const useCanvas = mathResult.points.length > CANVAS_THRESHOLD;

    const svg = svgEl("svg", {
      viewBox: `0 0 ${w} ${h}`,
      class: useCanvas ? "map-svg map-svg-overlay" : "map-svg",
      role: "img",
      "aria-label": t("r.mapTitle"),
    });
    svgNode = svg;

    const title = svgEl("title", {});
    title.textContent = t("r.mapTitle");
    svg.append(title);

    // Preserve soft color clouds (blurred cluster fills + subtle crosshairs).
    const defs = svgEl("defs", {});
    const blur = svgEl("filter", { id: "hull-blur", x: "-30%", y: "-30%", width: "160%", height: "160%" });
    blur.append(svgEl("feGaussianBlur", { stdDeviation: 12 }));
    defs.append(blur);
    svg.append(defs);

    // Layer 0: clickable backdrop -> click outside any cluster shows Uncommon Ground
    const backdrop = svgEl("rect", {
      x: "0",
      y: "0",
      width: w,
      height: h,
      fill: "transparent",
      class: "map-backdrop",
    });
    backdrop.addEventListener("click", () => selectGroup(null));
    svg.append(backdrop);

    const axisColor = "color-mix(in srgb, currentColor 8%, transparent)";
    svg.append(svgEl("line", { x1: w / 2, y1: 16, x2: w / 2, y2: h - 16, stroke: axisColor, "stroke-width": 1, class: "map-axis" }));
    svg.append(svgEl("line", { x1: 16, y1: h / 2, x2: w - 16, y2: h / 2, stroke: axisColor, "stroke-width": 1, class: "map-axis" }));

    // Layer 1: clickable cluster soft clouds
    const groups = Array.isArray(mathResult.groups) ? mathResult.groups : [];
    const groupScreenPts = new Map();
    for (const g of groups) {
      const gPoints = mathResult.points.filter((p) => p.group === g.id).map(viewport.toScreen);
      groupScreenPts.set(g.id, gPoints);
      const color = groupColor(g.id);
      const clusterGroup = svgEl("g", {
        class: "map-cluster",
        "data-group-id": String(g.id),
        role: "button",
        tabindex: "0",
        "aria-pressed": String(selectedGroupId === g.id),
        "aria-label": t("r.groupLabel", { label: g.label, size: formatCount(g.size) }),
      });
      const d = hullPath(gPoints, 26);
      if (d) {
        const path = svgEl("path", {
          d,
          fill: color,
          stroke: color,
          filter: "url(#hull-blur)",
          class: "cluster-hull",
        });
        clusterGroup.append(path);
      } else if (Array.isArray(g.center)) {
        const c = viewport.toScreen({ x: g.center[0], y: g.center[1] });
        const halo = svgEl("circle", {
          cx: c.x.toFixed(1),
          cy: c.y.toFixed(1),
          r: "34",
          fill: color,
          stroke: color,
          filter: "url(#hull-blur)",
          class: "cluster-hull",
        });
        clusterGroup.append(halo);
      }
      clusterGroup.addEventListener("click", (event) => {
        event.stopPropagation();
        selectGroup(selectedGroupId === g.id ? null : g.id);
      });
      clusterGroup.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectGroup(selectedGroupId === g.id ? null : g.id);
        } else if (event.key === "Escape") {
          selectGroup(null);
        }
      });
      svg.append(clusterGroup);
    }

    // Layer 2: participant dots (SVG for <= 400, high-DPI Canvas under SVG overlay for > 400)
    let canvasNode = null;
    if (useCanvas) {
      canvasNode = el("canvas", { class: canvasClass, "aria-hidden": "true" });
    } else {
      for (let idx = 0; idx < mathResult.points.length; idx++) {
        const pt = viewport.toScreen(mathResult.points[idx]);
        const ptGroup = mathResult.points[idx].group;
        const color = groupColor(ptGroup);
        const circle = svgEl("circle", {
          cx: pt.x.toFixed(1),
          cy: pt.y.toFixed(1),
          r: "5.5",
          fill: color,
          "fill-opacity": "0.85",
          stroke: "var(--surface)",
          "stroke-width": "1.4",
          "data-group-id": String(ptGroup),
          class: "dot",
        });
        circle.style.animationDelay = `${Math.min(idx * 8, 600)}ms`;
        svg.append(circle);
      }
    }

    // Layer 3: clickable high-contrast pill badges (non-occluding + pairwise collision guard)
    if (groups.length > 0) {
      const placedChips = [];
      for (const g of groups) {
        const gPoints = groupScreenPts.get(g.id) || [];
        let centerX = w / 2;
        let topY = h / 2;
        if (gPoints.length > 0) {
          let sumX = 0;
          topY = Infinity;
          for (let i = 0; i < gPoints.length; i++) {
            sumX += gPoints[i].x;
            if (gPoints[i].y < topY) topY = gPoints[i].y;
          }
          centerX = sumX / gPoints.length;
        } else if (Array.isArray(g.center)) {
          const c = viewport.toScreen({ x: g.center[0], y: g.center[1] });
          centerX = c.x;
          topY = c.y;
        }
        const color = groupColor(g.id);
        const label = t("r.groupChip", { label: g.label, size: formatCount(g.size) });
        const chipWidth = Math.max(96, label.length * 8.8 + 40);
        const chipH = 30;
        const chipX = Math.max(chipWidth / 2 + 8, Math.min(w - chipWidth / 2 - 8, centerX));
        let chipY = Math.max(topY - 46, 8);
        for (let guard = 0; guard < 6; guard++) {
          const overlaps = placedChips.some(
            (p) =>
              Math.abs(chipX - p.cx) < (chipWidth + p.w) / 2 + 6 &&
              Math.abs(chipY - p.y) < chipH + 6,
          );
          if (!overlaps) break;
          chipY = Math.max(8, Math.min(h - chipH - 8, chipY + (chipY > h / 2 ? -(chipH + 6) : chipH + 6)));
        }
        placedChips.push({ cx: chipX, y: chipY, w: chipWidth });

        const badgeGroup = svgEl("g", {
          class: "map-cluster-badge",
          "data-group-id": String(g.id),
          "data-color": color,
        });
        const labelRect = svgEl("rect", {
          x: (chipX - chipWidth / 2).toFixed(1),
          y: chipY.toFixed(1),
          width: chipWidth.toFixed(1),
          height: String(chipH),
          rx: String(chipH / 2),
          fill: "var(--surface)",
          stroke: color,
          class: "cluster-chip-bg",
        });
        const dotEl = svgEl("circle", {
          cx: (chipX - chipWidth / 2 + 15).toFixed(1),
          cy: (chipY + chipH / 2).toFixed(1),
          r: "4.5",
          fill: color,
          class: "cluster-chip-dot",
        });
        const labelText = svgEl("text", {
          x: (chipX + 6).toFixed(1),
          y: (chipY + 19.5).toFixed(1),
          "text-anchor": "middle",
          "font-size": "14.5",
          "font-weight": "700",
          fill: "var(--text)",
          class: "cluster-chip-text",
        });
        labelText.textContent = label;
        badgeGroup.append(labelRect, dotEl, labelText);
        badgeGroup.addEventListener("click", (event) => {
          event.stopPropagation();
          selectGroup(selectedGroupId === g.id ? null : g.id);
        });
        svg.append(badgeGroup);
      }
    }

    // Layer 4: smooth "You" marker
    youMarkerEl = buildYouMarker();
    svg.append(youMarkerEl);

    if (canvasNode) {
      canvasNodeRef = canvasNode;
      mapContainer.append(el("div", { class: "map-stage" }, [canvasNode, svg]));
      drawCanvasDots(canvasNode, mathResult.points, viewport.toScreen, w, h, selectedGroupId);
    } else {
      mapContainer.append(svg);
    }

    if (downsampledNote) {
      if (mathResult.pointsDownsampled) {
        downsampledNote.textContent = t("r.mapDownsampled", {
          shown: formatCount(mathResult.points.length),
          total: formatCount(mathResult.pointsTotal || mathResult.nParticipantsClustered),
        });
        show(downsampledNote, true);
      } else {
        show(downsampledNote, false);
      }
    }

    positionYouMarker();
    renderLegend();
    renderStatus();
    renderInspector();
    syncSelectionVisuals();
  }

  return {
    setData(result, nextYou) {
      mathResult = result || null;
      you = nextYou || null;
      if (
        selectedGroupId !== null &&
        (!mathResult?.groups || !mathResult.groups.some((g) => g.id === selectedGroupId))
      ) {
        selectedGroupId = null;
      }
      const nextStamp = mathResult
        ? `${mathResult.computedAt}:${mathResult.points?.length ?? 0}:${mathResult.k}:${colorSchemeKey()}`
        : `empty:${colorSchemeKey()}`;
      if (svgNode && nextStamp === renderedStamp && viewport) {
        positionYouMarker();
        renderLegend();
        renderStatus();
        renderInspector();
        return;
      }
      renderedStamp = nextStamp;
      renderMapGeometry();
    },

    updateYou(localVotes, serverYou = null) {
      const projected =
        projectLocalParticipant(
          localVotes,
          mathResult?.pcaModel,
          1,
          mathResult?.inclusionThreshold ?? 1,
        ) ||
        serverYou ||
        null;
      you = projected;
      positionYouMarker();
      renderLegend();
      renderStatus();
      renderInspector();
    },

    setSynthesis(nextSynthesis) {
      synthesis = nextSynthesis || null;
      renderInspector();
    },

    selectGroup,

    rerenderTheme() {
      renderedStamp = "";
      renderMapGeometry();
    },

    getSelectedGroupId() {
      return selectedGroupId;
    },

    getGroupIds() {
      return (mathResult?.groups || []).map((g) => g.id);
    },
  };
}
