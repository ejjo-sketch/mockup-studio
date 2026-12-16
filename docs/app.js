/* Mockup Studio — 브랜드명+내용만으로 시안 프롬프트를 만드는 정적 웹앱 (서버 없음 · GitHub Pages) */
const $ = (id) => document.getElementById(id);
const S = { use: "p_cover", moods: null, colors: [], colorsManual: false, wiki: null, logo: "", brandTone: null, research: null, tab: {}, files: [], results: [], t0: null, tick: null, tStart: 0, lookupToken: 0, demo: false, last: null };
const MK_ = window.MK;

/* ───────── 유틸 ───────── */
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = (s) => (s >= 60 ? `${Math.floor(s / 60)}분 ${Math.round(s % 60)}초` : `${Math.round(s)}초`);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 불가 환경 */ } };
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
let toastTimer;
function toast(msg) { const t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2200); }
async function copyText(text, okMsg = "복사했어요") {
  try { await navigator.clipboard.writeText(text); } catch { const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); }
  toast(okMsg);
}
const lum = (h) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
function markStart() { if (!S.t0) S.t0 = Date.now(); }

/* ───────── 예시 ───────── */
const EXAMPLES = [
  { label: "카페 신메뉴 (제안서 표지)", brand: "스타벅스", content: "봄 신메뉴 딸기 라떼 런칭, 오픈 기념 1+1 쿠폰\n\n앱으로 주문하면 포인트 2배 적립", use: "p_cover" },
  { label: "뷰티 세일 (인스타 피드)", brand: "올리브영", content: "연말 뷰티 세일, 최대 70% 할인과 선물 증정", use: "sns_feed" },
  { label: "앱 이벤트 (앱 목업)", brand: "무신사", content: "신규 앱 다운로드 이벤트, 첫 구매 쿠폰 증정", use: "m_phone" },
];

/* ───────── 브랜드 자동 분석 (위키백과 조회 + 로고 색상 추출) ───────── */
const norm = (s) => String(s).replace(/[\s·\-_()]/g, "").toLowerCase();
const wcache = () => load("mk_wiki", {});
async function wget(u) { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.json(); }
const isLogoName = (u) => /logo|로고|symbol|emblem|wordmark|\bci\b|\bbi\b/i.test(decodeURIComponent(String(u)));

async function wikiLookup(name) {
  for (const lang of ["ko", "en"]) {
    try {
      const sr = await wget(`https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(name)}&srlimit=5&format=json&origin=*`);
      const titles = (sr.query?.search || []).map((x) => x.title).filter((t) => { const a = norm(t), b = norm(name); return (a.includes(b) || b.includes(a)) && !/동음이의|disambiguation/i.test(t); });
      for (const title of titles.slice(0, 2)) {
        const s = await wget(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
        if (s.type === "disambiguation" || !s.extract) continue;
        let logo = s.thumbnail?.source && isLogoName(s.thumbnail.source) ? s.thumbnail.source : "";
        if (!logo) {
          try {
            const ml = await wget(`https://${lang}.wikipedia.org/api/rest_v1/page/media-list/${encodeURIComponent(title)}`);
            const it = (ml.items || []).find((i) => i.type === "image" && isLogoName(i.title));
            const src = it?.srcset?.[0]?.src || it?.original?.source;
            if (src) logo = src.startsWith("//") ? "https:" + src : src;
          } catch { /* 로고 목록 없음 */ }
        }
        return { title: s.title, desc: s.description || "", extract: s.extract, url: s.content_urls?.desktop?.page || "", logo, lang };
      }
    } catch { /* 다음 언어로 */ }
  }
  return null;
}
function loadImg(u) { return new Promise((ok) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = u; }); }
async function extractColors(url) {
  const im = await loadImg(url); if (!im) return [];
  const w = 80, h = Math.max(8, Math.round((80 * im.naturalHeight) / im.naturalWidth)) || 80;
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const g = cv.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h);
  let data; try { data = g.getImageData(0, 0, w, h).data; } catch { return []; }
  const bins = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 140) continue;
    const r = data[i], gg = data[i + 1], b = data[i + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 510, sat = mx === mn ? 0 : (mx - mn) / (255 - Math.abs(mx + mn - 255));
    if (l > 0.93) continue;
    const k = (r >> 4) + "," + (gg >> 4) + "," + (b >> 4), e = bins.get(k) || { n: 0, r: 0, g: 0, b: 0, s: sat, l };
    e.n++; e.r += r; e.g += gg; e.b += b; bins.set(k, e);
  }
  const arr = [...bins.values()].map((e) => ({ r: e.r / e.n, g: e.g / e.n, b: e.b / e.n, score: e.n * (e.s > 0.25 ? 1 + e.s * 2 : e.l < 0.12 ? 0.9 : 0.35) })).sort((a, b) => b.score - a.score);
  const out = [];
  for (const c of arr) { if (out.every((o) => Math.hypot(o.r - c.r, o.g - c.g, o.b - c.b) > 70)) out.push(c); if (out.length >= 3) break; }
  return out.map((c) => "#" + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase());
}

