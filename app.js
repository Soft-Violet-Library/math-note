/* ============================================================
   Math Study Archive — Multi-Subject Notes & Mobile Q&A SPA
   ============================================================ */
(function () {
  const DATA = window.MATH_NOTES_DATA || { generatedAt: "", subjects: [] };
  const app = document.getElementById("app");
  const progressBar = document.getElementById("reading-progress");

  const THEMES = [
    { id: "light", label: "Light" },
    { id: "notebook", label: "줄노트" },
    { id: "dark", label: "Dark" },
    { id: "sepia", label: "Sepia" },
  ];

  const state = {
    theme: localStorage.getItem("math_archive_theme") || "light",
    fontSize: Number(localStorage.getItem("math_archive_font") || 15.8),
    search: "",
    kindFilter: "ALL", // ALL | note | log
    category: "ALL",
  };

  function applyTheme(t) {
    state.theme = THEMES.some((x) => x.id === t) ? t : "light";
    document.documentElement.setAttribute("data-theme", state.theme);
    localStorage.setItem("math_archive_theme", state.theme);
  }

  function applyFontSize(px) {
    state.fontSize = Math.min(21, Math.max(13, px));
    document.documentElement.style.setProperty("--reader-font-size", state.fontSize + "px");
    localStorage.setItem("math_archive_font", String(state.fontSize));
  }

  applyTheme(state.theme);
  applyFontSize(state.fontSize);

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function parseRoute() {
    const raw = (location.hash || "#/").replace(/^#/, "");
    const parts = raw.split("/").filter(Boolean).map(decodeURIComponent);
    if (parts[0] === "subject" && parts[1]) {
      return { view: "subject", subjectId: parts[1] };
    }
    if (parts[0] === "note" && parts[1] && parts[2]) {
      return { view: "note", subjectId: parts[1], noteId: parts[2] };
    }
    return { view: "home" };
  }

  function navigate(hash) {
    if (location.hash === hash) {
      render();
    } else {
      location.hash = hash;
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  // ── Protect LaTeX Math before Markdown Parsing ──
  function renderMarkdownWithMath(mdText) {
    const mathTokens = [];
    const stash = (tex, displayMode) => {
      const idx = mathTokens.length;
      mathTokens.push({ tex, displayMode });
      return `@@MATH_TOKEN_${idx}@@`;
    };

    let src = String(mdText || "").replace(/\r\n/g, "\n");

    const codeTokens = [];
    src = src.replace(/```[\s\S]*?```/g, (m) => {
      const idx = codeTokens.length;
      codeTokens.push(m);
      return `@@CODE_BLOCK_${idx}@@`;
    });

    const inlineCodeTokens = [];
    src = src.replace(/`[^`\n]+`/g, (m) => {
      const idx = inlineCodeTokens.length;
      inlineCodeTokens.push(m);
      return `@@INLINE_CODE_${idx}@@`;
    });

    src = src.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => stash(tex.trim(), true));
    src = src.replace(/\\\[([\s\S]+?)\\\]/g, (_, tex) => stash(tex.trim(), true));
    src = src.replace(/(^|[^\\])\$(?!\$)((?:\\.|[^$\\\n])+?)\$/g, (m, pre, tex) => pre + stash(tex.trim(), false));
    src = src.replace(/\\\((.+?)\\\)/g, (_, tex) => stash(tex.trim(), false));

    src = src.replace(/@@INLINE_CODE_(\d+)@@/g, (_, i) => inlineCodeTokens[Number(i)]);
    src = src.replace(/@@CODE_BLOCK_(\d+)@@/g, (_, i) => codeTokens[Number(i)]);

    let html = "";
    if (window.marked) {
      window.marked.setOptions({ gfm: true, breaks: false });
      html = window.marked.parse(src);
    } else {
      html = "<pre>" + escapeHtml(src) + "</pre>";
    }

    html = html.replace(/<table>/g, '<div class="table-wrap"><table>').replace(/<\/table>/g, "</table></div>");
    html = html.replace(/<a href="\.\.[^"]+\.pdf">([^<]+)<\/a>/gi, '<span class="badge">$1</span>');

    html = html.replace(/@@MATH_TOKEN_(\d+)@@/g, (_, idxStr) => {
      const tok = mathTokens[Number(idxStr)];
      if (!tok) return "";
      if (window.katex) {
        try {
          const rendered = window.katex.renderToString(tok.tex, {
            displayMode: tok.displayMode,
            throwOnError: false,
            strict: false,
            trust: false,
          });
          return tok.displayMode ? `<div class="math-display">${rendered}</div>` : rendered;
        } catch (err) {
          return `<span class="katex-error">${escapeHtml(tok.tex)}</span>`;
        }
      }
      return tok.displayMode
        ? `<div class="math-display"><code>$$${escapeHtml(tok.tex)}$$</code></div>`
        : `<code>$${escapeHtml(tok.tex)}$</code>`;
    });

    return html;
  }

  function findSubject(sid) {
    return DATA.subjects.find((s) => s.id === sid);
  }

  function allNotesFlat() {
    const out = [];
    for (const s of DATA.subjects) {
      for (const n of s.notes) {
        out.push({ subject: s, note: n });
      }
    }
    return out;
  }

  function noteBadgeClass(note) {
    return note.kind === "log" ? "badge badge-log" : "badge badge-accent";
  }

  function renderNoteCard(subject, note, showSubjectBadge) {
    return `
      <button class="note-card" data-nav="#/note/${encodeURIComponent(subject.id)}/${encodeURIComponent(note.id)}">
        <div class="note-card-meta">
          ${showSubjectBadge ? `<span class="badge badge-accent">${escapeHtml(subject.name)}</span>` : ""}
          <span class="${noteBadgeClass(note)}">${escapeHtml(note.category)}</span>
          <span>${escapeHtml(note.updatedAt)}</span>
        </div>
        <h3>${escapeHtml(note.title)}</h3>
        <p class="note-card-excerpt">${escapeHtml(note.excerpt)}</p>
      </button>`;
  }

  function renderModeTabs(notes) {
    const noteCnt = notes.filter((n) => n.kind !== "log").length;
    const logCnt = notes.filter((n) => n.kind === "log").length;
    return `
      <div class="mode-tabs" role="tablist">
        <button class="mode-tab ${state.kindFilter === "ALL" ? "active" : ""}" data-kind="ALL">전체 (${notes.length})</button>
        <button class="mode-tab ${state.kindFilter === "note" ? "active" : ""}" data-kind="note">정리 노트 (${noteCnt})</button>
        <button class="mode-tab ${state.kindFilter === "log" ? "active" : ""}" data-kind="log">대화 기록 Q&amp;A (${logCnt})</button>
      </div>
    `;
  }

  function renderTopbar(route) {
    const activeSid = route.subjectId || null;
    const pillsHtml = [
      `<button class="pill ${!activeSid ? "active" : ""}" data-nav="#/">전체 <span class="pill-count">${allNotesFlat().length}</span></button>`,
      ...DATA.subjects.map(
        (s) =>
          `<button class="pill ${activeSid === s.id ? "active" : ""}" data-nav="#/subject/${encodeURIComponent(s.id)}">${escapeHtml(s.name)} <span class="pill-count">${s.notes.length}</span></button>`
      ),
    ].join("");

    const themeButtons = THEMES.map(
      (t) =>
        `<button class="ctrl-btn ${state.theme === t.id ? "active" : ""}" data-theme-set="${t.id}" title="${t.label} 테마">${t.label}</button>`
    ).join("");

    return `
      <header class="topbar">
        <div class="topbar-inner">
          <button class="brand" data-nav="#/">
            <span class="brand-mark">∑</span>
            <span>Math Study Archive</span>
          </button>
          <nav class="subject-pills" aria-label="과목 선택">${pillsHtml}</nav>
          <div class="topbar-controls">
            <div class="search-box">
              <span class="search-icon">⌕</span>
              <input id="global-search" class="search-input" type="search" placeholder="노트·Q&A 검색..." value="${escapeHtml(state.search)}" />
            </div>
            ${themeButtons}
          </div>
        </div>
      </header>
    `;
  }

  function renderSearchView(query) {
    const q = query.trim().toLowerCase();
    const matches = allNotesFlat().filter(({ subject, note }) => {
      return (
        subject.name.toLowerCase().includes(q) ||
        note.title.toLowerCase().includes(q) ||
        note.category.toLowerCase().includes(q) ||
        note.content.toLowerCase().includes(q)
      );
    });

    const cards = matches.length
      ? `<div class="note-list">${matches.map(({ subject, note }) => renderNoteCard(subject, note, true)).join("")}</div>`
      : `<div class="empty-state">"<strong>${escapeHtml(query)}</strong>"에 해당하는 노트나 Q&amp;A가 없습니다.</div>`;

    return `
      <main class="container">
        <div class="search-banner">
          <span>검색 결과: <strong>${escapeHtml(query)}</strong> (${matches.length}건)</span>
          <button class="ctrl-btn" id="clear-search">검색 지우기</button>
        </div>
        ${cards}
      </main>
    `;
  }

  function renderHomeView() {
    const subjectCards = DATA.subjects
      .map((s) => {
        const nCnt = s.notes.filter((n) => n.kind !== "log").length;
        const lCnt = s.notes.filter((n) => n.kind === "log").length;
        const summary = s.notes.length ? `노트 ${nCnt} · Q&A ${lCnt}` : "준비 중";
        return `
        <button class="subject-card" data-nav="#/subject/${encodeURIComponent(s.id)}">
          <div class="subject-card-top">
            <span class="subject-code">${escapeHtml(s.code)}</span>
            <span class="subject-count">${summary}</span>
          </div>
          <h2>${escapeHtml(s.name)}</h2>
          <p>${escapeHtml(s.description)}</p>
          <div class="subject-card-footer">
            <span>${s.notes.length ? "최근: " + escapeHtml(s.notes[0].title.slice(0, 22)) + (s.notes[0].title.length > 22 ? "…" : "") : "노트 준비 중"}</span>
            <span>열기 →</span>
          </div>
        </button>`;
      })
      .join("");

    const flat = allNotesFlat();
    const filteredFlat = state.kindFilter === "ALL"
      ? flat
      : flat.filter(({ note }) => (state.kindFilter === "log" ? note.kind === "log" : note.kind !== "log"));

    const listHtml = filteredFlat.length
      ? `<div class="note-list">${filteredFlat.slice(0, 24).map(({ subject, note }) => renderNoteCard(subject, note, true)).join("")}</div>`
      : `<div class="empty-state">표시할 항목이 없습니다.</div>`;

    return `
      <main class="container">
        <section class="hero">
          <div>
            <h1>수학 필기 &amp; Q&amp;A 아카이브</h1>
            <p>과목별 정리 노트와 진행 중인 대화 기록(Q&amp;A)을 PC·모바일에서 언제든 확인할 수 있습니다.</p>
          </div>
          <span class="sync-meta">Last Sync: ${escapeHtml(DATA.generatedAt || "-")}</span>
        </section>

        <section class="subject-grid" aria-label="과목 목록">
          ${subjectCards}
        </section>

        <section>
          <div class="section-head">
            <h2>전체 아카이브</h2>
            ${renderModeTabs(flat.map((x) => x.note))}
          </div>
          ${listHtml}
        </section>
      </main>
    `;
  }

  function renderSubjectView(subjectId) {
    const subject = findSubject(subjectId);
    if (!subject) {
      return `<main class="container"><div class="empty-state">과목을 찾을 수 없습니다. <button class="ctrl-btn" data-nav="#/">홈으로</button></div></main>`;
    }

    const byKind = state.kindFilter === "ALL"
      ? subject.notes
      : subject.notes.filter((n) => (state.kindFilter === "log" ? n.kind === "log" : n.kind !== "log"));

    const categories = ["ALL", ...Array.from(new Set(byKind.map((n) => n.category)))];
    if (!categories.includes(state.category)) state.category = "ALL";

    const filtered = state.category === "ALL"
      ? byKind
      : byKind.filter((n) => n.category === state.category);

    const chipsHtml = categories.length > 2
      ? `<div class="filter-chips" style="margin-bottom: 14px;">${categories
          .map(
            (c) =>
              `<button class="chip ${state.category === c ? "active" : ""}" data-cat="${escapeHtml(c)}">${c === "ALL" ? "전체 태그" : escapeHtml(c)}</button>`
          )
          .join("")}</div>`
      : "";

    const listHtml = filtered.length
      ? `<div class="note-list">${filtered.map((n) => renderNoteCard(subject, n, false)).join("")}</div>`
      : `<div class="empty-state">
           <p>아직 이 탭에 등록된 항목이 없습니다.</p>
           <p style="margin-top:8px;font-size:0.86rem;"><code>수학/${escapeHtml(subject.folder)}/notes/md/</code> 또는 <code>notes/log/</code>에 <code>.md</code>를 추가하고 <code>publish.ps1</code>을 실행하면 자동 반영됩니다.</p>
         </div>`;

    return `
      <main class="container">
        <section class="hero">
          <div>
            <h1>${escapeHtml(subject.name)}</h1>
            <p>${escapeHtml(subject.description)}</p>
          </div>
          <button class="ctrl-btn" data-nav="#/">← 전체 과목</button>
        </section>
        <div class="section-head">
          <h2>목록 (${filtered.length})</h2>
          ${renderModeTabs(subject.notes)}
        </div>
        ${chipsHtml}
        ${listHtml}
      </main>
    `;
  }

  function renderNoteView(subjectId, noteId) {
    const subject = findSubject(subjectId);
    const idx = subject ? subject.notes.findIndex((n) => n.id === noteId) : -1;
    if (!subject || idx < 0) {
      return `<main class="container"><div class="empty-state">노트를 찾을 수 없습니다. <button class="ctrl-btn" data-nav="#/">홈으로</button></div></main>`;
    }

    const note = subject.notes[idx];
    const prev = idx > 0 ? subject.notes[idx - 1] : null;
    const next = idx < subject.notes.length - 1 ? subject.notes[idx + 1] : null;

    const sideNotes = subject.notes.filter((n) => n.kind !== "log");
    const sideLogs = subject.notes.filter((n) => n.kind === "log");

    const buildSideList = (items) =>
      items
        .map(
          (n) =>
            `<button class="side-note-link ${n.id === note.id ? "active" : ""}" data-nav="#/note/${encodeURIComponent(subject.id)}/${encodeURIComponent(n.id)}">${escapeHtml(n.title)}</button>`
        )
        .join("");

    const sidebarInner = `
      ${sideLogs.length ? `<div class="sidebar-title"><span>대화 기록 (Q&amp;A)</span><span>${sideLogs.length}</span></div>${buildSideList(sideLogs)}<div style="height:10px;"></div>` : ""}
      ${sideNotes.length ? `<div class="sidebar-title"><span>정리 노트</span><span>${sideNotes.length}</span></div>${buildSideList(sideNotes)}` : ""}
    `;

    const renderedBody = renderMarkdownWithMath(note.content);
    const bodyClass = note.kind === "log" ? "md-body qa-mode" : "md-body";

    return `
      <main class="container">
        <details class="mobile-nav-drawer">
          <summary><span>☰ ${escapeHtml(subject.name)} 노트 목록 (${subject.notes.length})</span><span style="font-size:0.78rem;color:var(--text-faint);">펼치기 ▾</span></summary>
          <div>${sidebarInner}</div>
        </details>

        <div class="reader-layout">
          <aside class="reader-sidebar" aria-label="과목 노트 목차">
            ${sidebarInner}
          </aside>

          <article class="reader-paper">
            <div class="reader-breadcrumb">
              <div class="breadcrumb-links">
                <button data-nav="#/">전체</button>
                <span>/</span>
                <button data-nav="#/subject/${encodeURIComponent(subject.id)}">${escapeHtml(subject.name)}</button>
                <span>/</span>
                <span class="${noteBadgeClass(note)}">${escapeHtml(note.category)}</span>
              </div>
              <div class="reader-tools">
                <button class="ctrl-btn" id="font-dec" title="글자 작게">A-</button>
                <button class="ctrl-btn" id="font-inc" title="글자 크게">A+</button>
              </div>
            </div>

            <div class="${bodyClass}" id="note-content">${renderedBody}</div>

            <nav class="note-pager" aria-label="이전/다음 노트">
              ${
                prev
                  ? `<button class="pager-btn prev" data-nav="#/note/${encodeURIComponent(subject.id)}/${encodeURIComponent(prev.id)}">
                       <span class="pager-dir">← 이전 항목</span>
                       <span class="pager-title">${escapeHtml(prev.title)}</span>
                     </button>`
                  : `<div></div>`
              }
              ${
                next
                  ? `<button class="pager-btn next" data-nav="#/note/${encodeURIComponent(subject.id)}/${encodeURIComponent(next.id)}">
                       <span class="pager-dir">다음 항목 →</span>
                       <span class="pager-title">${escapeHtml(next.title)}</span>
                     </button>`
                  : `<div></div>`
              }
            </nav>
          </article>

          <aside class="reader-toc" aria-label="문서 목차">
            <div class="sidebar-title"><span>${note.kind === "log" ? "Questions" : "Contents"}</span></div>
            <div id="toc-list"></div>
          </aside>
        </div>
      </main>
    `;
  }

  function buildToc(isLog) {
    const content = document.getElementById("note-content");
    const tocList = document.getElementById("toc-list");
    if (!content || !tocList) return;

    const selector = isLog ? "h2" : "h2, h3";
    const headings = Array.from(content.querySelectorAll(selector));
    if (!headings.length) {
      tocList.innerHTML = `<span style="font-size:0.8rem;color:var(--text-faint);">목차 없음</span>`;
      return;
    }

    headings.forEach((h, i) => {
      if (!h.id) h.id = "sec-" + i;
    });

    tocList.innerHTML = headings
      .map((h) => {
        const depth = h.tagName === "H3" ? "depth-3" : "depth-2";
        const clone = h.cloneNode(true);
        clone.querySelectorAll(".katex-mathml").forEach((el) => el.remove());
        return `<a class="toc-link ${depth}" href="#${h.id}" data-scroll-to="${h.id}">${clone.innerHTML}</a>`;
      })
      .join("");

    tocList.querySelectorAll("[data-scroll-to]").forEach((a) => {
      a.addEventListener("click", (e) => {
        e.preventDefault();
        const target = document.getElementById(a.getAttribute("data-scroll-to"));
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }

  function bindEvents() {
    app.querySelectorAll("[data-nav]").forEach((el) => {
      el.addEventListener("click", () => {
        state.search = "";
        state.category = "ALL";
        navigate(el.getAttribute("data-nav"));
      });
    });

    app.querySelectorAll("[data-theme-set]").forEach((el) => {
      el.addEventListener("click", () => {
        applyTheme(el.getAttribute("data-theme-set"));
        render();
      });
    });

    app.querySelectorAll("[data-kind]").forEach((el) => {
      el.addEventListener("click", () => {
        state.kindFilter = el.getAttribute("data-kind");
        state.category = "ALL";
        render();
      });
    });

    app.querySelectorAll("[data-cat]").forEach((el) => {
      el.addEventListener("click", () => {
        state.category = el.getAttribute("data-cat");
        render();
      });
    });

    const searchInput = document.getElementById("global-search");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        state.search = e.target.value;
        const caret = searchInput.selectionStart;
        render();
        const nextInput = document.getElementById("global-search");
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange(caret, caret);
        }
      });
    }

    const clearBtn = document.getElementById("clear-search");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        state.search = "";
        render();
      });
    }

    const incBtn = document.getElementById("font-inc");
    if (incBtn) incBtn.addEventListener("click", () => applyFontSize(state.fontSize + 1));
    const decBtn = document.getElementById("font-dec");
    if (decBtn) decBtn.addEventListener("click", () => applyFontSize(state.fontSize - 1));
  }

  function render() {
    const route = parseRoute();
    let mainHtml = "";
    let isLog = false;
    if (state.search.trim()) {
      mainHtml = renderSearchView(state.search);
    } else if (route.view === "subject") {
      mainHtml = renderSubjectView(route.subjectId);
    } else if (route.view === "note") {
      const subj = findSubject(route.subjectId);
      const n = subj && subj.notes.find((x) => x.id === route.noteId);
      isLog = !!(n && n.kind === "log");
      mainHtml = renderNoteView(route.subjectId, route.noteId);
    } else {
      mainHtml = renderHomeView();
    }

    app.innerHTML = renderTopbar(route) + mainHtml;
    bindEvents();
    if (!state.search.trim() && route.view === "note") {
      buildToc(isLog);
    }
    updateProgress();
  }

  function updateProgress() {
    const doc = document.documentElement;
    const max = doc.scrollHeight - doc.clientHeight;
    const pct = max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0;
    progressBar.style.width = pct + "%";
  }

  window.addEventListener("hashchange", render);
  window.addEventListener("scroll", updateProgress, { passive: true });
  render();
})();
