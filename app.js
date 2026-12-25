"use strict";
(async () => {
  const C = window.STUDY, app = document.getElementById("app"), q = new URLSearchParams(location.search);
  const pid = q.get("PROLIFIC_PID") || "", study = q.get("STUDY_ID") || "", session = q.get("SESSION_ID") || "";
  const n = Number(q.get("group")), group = "group_" + String(n).padStart(2, "0"), demo = !C.ENDPOINT || !["PROLIFIC_PID", "STUDY_ID", "SESSION_ID"].some(k => q.has(k));  // 不带评分员编号就是预览
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const page = (...kids) => { app.replaceChildren(el("section", { className: "page" }, ...kids)); scrollTo(0, 0); };
  const stop = (t, m) => page(el("h1", {}, t), el("p", {}, m));

  if (demo) {
    const b = document.getElementById("banner"); b.hidden = false;
    b.textContent = "Preview mode: ratings are kept in this browser only and are not submitted.";
  }
  const TITLE = "Human–Robot Collaboration Video Evaluation";
  // 首页上方：左边文字，右边五类场景的图
  const hero = (...kids) => el("header", { className: "hero" },
    el("div", { className: "htext" }, el("h1", {}, TITLE), el("p", { className: "lede" }, "Watch short videos of people and robots working together, and score how well each one is done."), ...kids),
    el("div", { className: "mosaic" }, ...[1, 2, 3, 4, 5].map(k => el("img", { src: `img/${k}.jpg`, alt: "" }))));

  if (!Number.isInteger(n) || n < 1 || n > 10) {
    if (demo) return app.replaceChildren(el("div", { className: "home" }, hero(el("p", { className: "label" }, "Choose a group to preview"), el("nav", { className: "groups" }, ...Array.from({ length: 10 }, (_, k) => el("a", { href: `?group=${k + 1}`, ariaLabel: `Group ${k + 1}` }, String(k + 1)))))));
    return stop("This link is incomplete", "Please open the study again from Prolific.");
  }
  if (!demo && !(pid && session)) return stop("This link is incomplete", "Please open the study again from Prolific.");

  if (!demo) fetch(C.ENDPOINT.replace(/submit$/, "ping")).catch(() => { });  // 提前唤醒收数据的服务

  let tasks, rubric;
  try {
    const get = async u => { const r = await fetch(u, { cache: "no-cache" }); if (!r.ok) throw new Error(u); return r.json(); };
    [tasks, rubric] = await Promise.all([get(`data/${group}.json`), get("data/rubric.json")]);
  } catch { return stop("The study could not be loaded", "Please check your connection and reload the page."); }

  // ---- 本机进度：关掉网页再打开同一链接可以继续 ----
  const KEY = `study3:${pid || "preview"}:${session}:${group}`;
  let S = { i: 0, started: false, answers: {}, queue: [], breaks: [] };
  try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch { }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };

  // ---- 上传：逐条发送，失败自动重试 ----
  async function post(data) {
    const r = await fetch(C.ENDPOINT, { method: "POST", body: JSON.stringify(data), redirect: "follow" });  // 不设请求头，避免跨域预检
    const j = await r.json(); if (!j.ok) throw new Error(j.error || "rejected"); return j;
  }
  let sending = null;
  const flush = () => sending ||= (async () => {
    try {
      while (S.queue.length) { if (!demo) await post(S.queue[0]); S.queue.shift(); save(); }
      return true;
    } catch { return false; } finally { sending = null; }
  })();
  setInterval(() => { if (S.queue.length) flush(); }, 15000);

  const slug = c => "c" + c.id.replace(".", "-");
  const guide = () => {
    const nav = el("nav", { className: "toc" }), list = el("div"); let g;
    for (const c of rubric.dims) {
      if (c.group !== g) { g = c.group; nav.append(el("p", {}, g)); list.append(el("h3", {}, g)); }
      nav.append(el("a", { href: "#" + slug(c) }, `${c.id} ${c.name}`));
      list.append(el("article", { id: slug(c) }, el("h4", {}, `${c.id} ${c.name}`), el("p", { className: "scope" }, c.scope.join("\n")),
        el("ol", { className: "levels" }, ...Object.entries(c.levels).map(([k, v]) => el("li", {}, el("b", {}, k), el("span", {}, v))))));
    }
    return el("div", { className: "guide" }, nav, list);
  };
  // 说明文字按 Prolific 的写法分成“任务介绍”和“任务步骤”，文字不变
  const blocks = rubric.intro.split(/\n\s*\n/).map(b => {
    const [h, ...rest] = b.split("\n"); if (!rest.length) return { text: h };
    return { head: h, num: /^\d+\. /.test(rest[0]), items: rest.map(x => x.replace(/^(\d+\.|-) /, "")) };
  });
  const block = b => b.text ? el("p", {}, b.text) : el("div", {}, el("p", { className: "lead" }, b.head), el(b.num ? "ol" : "ul", {}, ...b.items.map(x => el("li", {}, x))));
  const cut = blocks.findIndex(b => b.num);

  function intro() {
    const scenes = new Set(tasks.map(x => x.key.split("|")[0])).size, again = S.started, begin = t => el("button", { className: "main", onclick: () => { S.started = true; save(); show(); } }, t);
    const fact = (a, b) => el("div", {}, el("b", {}, a), el("span", {}, b));
    const facts = el("div", { className: "facts" }, fact(String(tasks.length), "videos"), fact("5 s", "each, no sound"), fact("9", "scores per video"), fact(C.MINUTES, "in total, with breaks"));
    app.replaceChildren(el("div", { className: "home" },
      hero(facts, el("p", { className: "go" }, el("a", { className: "main", href: "#how" }, "Read the guide first"))),
      el("section", { className: "how", id: "how" },
        el("div", { className: "cols" },
          el("div", {}, el("h2", {}, "Task introduction"), ...blocks.slice(0, cut).map(block),
            el("p", {}, `The ${tasks.length} videos cover ${scenes} different task scenarios, with ${tasks.length / scenes} videos for each scenario. The videos of one scenario share the same instruction and starting image, and are shown one after another.`)),
          el("div", {}, el("h2", {}, "Task steps"), ...blocks.slice(cut).map(block)))),
      el("section", {}, el("h2", {}, "Scoring guide"), el("p", { className: "sub" }, "The same guide is shown next to every video, so you do not need to memorize it."), guide()),
      el("footer", {}, begin(again ? "Continue" : "I have read the guide. Start"), again ? el("span", {}, `${Math.min(S.i, tasks.length)} of ${tasks.length} videos rated`) : "")));
    scrollTo(0, 0);
  }

  function rest(next) {
    page(el("h1", {}, "Time for a short break"), el("p", {}, `You have rated ${S.i} of ${tasks.length} videos. Rest your eyes for a few minutes if you like, then continue.`), el("button", { className: "main", onclick: next }, "Continue"));
  }

  // ---- 左右两栏之间的分隔条：拖动或用方向键调整，双击恢复默认；比例存在本机 ----
  const SPLIT = "study1:split";
  function splitter(work) {
    const bar = el("div", { className: "split", tabIndex: 0, title: "Drag to resize. Double-click to reset." });
    for (const [k, v] of [["role", "separator"], ["aria-orientation", "vertical"], ["aria-label", "Resize columns"], ["aria-valuemin", 25], ["aria-valuemax", 75]]) bar.setAttribute(k, v);
    const inner = () => { const c = getComputedStyle(work); return work.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight); };
    const now = () => work.firstElementChild.getBoundingClientRect().width / inner() * 100;
    const set = (v, keep) => {
      if (v == null) { work.style.removeProperty("--w"); if (keep) localStorage.removeItem(SPLIT); }
      else { v = Math.min(75, Math.max(25, v)); work.style.setProperty("--w", v.toFixed(2) + "%"); if (keep) localStorage.setItem(SPLIT, v.toFixed(2)); }
      requestAnimationFrame(() => bar.setAttribute("aria-valuenow", Math.round(now())));
    };
    bar.onpointerdown = e => {
      if (e.button) return; e.preventDefault(); bar.focus({ preventScroll: true }); bar.setPointerCapture(e.pointerId);
      const x = e.clientX, w = now(), total = inner(); let last = null; document.body.classList.add("resizing");
      bar.onpointermove = m => set(last = w + (m.clientX - x) / total * 100);
      bar.onpointerup = bar.onpointercancel = () => { bar.onpointermove = bar.onpointerup = bar.onpointercancel = null; document.body.classList.remove("resizing"); if (last !== null) set(last, true); };
    };
    bar.ondblclick = () => set(null, true);
    bar.onkeydown = e => { const d = { ArrowLeft: -2, ArrowRight: 2 }[e.key]; if (d) { e.preventDefault(); set(now() + d, true); } };
    const old = parseFloat(localStorage.getItem(SPLIT)); set(Number.isFinite(old) ? old : null);
    return bar;
  }

  function popup(title, [text, ...list], label, then) {
    const d = el("dialog", { onclose: () => { d.remove(); then(); } }, el("h2", {}, title), el("p", {}, text), list.length ? el("ul", {}, ...list.map(x => el("li", {}, x))) : "", el("button", { className: "main", onclick: () => d.close() }, label));
    document.body.append(d); d.showModal();
  }

  function show() {
    if (S.i >= tasks.length) return finish();
    if (S.i && S.i % C.BREAK_EVERY === 0 && !S.breaks.includes(S.i)) return rest(() => { S.breaks.push(S.i); save(); show(); });
    const t = tasks[S.i], idx = S.i, a = S.answers[t.key] || {}, scores = { ...(a.scores || {}) };
    const id = x => x.key.split("|")[0], all = [...new Set(tasks.map(id))], same = tasks.filter(x => id(x) === id(t));  // 同一条指令的视频连在一起
    const where = `Scenario ${all.indexOf(id(t)) + 1} of ${all.length} · video ${same.indexOf(t) + 1} of ${same.length} · Instruction`;
    let watched = !!a.scores, plays = 0, fails = 0, active = 0, tick = Date.now();
    const timer = setInterval(() => { const now = Date.now(); if (!document.hidden) active += Math.min(now - tick, 2000); tick = now; }, 1000);

    const v = el("video", { src: t.video, controls: true, playsInline: true, muted: true, preload: "auto" });
    v.setAttribute("controlslist", "nodownload noremoteplayback"); v.disablePictureInPicture = true;
    const time = el("span", { className: "time" }), errBox = el("div");
    const step = d => { v.pause(); v.currentTime = Math.min(Math.max(0, v.currentTime + d / t.fps), v.duration || 0); };
    const slow = el("button", { type: "button", onclick: () => { const s = v.playbackRate === 1; v.playbackRate = s ? .5 : 1; slow.setAttribute("aria-pressed", s); } }, "Half speed"); slow.setAttribute("aria-pressed", "false");
    // 播放过的片段加起来够 90% 就算看完，不要求停在最后一帧
    const seen = () => { let n = 0; for (let k = 0; k < v.played.length; k++) n += v.played.end(k) - v.played.start(k); if (!watched && v.duration && n >= v.duration * .9) { watched = true; update(); } };
    v.ontimeupdate = v.onseeked = v.onloadedmetadata = () => { seen(); time.textContent = `${v.currentTime.toFixed(2)} / ${(v.duration || 0).toFixed(2)} s`; };
    v.onended = () => { plays++; watched = true; update(); };
    v.onerror = () => {
      fails++;
      const box = el("div", { className: "err" }, "The video did not load. ", el("button", { type: "button", onclick: () => { errBox.replaceChildren(); v.src = t.video + "?r=" + Date.now(); v.load(); } }, "Reload video"));
      if (fails > 2) box.append(" ", el("button", { type: "button", onclick: () => submit(true) }, "Skip this video"));
      errBox.replaceChildren(box);
    };

    const right = el("div"), cards = {}; let g;
    for (const c of rubric.dims) {
      if (c.group !== g) right.append(el("div", { className: "grp" }, g = c.group));
      const f = el("fieldset", {}, el("legend", {}, `${c.id} ${c.name}`), el("p", { className: "scope" }, c.scope.join("\n")));
      for (const [k, txt] of Object.entries(c.levels)) {
        const r = el("input", { type: "radio", name: "d" + c.id, value: k, checked: scores[c.id] === Number(k), onchange: () => { scores[c.id] = Number(k); f.className = "done"; update(); } });
        f.append(el("label", { className: "lv" }, r, el("b", {}, k), el("span", {}, txt)));
      }
      if (scores[c.id]) f.className = "done";
      cards[c.id] = f; right.append(f);
    }
    const msg = el("span", { className: "msg", role: "status" });
    const next = el("button", { className: "main", onclick: () => {
      const miss = rubric.dims.filter(c => !scores[c.id]);
      if (miss.length) { miss.forEach(c => cards[c.id].className = "miss"); return popup("Some scores are missing", ["Please give a score for:", ...miss.map(c => `${c.id} ${c.name}`)], "OK", () => cards[miss[0].id].scrollIntoView({ block: "center" })); }
      if (!watched) { v.className = "need"; return popup("You have not watched the whole video", ["Please play the video to the end before you go to the next one."], "Play the video", () => { v.scrollIntoView({ block: "center" }); v.currentTime = 0; v.play(); }); }
      submit(false);
    } }, idx + 1 === tasks.length ? "Finish" : "Next video");
    const back = el("button", { disabled: idx === 0, onclick: () => { leave(); S.i--; save(); show(); } }, "Back");
    function update() {
      if (watched) v.className = "";
      const left = rubric.dims.filter(c => !scores[c.id]).length;
      msg.textContent = !watched ? "Watch the whole video first" : left ? `${left} of 9 scores left` : "Ready"; next.classList.toggle("wait", !watched || left > 0);
    }
    const leave = () => { clearInterval(timer); v.pause(); v.onerror = null; v.removeAttribute("src"); v.load(); };
    function submit(skipped) {
      const rec = { type: "rating", pid, study, session, group, index: idx + 1, key: t.key, scores: skipped ? {} : scores, skipped, plays, seconds: Math.round(active / 1000), time: new Date().toISOString() };
      S.answers[t.key] = rec; S.queue.push(rec); S.i = idx + 1; save(); leave(); flush(); show();
    }
    const work = el("div", { className: "work" },
      el("div", { className: "left" },
        el("div", { className: "instr" }, el("small", {}, where), t.instruction),
        el("p", { className: "cap" }, "Starting image", el("span", {}, "First frame of the video")),
        el("div", { className: "start" }, el("img", { src: t.image, alt: "Starting image" })),
        el("p", { className: "cap" }, "Video to rate"), v,
        el("div", { className: "ctl" }, el("button", { type: "button", onclick: () => { v.currentTime = 0; v.play(); } }, "Replay"), el("button", { type: "button", onclick: () => step(-1) }, "− 1 frame"), el("button", { type: "button", onclick: () => step(1) }, "+ 1 frame"), slow, time),
        errBox),
      right);
    app.replaceChildren(work, el("div", { className: "bar" }, back, el("progress", { max: tasks.length, value: idx }), el("span", { className: "msg" }, `Video ${idx + 1} of ${tasks.length}`), msg, next));
    right.before(splitter(work));
    update(); scrollTo(0, 0);
    if (tasks[idx + 1]) { const p = el("video", { preload: "auto", muted: true, src: tasks[idx + 1].video }); show.pre = p; }  // 预先加载下一个
  }

  async function finish() {
    page(el("h1", {}, "Submitting your ratings…"), el("p", {}, "Please keep this page open."));
    if (demo) {
      const blob = new Blob([JSON.stringify(Object.values(S.answers), null, 1)], { type: "application/json" });
      return page(el("h1", {}, "End of the preview"), el("p", {}, "Nothing was submitted."), el("p", {}, el("a", { href: URL.createObjectURL(blob), download: `${group}.json` }, "Download the ratings"), " "), el("button", { onclick: () => { localStorage.removeItem(KEY); location.reload(); } }, "Start over"));
    }
    const retry = m => page(el("h1", {}, "Your ratings are not submitted yet"), el("p", {}, m), el("button", { className: "main", onclick: finish }, "Try again"));
    if (!await flush()) return retry("Please check your connection and try again. Your ratings are saved in this browser.");
    try {
      const r = await post({ type: "finish", pid, study, session, group });
      if (r.missing && r.missing.length) {  // 服务器缺哪条就补发哪条
        S.queue = r.missing.map(k => S.answers[tasks[k - 1].key]).filter(Boolean); save();
        return retry("Some ratings did not arrive. Please try again.");
      }
      if (!r.code) return page(el("h1", {}, "Thank you"), el("p", {}, "All your ratings have been saved."));  // 还没设置完成码
      const url = "https://app.prolific.com/submissions/complete?cc=" + encodeURIComponent(r.code);
      page(el("h1", {}, "Thank you"), el("p", {}, "All your ratings have been saved. Use the button below to complete the study on Prolific."), el("p", {}, "Completion code: ", el("b", {}, r.code)), el("p", {}, el("a", { href: url }, "Return to Prolific")));
    } catch { retry("Please check your connection and try again. Your ratings are saved in this browser."); }
  }
  intro();
})();