const doLookup = debounce(async () => {
  const name = $("brand").value.trim(), token = ++S.lookupToken;
  S.wiki = null; S.logo = ""; S.brandTone = null;
  if (!S.colorsManual) S.colors = [];
  if (!name || name.length < 2 || !$("autoLookup").checked) { setState(name ? "자동 조회가 꺼져 있어요 — 컬러·분위기를 직접 고를 수 있어요" : "입력하면 브랜드 톤을 자동으로 찾아봐요"); render(); return; }
  setState("🔎 브랜드 정보를 찾는 중…", "busy");
  const key = norm(name), cache = wcache(); let info = cache[key] && Date.now() - cache[key].at < 7 * 864e5 ? cache[key].v : undefined;
  if (info === undefined) { info = await wikiLookup(name); cache[key] = { at: Date.now(), v: info }; save("mk_wiki", cache); }
  if (token !== S.lookupToken) return;
  if (info) {
    S.wiki = info; S.brandTone = MK_.inferTone(info.title + " " + info.desc + " " + info.extract);
    if (info.logo && !S.colorsManual) { S.colors = await extractColors(info.logo); if (token !== S.lookupToken) return; S.logo = info.logo; }
    const ind = MK_.INDUSTRY[S.brandTone.industry]?.[0];
    setState(`✓ 위키백과에서 찾았어요${ind ? " · " + ind : ""}${S.colors.length ? " · 로고 색상 " + S.colors.length + "개" : ""}`, "ok");
  } else setState("위키백과에 없는 브랜드예요 — 내용으로 추정해요. 'AI로 더 정확히'를 쓰면 정확해져요", "warn");
  render();
}, 700);
function setState(t, cls = "") { const e = $("lookupState"); e.textContent = t; e.className = "lookup-state " + cls; }

/* ───────── 옵션 수집 · 화면 ───────── */
function effective() {
  const r = S.research;
  const brandTone = r ? { moods: r.moods.length ? r.moods : S.brandTone?.moods || [], industry: r.industry || S.brandTone?.industry || "" } : S.brandTone || { moods: [], industry: "" };
  return {
    brand: $("brand").value, content: $("content").value, use: S.use, size: $("sizeSel").value, cw: $("cw").value, ch: $("ch").value,
    moods: S.moods || [], style: $("styleSel").value, industry: $("indSel").value, colors: S.colors, brandTone,
    brandNote: r?.style || "", avoidExtra: r?.avoid || "", people: $("people").checked, refs: $("refs").checked,
  };
}

