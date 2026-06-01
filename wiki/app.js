/* ============================================================
   Quarq Agent Wiki — single shared runtime
   Injects nav / breadcrumb / TOC / footer, powers search,
   theme toggle, code copy, anchor links, and lazy Mermaid.
   Each page only needs <body data-page="ID"> + its <main> content.
   ============================================================ */
(function () {
  "use strict";

  // ---- Canonical page manifest (single source of truth for nav + links) ----
  // group order defines sidebar order.
  const PAGES = [
    { id: "index",                   title: "Home",                     group: "Overview",          icon: "🏠", blurb: "Project overview, knowledge graph, and quick links." },

    { id: "architecture",            title: "Architecture",             group: "Core",              icon: "🏗️", blurb: "The LangGraph StateGraph: nodes, state, and control flow." },
    { id: "data-flow",               title: "Request Lifecycle",        group: "Core",              icon: "🔀", blurb: "End-to-end trace of one prompt from input to learned memory." },

    { id: "memory-system",           title: "Memory System",            group: "Memory & Retrieval",icon: "🧠", blurb: "Semantic, episodic, and procedural memory layers." },
    { id: "vector-store",            title: "Vector Store (FAISS)",     group: "Memory & Retrieval",icon: "🗂️", blurb: "VectorMemoryManager: FAISS index, embeddings, dedup, persistence." },
    { id: "retrieval-pipeline",      title: "Retrieval Pipeline",       group: "Memory & Retrieval",icon: "🔎", blurb: "HyDE planning, hybrid vector+keyword search, recall modes." },
    { id: "structured-artifacts",    title: "Structured Artifacts",     group: "Memory & Retrieval",icon: "📐", blurb: "Deterministic extractors for tables, lists, blocks, numbers." },
    { id: "learning-pipeline",       title: "Learning Pipeline",        group: "Memory & Retrieval",icon: "📚", blurb: "Background ADD/UPDATE/DELETE memory consolidation." },

    { id: "generation",              title: "Generation & ReAct",       group: "Reasoning",         icon: "✍️", blurb: "Grounded answer synthesis and the tool-calling loop." },
    { id: "temporal-reasoning",      title: "Temporal Reasoning",       group: "Reasoning",         icon: "🕰️", blurb: "The Temporal Truth Protocol: storage vs. event time." },
    { id: "quantitative-reasoning",  title: "Quantitative Reasoning",   group: "Reasoning",         icon: "🔢", blurb: "Numeric attribution, scope checks, exact aggregation." },
    { id: "self-correcting-retrieval", title: "Self-Correcting Retrieval", group: "Reasoning",      icon: "🔁", blurb: "REQUIRED_DATA fallback: search again instead of guessing." },

    { id: "tool-system",             title: "Tool System & Skills",     group: "Capabilities",      icon: "🛠️", blurb: "Progressive skill router and the four bundled skills." },
    { id: "prompts",                 title: "Prompt Catalog",           group: "Capabilities",      icon: "📜", blurb: "The major system prompts that drive each model call." },

    { id: "benchmarks",              title: "Benchmarks & Eval",        group: "Operations",        icon: "📊", blurb: "LongMemEval runners, parallel sharding, cost planning." },
    { id: "api-deployment",          title: "API & Deployment",         group: "Operations",        icon: "🚀", blurb: "Connector gateway, FastAPI worker, config, and CI." },

    { id: "evolution",               title: "Agent Evolution",          group: "Meta",              icon: "🧬", blurb: "How v1 → v2 → v3 → current reshaped the architecture." },
    { id: "surprises",               title: "Surprises & Gotchas",      group: "Meta",              icon: "🤯", blurb: "Clever patterns, sharp edges, and non-obvious decisions." },
    { id: "glossary",                title: "Glossary & Concepts",      group: "Meta",              icon: "🔖", blurb: "Searchable index of every concept in the codebase." },
  ];
  const GROUP_ORDER = ["Overview", "Core", "Memory & Retrieval", "Reasoning", "Capabilities", "Operations", "Meta"];

  const byId = Object.fromEntries(PAGES.map(p => [p.id, p]));
  window.QUARQ_PAGES = PAGES; // exposed for glossary/index helpers

  const here = (document.body.getAttribute("data-page") || "index");
  const cur = byId[here] || byId.index;

  // ---------------------------------------------------------------
  // Sidebar
  // ---------------------------------------------------------------
  function buildSidebar() {
    const aside = document.getElementById("sidebar");
    if (!aside) return;
    let html = `<a class="brand" href="index.html">
      <span class="brand__logo">Q</span>
      <span><span class="brand__name">Quarq Agent</span><br><span class="brand__sub">Codebase Knowledge Base</span></span>
    </a>`;
    for (const g of GROUP_ORDER) {
      const items = PAGES.filter(p => p.group === g);
      if (!items.length) continue;
      html += `<div class="nav-group"><div class="nav-group__title">${g}</div>`;
      for (const p of items) {
        const active = p.id === here ? " active" : "";
        html += `<a class="nav-link${active}" href="${p.id}.html"><span class="ic">${p.icon}</span>${p.title}</a>`;
      }
      html += `</div>`;
    }
    aside.innerHTML = html;
  }

  // ---------------------------------------------------------------
  // Breadcrumb
  // ---------------------------------------------------------------
  function buildBreadcrumb() {
    const bc = document.getElementById("breadcrumb");
    if (!bc) return;
    if (here === "index") {
      bc.innerHTML = `<span class="cur">Home</span>`;
      return;
    }
    bc.innerHTML = `<a href="index.html">Home</a><span class="sep">/</span>` +
      `<span>${cur.group}</span><span class="sep">/</span>` +
      `<span class="cur">${cur.title}</span>`;
  }

  // ---------------------------------------------------------------
  // Footer
  // ---------------------------------------------------------------
  function buildFooter() {
    const f = document.querySelector(".page-footer");
    if (!f) return;
    const idx = PAGES.findIndex(p => p.id === here);
    const prev = idx > 1 ? PAGES[idx - 1] : null; // skip Home as prev target except from first content page
    const next = idx >= 0 && idx < PAGES.length - 1 ? PAGES[idx + 1] : null;
    let nav = "";
    if (prev) nav += `<a href="${prev.id}.html">← ${prev.title}</a>`;
    if (next) nav += `<a href="${next.id}.html" style="margin-left:14px">${next.title} →</a>`;
    f.innerHTML = `<span>Quarq Agent · generated codebase wiki · <a href="index.html">home</a></span><span>${nav}</span>`;
  }

  // ---------------------------------------------------------------
  // Heading anchors + "On this page" TOC + scrollspy
  // ---------------------------------------------------------------
  function buildTOC() {
    const main = document.querySelector("main.content, main");
    const tocEl = document.getElementById("toc");
    if (!main || !tocEl) return;
    const heads = [...main.querySelectorAll("h2, h3")].filter(h => h.id);
    if (heads.length < 2) { tocEl.remove(); return; }
    document.querySelector(".page").classList.add("has-toc");
    let html = `<div class="toc-title">On this page</div>`;
    for (const h of heads) {
      html += `<a href="#${h.id}" class="${h.tagName.toLowerCase()}">${h.textContent.replace("¶","").trim()}</a>`;
    }
    tocEl.innerHTML = html;

    const links = [...tocEl.querySelectorAll("a")];
    const map = new Map(links.map(a => [a.getAttribute("href").slice(1), a]));
    const obs = new IntersectionObserver((entries) => {
      entries.forEach(e => {
        if (e.isIntersecting) {
          links.forEach(l => l.classList.remove("active"));
          const a = map.get(e.target.id);
          if (a) a.classList.add("active");
        }
      });
    }, { rootMargin: "-80px 0px -70% 0px" });
    heads.forEach(h => obs.observe(h));
  }

  function decorateHeadings() {
    const main = document.querySelector("main.content, main");
    if (!main) return;
    main.querySelectorAll("h2[id], h3[id]").forEach(h => {
      const a = document.createElement("a");
      a.className = "anchor-link"; a.href = "#" + h.id; a.textContent = "¶";
      a.setAttribute("aria-label", "Link to this section");
      h.appendChild(a);
    });
  }

  // ---------------------------------------------------------------
  // Code copy buttons
  // ---------------------------------------------------------------
  function addCopyButtons() {
    document.querySelectorAll("pre").forEach(pre => {
      if (pre.classList.contains("mermaid")) return; // diagrams aren't copyable code
      if (pre.querySelector(".copy-btn")) return;
      const btn = document.createElement("button");
      btn.className = "copy-btn"; btn.type = "button"; btn.textContent = "copy";
      btn.addEventListener("click", () => {
        const code = pre.querySelector("code") || pre;
        navigator.clipboard.writeText(code.innerText).then(() => {
          btn.textContent = "copied!";
          setTimeout(() => (btn.textContent = "copy"), 1400);
        });
      });
      pre.appendChild(btn);
    });
  }

  // ---------------------------------------------------------------
  // Theme toggle
  // ---------------------------------------------------------------
  function initTheme() {
    const saved = localStorage.getItem("quarq-theme");
    if (saved) document.documentElement.setAttribute("data-theme", saved);
    const btn = document.getElementById("theme-toggle");
    if (!btn) return;
    const sync = () => {
      const t = document.documentElement.getAttribute("data-theme") || "dark";
      btn.textContent = t === "light" ? "🌙" : "☀️";
    };
    sync();
    btn.addEventListener("click", () => {
      const t = (document.documentElement.getAttribute("data-theme") === "light") ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", t);
      localStorage.setItem("quarq-theme", t);
      sync();
      if (window.__mermaidRendered) location.reload(); // re-render graphs with new theme
    });
  }

  // ---------------------------------------------------------------
  // Mobile nav
  // ---------------------------------------------------------------
  function initMobileNav() {
    const t = document.getElementById("menu-toggle");
    const scrim = document.querySelector(".scrim");
    if (t) t.addEventListener("click", () => document.body.classList.toggle("nav-open"));
    if (scrim) scrim.addEventListener("click", () => document.body.classList.remove("nav-open"));
  }

  // ---------------------------------------------------------------
  // Lazy Mermaid
  // ---------------------------------------------------------------
  function initMermaid() {
    const blocks = [...document.querySelectorAll(".mermaid")];
    if (!blocks.length) return;
    // Mermaid v11's auto-runner reads element.innerHTML, where the HTML serializer
    // re-encodes '>' as '&gt;'. So we disable startOnLoad and render each block
    // ourselves from a decoded definition string via the reliable render() path.
    const decode = (s) => s
      .replace(/<br\s*\/?>/gi, "<br/>")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#0?39;/g, "'")
      .replace(/&#x27;/gi, "'")
      .replace(/&amp;/g, "&")
      .trim();
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js";
    s.onload = () => {
      const light = document.documentElement.getAttribute("data-theme") === "light";
      window.mermaid.initialize({
        startOnLoad: false,
        securityLevel: "loose", // allow click directives to navigate
        theme: light ? "default" : "dark",
        themeVariables: { fontSize: "14px", fontFamily: "var(--sans)" },
        flowchart: { curve: "basis", useMaxWidth: true },
      });
      blocks.forEach((el, i) => {
        const def = decode(el.innerHTML.replace(/<button[\s\S]*?<\/button>/gi, ""));
        window.mermaid
          .render("mmd-graph-" + i, def)
          .then(({ svg, bindFunctions }) => {
            el.innerHTML = svg;
            el.setAttribute("data-processed", "true");
            if (typeof bindFunctions === "function") bindFunctions(el);
          })
          .catch((err) => {
            console.error("[mermaid] render failed:", err);
            el.innerHTML = '<p style="color:var(--text-faint);font-size:13px">Diagram could not be rendered.</p>';
          });
      });
      window.__mermaidRendered = true;
    };
    document.head.appendChild(s);
  }

  // ---------------------------------------------------------------
  // Search (loads search-index.json once)
  // ---------------------------------------------------------------
  let INDEX = null, selIdx = -1;
  function initSearch() {
    const input = document.getElementById("search-input");
    const out = document.getElementById("search-results");
    if (!input || !out) return;

    const load = () => {
      if (INDEX) return Promise.resolve(INDEX);
      return fetch("search-index.json")
        .then(r => r.json())
        .then(d => (INDEX = d.records || d || []))
        .catch(() => (INDEX = []));
    };

    const esc = (s) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const hl = (text, terms) => {
      let t = esc(text);
      terms.forEach(term => {
        if (term.length < 2) return;
        t = t.replace(new RegExp("(" + term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig"), "<mark>$1</mark>");
      });
      return t;
    };

    function score(rec, terms) {
      const title = (rec.title || "").toLowerCase();
      const sect = (rec.section || "").toLowerCase();
      const kw = (rec.keywords || "").toLowerCase();
      const body = (rec.text || "").toLowerCase();
      let s = 0;
      for (const t of terms) {
        if (!t) continue;
        if (title === t) s += 60;
        if (title.includes(t)) s += 26;
        if (sect.includes(t)) s += 14;
        if (kw.includes(t)) s += 12;
        if (body.includes(t)) s += 5;
      }
      return s;
    }

    function render(q) {
      const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
      if (!terms.length) { out.classList.remove("open"); return; }
      const scored = INDEX.map(r => ({ r, s: score(r, terms) }))
        .filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 12);
      selIdx = -1;
      if (!scored.length) {
        out.innerHTML = `<div class="sr-empty">No matches for “${esc(q)}”.</div>`;
        out.classList.add("open"); return;
      }
      out.innerHTML = scored.map(({ r }) => {
        const href = r.anchor ? `${r.page}.html#${r.anchor}` : `${r.page}.html`;
        const pg = byId[r.page];
        const meta = (pg ? pg.title : r.page) + (r.section ? " · " + r.section : "");
        const snip = r.text ? `<div class="sr-item__snip">${hl(r.text.slice(0, 130), terms)}…</div>` : "";
        return `<a class="sr-item" href="${href}"><div class="sr-item__title">${hl(r.title || r.section || pg.title, terms)}</div><div class="sr-item__meta">${esc(meta)}</div>${snip}</a>`;
      }).join("");
      out.classList.add("open");
    }

    input.addEventListener("focus", () => { load().then(() => { if (input.value.trim()) render(input.value.trim()); }); });
    input.addEventListener("input", () => { load().then(() => render(input.value.trim())); });
    input.addEventListener("keydown", (e) => {
      const items = [...out.querySelectorAll(".sr-item")];
      if (e.key === "ArrowDown") { e.preventDefault(); selIdx = Math.min(selIdx + 1, items.length - 1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); selIdx = Math.max(selIdx - 1, 0); }
      else if (e.key === "Enter") { if (items[selIdx]) location.href = items[selIdx].getAttribute("href"); return; }
      else if (e.key === "Escape") { out.classList.remove("open"); input.blur(); return; }
      else return;
      items.forEach((it, i) => it.classList.toggle("sel", i === selIdx));
      if (items[selIdx]) items[selIdx].scrollIntoView({ block: "nearest" });
    });
    document.addEventListener("click", (e) => { if (!out.contains(e.target) && e.target !== input) out.classList.remove("open"); });
    document.addEventListener("keydown", (e) => {
      if (e.key === "/" && document.activeElement !== input && !/input|textarea/i.test(document.activeElement.tagName)) {
        e.preventDefault(); input.focus();
      }
    });
  }

  // ---------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------
  function boot() {
    buildSidebar();
    buildBreadcrumb();
    buildFooter();
    decorateHeadings();
    buildTOC();
    addCopyButtons();
    initTheme();
    initMobileNav();
    initSearch();
    initMermaid();
    if (typeof window.QUARQ_PAGE_READY === "function") window.QUARQ_PAGE_READY({ PAGES, byId, here });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