function renderStatic() {
  const groups = [...new Set(MK_.USES.map((u) => u.group))];
  $("uses").innerHTML = groups.map((g) => `<div class="ugroup"><span>${g}</span><div class="uchips">${MK_.USES.filter((u) => u.group === g).map((u) => `<button type="button" class="uc" data-k="${u.key}">${u.label}</button>`).join("")}</div></div>`).join("");
  $("uses").onclick = (e) => { const b = e.target.closest(".uc"); if (!b) return; S.use = b.dataset.k; markStart(); render(); };
  $("sizeSel").innerHTML = `<option value="auto">용도에 맞춰 자동</option>${Object.entries(MK_.SIZES).map(([k, s]) => `<option value="${k}">${s.label} · ${s.w}×${s.h}</option>`).join("")}<option value="custom">직접 입력…</option>`;
  $("styleSel").innerHTML = `<option value="auto">자동 추천</option>${Object.entries(MK_.STYLES).map(([k, s]) => `<option value="${k}">${s.label}</option>`).join("")}`;
  $("indSel").innerHTML = `<option value="auto">자동 분석</option>${Object.entries(MK_.INDUSTRY).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join("")}`;
  const ex = EXAMPLES.map((x, i) => `<button type="button" class="ex" data-i="${i}">${x.label}</button>`).join("");
  $("examples").innerHTML = `<span class="mini">예시</span>${ex}`; $("examples2").innerHTML = ex;
  document.querySelectorAll(".examples").forEach((el) => (el.onclick = (e) => { const b = e.target.closest(".ex"); if (b) applyExample(EXAMPLES[+b.dataset.i]); }));
  $("moods").innerHTML = Object.entries(MK_.MOODS).map(([k, m]) => `<button type="button" class="mc" data-k="${k}">${m.label}</button>`).join("");
  $("moods").onclick = (e) => {
    const b = e.target.closest(".mc"); if (!b) return; const k = b.dataset.k;
    if (!S.moods) S.moods = [...(S.last?.moods || [])];
    S.moods = S.moods.includes(k) ? S.moods.filter((m) => m !== k) : [...S.moods, k].slice(-3);
    if (!S.moods.length) S.moods = null; markStart(); render();
  };
}
function applyExample(x) {
  $("brand").value = x.brand; $("content").value = x.content; S.use = x.use; S.moods = null; S.colorsManual = false; S.research = null; S.tab = {};
  markStart(); doLookup(); render();
}

function renderBrandCard() {
  const name = $("brand").value.trim(), card = $("brandCard"); card.hidden = !name;
  if (!name) return;
  const w = S.wiki, c0 = S.colors[0] || "#7a1626";
  $("bcLogo").innerHTML = S.logo ? `<img src="${esc(S.logo)}" alt="">` : `<span style="background:${c0};color:${lum(c0) > 0.6 ? "#222" : "#fff"}">${esc(name.slice(0, 1))}</span>`;
  $("bcName").textContent = w ? w.title : name;
  $("bcDesc").textContent = w ? (w.desc ? w.desc + " · " : "") + w.extract.slice(0, 90) + (w.extract.length > 90 ? "…" : "") : "자동으로 찾지 못했어요. 컬러를 추가하거나 'AI로 더 정확히'를 사용해 보세요.";
  $("bcSrc").innerHTML = S.research ? "✓ AI 리서치 결과 반영 중" : w ? `출처: <a href="${esc(w.url)}" target="_blank" rel="noopener">${w.lang === "ko" ? "위키백과" : "Wikipedia"}</a> 기반 자동 추정 — 틀리면 아래에서 고칠 수 있어요` : "";
  $("colorEdit").innerHTML = S.colors.map((c, i) => `<span class="sw-chip" style="background:${c}" title="${c}"><button type="button" data-i="${i}" aria-label="삭제">×</button></span>`).join("") +
    `<label class="sw-add" title="컬러 추가">＋<input type="color" id="addColor" value="#7a1626"></label>` + (S.colors.length ? "" : `<span class="mini">컬러가 없으면 분위기 팔레트를 사용해요</span>`);
  $("colorEdit").onclick = (e) => { const b = e.target.closest("button[data-i]"); if (b) { S.colors.splice(+b.dataset.i, 1); S.colorsManual = true; render(); } };
  const ac = $("addColor"); if (ac) ac.onchange = (e) => { S.colors = [...S.colors, e.target.value.toUpperCase()].slice(-3); S.colorsManual = true; render(); };
}

function render() {
  const brand = $("brand").value.trim(), content = $("content").value.trim();
  const showFlow = !!(brand || content);
  $("empty").hidden = showFlow; $("flow").hidden = !showFlow;
  $("customSize").hidden = $("sizeSel").value !== "custom";
  document.querySelectorAll(".uc").forEach((b) => b.classList.toggle("on", b.dataset.k === S.use));
  renderBrandCard();
  const has = !!content;
  $("analysis").hidden = !has; $("slides").hidden = !has; $("secFit").hidden = !has;
  if (!has) { S.last = null; document.querySelectorAll(".mc").forEach((b) => b.classList.remove("on", "sug")); document.documentElement.style.removeProperty("--accent"); return; }
  const r = MK_.build(effective()); S.last = r;
  document.querySelectorAll(".mc").forEach((b) => { b.classList.toggle("on", r.moods.includes(b.dataset.k)); b.classList.toggle("sug", !S.moods && r.moods.includes(b.dataset.k)); });
  $("moodHint").textContent = S.moods ? "직접 선택 · 최대 3개" : "자동 추천 · 눌러서 바꿔 보세요";
  const acc = S.colors.find((c) => lum(c) < 0.55) || (r.palette.find(([, h]) => lum(h) < 0.5) || [0, "#7a1626"])[1];
  document.documentElement.style.setProperty("--accent", acc);

  const sw = [...S.colors, ...r.palette.map(([, h]) => h)].slice(0, 6).map((h, i) => `<i style="background:${h}" title="${h}${i < S.colors.length ? " (브랜드)" : ""}"></i>`).join("");
  const tags = [...new Set(r.slides.flatMap((s) => s.tags))];
  $("analysis").innerHTML = `<div class="panel-head"><span class="num">✦</span><div><h2>이렇게 해석했어요</h2><p>맞지 않으면 왼쪽에서 바꾸면 프롬프트가 바로 갱신돼요</p></div></div>
    <dl class="an"><div><dt>용도·사이즈</dt><dd>${esc(r.use.label)} · ${r.size.w}×${r.size.h} (${esc(r.size.aspect)})</dd></div>
    <div><dt>업종</dt><dd>${esc(r.industryLabel)}</dd></div>
    <div><dt>연출 소품</dt><dd>${tags.length ? tags.map((t) => `<span class="tag">${esc(t)}</span>`).join("") : "키워드가 없어 추상 오브제로 구성"}</dd></div>
    <div><dt>분위기</dt><dd>${r.moods.map((m) => MK_.MOODS[m].label).join(" · ")}</dd></div>
    <div><dt>스타일</dt><dd>${esc(MK_.STYLES[r.style].label)}${$("styleSel").value === "auto" ? " (자동)" : ""}</dd></div>
    <div><dt>헤드카피 자리</dt><dd>${esc(r.copySpace)}</dd></div>
    <div><dt>컬러</dt><dd><span class="sws">${sw}</span><span class="mini">${S.colors.length ? "브랜드 컬러 우선" : "분위기 팔레트"}</span></dd></div></dl>`;

  $("slides").innerHTML = r.slides.map((s, i) => {
    const ti = S.tab[i] || 0, v = s.variants[ti];
    return `<article class="panel slide" data-i="${i}">
      <div class="panel-head"><span class="num">${i + 1}</span><div><h2>${r.slides.length > 1 ? `${i + 1}번째 시안` : "프롬프트"} <small>${esc(s.text.replace(/\s+/g, " ").slice(0, 48))}${s.text.length > 48 ? "…" : ""}</small></h2><p>복사해서 제미나이(이미지 생성)에 붙여넣으세요</p></div>
        <div class="head-actions"><button class="primary sm" data-act="copy" type="button">프롬프트 복사</button><a class="ghost sm" href="https://gemini.google.com/app" target="_blank" rel="noopener">제미나이 ↗</a></div></div>
      <div class="tabs">${s.variants.map((x, k) => `<button type="button" class="tab${k === ti ? " on" : ""}" data-act="tab" data-k="${k}"><b>${x.label}</b><span>${esc(x.styleLabel)}</span></button>`).join("")}</div>
      <textarea class="ptext" rows="11" spellcheck="false">${esc(v.prompt)}</textarea>
      <div class="row"><button class="ghost sm" data-act="short" type="button">한 줄 요약 복사</button>${r.slides.length > 1 ? `<button class="ghost sm" data-act="all" type="button">전체 시안 복사 (현재 안)</button>` : ""}<span class="mini">프롬프트는 직접 고쳐서 써도 돼요</span></div>
    </article>`;
  }).join("");
  $("fitSub").textContent = `${r.use.label} → ${r.size.w}×${r.size.h} (${r.size.aspect})로 자동 맞춰 저장돼요.`;
}

$("slides").addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]"); if (!b || !S.last) return;
  const card = b.closest(".slide"), i = +card.dataset.i, s = S.last.slides[i];
  if (b.dataset.act === "tab") { S.tab[i] = +b.dataset.k; render(); return; }
  const k = S.tab[i] || 0;
  if (b.dataset.act === "copy") { copyText(card.querySelector(".ptext").value, "프롬프트를 복사했어요. 제미나이에 붙여넣으세요"); markStart(); }
  if (b.dataset.act === "short") copyText(s.variants[k].short, "한 줄 요약을 복사했어요");
  if (b.dataset.act === "all") copyText(S.last.slides.map((x, n) => `[${n + 1}번째 시안]\n${x.variants[S.tab[n] || 0].prompt}`).join("\n\n"), "전체 시안을 복사했어요");
});

/* ───────── AI 리서치 붙여넣기 ───────── */
$("btnResearch").onclick = () => { $("researchBox").hidden = !$("researchBox").hidden; };
$("copyResearch").onclick = () => { const n = $("brand").value.trim(); if (!n) return toast("브랜드명을 먼저 입력하세요"); copyText(MK_.researchPrompt(n), "질문을 복사했어요. AI에 붙여넣어 답을 받아오세요"); };
$("applyResearch").onclick = () => {
  const r = MK_.parseResearch($("researchIn").value);
  if (!r.colors.length && !r.moods.length && !r.style) return ($("researchMsg").textContent = "인식할 내용이 없어요. 형식대로 답을 붙여넣었는지 확인하세요.");
  S.research = r; if (r.colors.length) { S.colors = r.colors; S.colorsManual = true; }
  S.moods = null; $("researchMsg").textContent = `✓ 컬러 ${r.colors.length}개 · 분위기 ${r.moods.length}개 반영`; render(); toast("AI 리서치 결과를 반영했어요");
};
$("clearResearch").onclick = () => { S.research = null; $("researchMsg").textContent = ""; render(); };

/* ───────── 이미지 사이즈 맞춤 ───────── */
function addFiles(list) { const imgs = [...list].filter((f) => f.type.startsWith("image/")); if (!imgs.length) return; S.files.push(...imgs); renderQueue(); }
function renderQueue() {
  $("queue").innerHTML = S.files.map((f, i) => `<figure><img src="${URL.createObjectURL(f)}" alt=""><button type="button" data-i="${i}" aria-label="삭제">×</button><figcaption>${esc(f.name || "붙여넣은 이미지")}</figcaption></figure>`).join("");
  $("queue").querySelectorAll("button").forEach((b) => (b.onclick = () => { S.files.splice(+b.dataset.i, 1); renderQueue(); }));
  $("fit").disabled = !S.files.length; $("clearQ").hidden = !S.files.length;
}
async function fitOne(file, w, h) {
  const url = URL.createObjectURL(file), im = new Image(); im.src = url; await im.decode();
  const s = Math.max(w / im.naturalWidth, h / im.naturalHeight), dw = im.naturalWidth * s, dh = im.naturalHeight * s;
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const g = cv.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh); // 비율 유지 + 중앙 크롭
  URL.revokeObjectURL(url);
  return new Promise((ok) => cv.toBlob((b) => ok(b || dataURLtoBlob(cv.toDataURL("image/png"))), "image/png"));
}
function dataURLtoBlob(d) { const [m, b] = d.split(","), bin = atob(b), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: m.match(/:(.*?);/)[1] }); }
async function doFit() {
  if (!S.last || !S.files.length) return;
  const r = S.last, slug = ($("brand").value.trim() || "mockup").replace(/[^\w가-힣-]/g, "") || "mockup";
  $("fit").disabled = true; $("fit").textContent = "처리 중…";
  try {
    for (const f of S.files) { const blob = await fitOne(f, r.size.w, r.size.h); S.results.push({ url: URL.createObjectURL(blob), name: `${slug}_${r.use.key}_${S.results.length + 1}.png`, size: [r.size.w, r.size.h] }); }
    const cnt = S.files.length, sec = (Date.now() - (S.t0 || Date.now())) / 1000;
    if (!S.demo) pushHist({ type: "after", brand: $("brand").value.trim() || "-", channel: r.use.label, n: cnt, sec });
    S.t0 = null; S.files = []; renderQueue();
    $("results").innerHTML = S.results.map((x) => `<div class="res"><div class="frame"><img src="${x.url}" alt="${esc(x.name)}"></div><footer><span><span class="ok">✓</span> ${x.size[0]}×${x.size[1]}</span><a href="${x.url}" download="${esc(x.name)}">저장</a></footer></div>`).join("");
    $("kElapsed").textContent = S.demo ? "—" : fmt(sec); $("resultFoot").hidden = false; toast(`${cnt}장을 ${r.size.w}×${r.size.h}로 맞췄어요`);
  } catch (e) { toast("이미지를 처리하지 못했어요: " + e.message); }
  $("fit").textContent = "선택한 사이즈로 맞추기"; $("fit").disabled = !S.files.length;
}
function saveAll() { S.results.forEach((x, i) => setTimeout(() => { const a = document.createElement("a"); a.href = x.url; a.download = x.name; a.click(); }, i * 250)); }

/* ───────── 측정 리포트 ───────── */
const getHist = () => load("mk_hist2", []);
function pushHist(r) { const h = getHist(); h.push({ ...r, t: Date.now() }); save("mk_hist2", h); }
function renderMeasure() {
  const h = getHist(), avg = (t) => { const a = h.filter((x) => x.type === t); return a.length ? a.reduce((s, x) => s + x.sec, 0) / a.length : null; };
  const b = avg("before"), a = avg("after"), cut = b && a ? Math.round((1 - a / b) * 100) : null;
  $("kpis").innerHTML = `<div><small>Before 평균 (기존 방식)</small><b>${b ? fmt(b) : "-"}</b></div><div><small>After 평균 (이 도구)</small><b>${a ? fmt(a) : "-"}</b></div><div class="${cut > 0 ? "good" : ""}"><small>시간 단축</small><b>${cut !== null ? cut + "%" : "-"}</b></div>`;
  $("hist").innerHTML = h.length ? [...h].reverse().slice(0, 30).map((x) => `<tr><td>${new Date(x.t).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td><td><span class="pill ${x.type}">${x.type === "before" ? "Before" : "After"}</span></td><td>${esc(x.brand || "-")}</td><td>${esc(x.channel || "-")}</td><td>${x.n ?? "-"}</td><td>${fmt(x.sec)}</td></tr>`).join("")
    : `<tr><td colspan="6" style="color:#999;padding:18px 6px">아직 기록이 없어요. 위 타이머로 Before를 재고, 도구를 한 번 사용하면 After가 자동으로 쌓여요.</td></tr>`;
}
function tickClock() { const s = Math.floor((Date.now() - S.tStart) / 1000); $("tClock").textContent = String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); }
function exportCsv() {
  const rows = [["일시", "구분", "브랜드", "용도", "장수", "소요(초)"], ...getHist().map((x) => [new Date(x.t).toLocaleString("ko-KR"), x.type === "before" ? "Before" : "After", x.brand, x.channel, x.n ?? "", Math.round(x.sec)])];
  const csv = "﻿" + rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "mockup_time_log.csv"; a.click();
}

/* ───────── 초기화 ───────── */
async function init() {
  renderStatic();
  $("autoLookup").checked = load("mk_auto", true);
  $("autoLookup").onchange = () => { save("mk_auto", $("autoLookup").checked); doLookup(); };
  $("brand").addEventListener("input", () => { S.colorsManual = false; S.research = null; markStart(); doLookup(); render(); });
  $("content").addEventListener("input", () => { markStart(); render(); });
  ["sizeSel", "styleSel", "indSel", "people", "refs", "cw", "ch"].forEach((id) => $(id).addEventListener("input", render));
  const dz = $("drop");
  dz.onclick = () => $("file").click(); dz.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") $("file").click(); };
  $("file").onchange = (e) => { addFiles(e.target.files); e.target.value = ""; };
  ["dragenter", "dragover"].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.add("over"); }));
  ["dragleave", "drop"].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.remove("over"); }));
  dz.addEventListener("drop", (e) => addFiles(e.dataTransfer.files));
  document.addEventListener("paste", (e) => { if (!$("flow").hidden && e.clipboardData.files.length) addFiles(e.clipboardData.files); });
  $("fit").onclick = doFit; $("clearQ").onclick = () => { S.files = []; renderQueue(); }; $("saveAll").onclick = saveAll;
  $("btnMeasure").onclick = () => { renderMeasure(); $("measure").showModal(); };
  $("tStart").onclick = () => { S.tStart = Date.now(); clearInterval(S.tick); S.tick = setInterval(tickClock, 500); tickClock(); $("tStart").disabled = true; $("tStop").disabled = false; };
  $("tStop").onclick = () => { clearInterval(S.tick); const sec = (Date.now() - S.tStart) / 1000; pushHist({ type: "before", brand: $("brand").value.trim() || "-", channel: S.last?.use.label || "-", n: null, sec }); $("tStart").disabled = false; $("tStop").disabled = true; $("tClock").textContent = "00:00"; renderMeasure(); toast(`Before ${fmt(sec)} 기록`); };
  $("csv").onclick = exportCsv;
  $("wipe").onclick = () => { if (confirm("측정 기록을 모두 지울까요?")) { localStorage.removeItem("mk_hist2"); renderMeasure(); } };
  render(); demo();
}

/* 캡처·시연용: ?demo=1(해석+프롬프트) 2(B안 탭) 3(사이즈 맞춤 샘플) */
async function demo() {
  const d = +new URLSearchParams(location.search).get("demo"); if (!d) return;
  S.demo = true; applyExample(EXAMPLES[0]);
  for (let i = 0; i < 60 && !(S.wiki || document.querySelector(".lookup-state.warn")); i++) await new Promise((r) => setTimeout(r, 250));
  await new Promise((r) => setTimeout(r, 600)); render();
  if (d === 2) { S.tab[0] = 1; S.tab[1] = 1; render(); }
  if (d === 3) {
    const cv = document.createElement("canvas"); cv.width = 1400; cv.height = 1400; const g = cv.getContext("2d");
    const c = S.colors[0] || "#7a1626", gr = g.createLinearGradient(0, 0, 1400, 1400); gr.addColorStop(0, c); gr.addColorStop(1, "#f4e8dc"); g.fillStyle = gr; g.fillRect(0, 0, 1400, 1400);
    g.fillStyle = "rgba(255,255,255,.85)"; g.beginPath(); g.arc(900, 760, 320, 0, 7); g.fill(); g.fillStyle = "rgba(0,0,0,.15)"; g.beginPath(); g.arc(520, 880, 180, 0, 7); g.fill();
    const blob = await new Promise((ok) => cv.toBlob(ok, "image/png")); S.files.push(new File([blob], "제미나이_생성결과_샘플.png", { type: "image/png" })); renderQueue(); await doFit();
  }
}
init();
