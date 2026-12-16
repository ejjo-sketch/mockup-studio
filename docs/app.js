/* Mockup Studio — 서버 없이 브라우저에서만 동작하는 시안·목업 자동화 (GitHub Pages 배포용) */
const $ = (id) => document.getElementById(id);
const S = { channels: {}, brands: [], chan: "slide", n: 3, run: null, files: [], results: [], tick: null, tStart: 0 };

/* ---------- 유틸 ---------- */
const fmt = (s) => (s >= 60 ? `${Math.floor(s / 60)}분 ${Math.round(s % 60)}초` : `${Math.round(s)}초`);
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let toastTimer;
function toast(msg) {
  const t = $("toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
}
const hex = (s) => (String(s).match(/#[0-9a-fA-F]{6}/) || [null])[0];
const lum = (h) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

/* ---------- 브라우저 저장소(내가 불러온 브랜드: 이 브라우저에만 저장) ---------- */
const idb = () => new Promise((ok, ng) => {
  const r = indexedDB.open("mockup-studio", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("brands");
  r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error);
});
const idbPut = async (k, v) => { const d = await idb(); return new Promise((ok, ng) => { const t = d.transaction("brands", "readwrite"); t.objectStore("brands").put(v, k); t.oncomplete = ok; t.onerror = () => ng(t.error); }); };
const idbAll = async () => { const d = await idb(); return new Promise((ok, ng) => { const q = d.transaction("brands").objectStore("brands").getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => ng(q.error); }); };

/* ---------- 데이터 로드 ---------- */
async function getJSON(u) { try { const r = await fetch(u, { cache: "no-store" }); return r.ok ? await r.json() : null; } catch { return null; } }
async function loadBrands() {
  const list = [];
  const pub = await getJSON("data/brands.json");
  (pub?.brands || []).forEach((b) => list.push({ ...b, source: "공개 예시", refs: (b.refs || []).map((r) => ({ name: r.split("/").pop(), url: r })) }));
  const loc = await getJSON("local/manifest.json"); // 내 PC에서만 생성되는 파일(깃허브에 올라가지 않음)
  (loc?.brands || []).forEach((b) => list.push({ ...b, source: "내 PC", refs: (b.refs || []).map((r) => ({ name: decodeURIComponent(r.split("/").pop()), url: r })) }));
  try {
    (await idbAll()).forEach((b) => list.push({ ...b, source: "불러옴", refs: (b.refBlobs || []).map((f) => ({ name: f.name, url: URL.createObjectURL(f) })) }));
  } catch { /* 저장소를 못 쓰는 환경 */ }
  const seen = new Set();
  S.brands = list.filter((b) => (seen.has(b.key) ? false : seen.add(b.key)));
}

/* ---------- 화면: 브리프 ---------- */
function curBrand() { return S.brands.find((b) => b.key === $("brand").value) || S.brands[0]; }
function renderBrands(selectKey) {
  $("brand").innerHTML = S.brands.map((b) => `<option value="${esc(b.key)}">${esc(b.name)} · 레퍼런스 ${b.refs.length}장${b.source === "공개 예시" ? "" : ` (${b.source})`}</option>`).join("");
  const top = selectKey || [...S.brands].sort((a, b) => b.refs.length - a.refs.length)[0]?.key;
  if (top) $("brand").value = top;
  showBrand();
}
function showBrand() {
  const b = curBrand(); if (!b) return;
  $("tone").textContent = b.tone || "";
  const cols = (b.palette || []).map(hex).filter(Boolean);
  $("swatches").innerHTML = cols.map((c, i) => `<i style="background:${c}" title="${esc(b.palette[i])}"></i>`).join("");
  const pick = cols.find((c) => lum(c) < 0.5) || "#7a1626";
  document.documentElement.style.setProperty("--accent", pick);
}
function renderChannels() {
  $("channels").innerHTML = Object.entries(S.channels).map(([k, c]) => {
    const [w, h] = c.aspect.split(":").map(Number); const hh = 30, ww = Math.round((hh * w) / h);
    return `<button type="button" class="ch${k === S.chan ? " on" : ""}" data-k="${k}"><span class="shape" style="width:${Math.min(ww, 54)}px"></span><b>${esc(c.short || k)}</b><small>${c.aspect}<br>${c.size[0]}×${c.size[1]}</small></button>`;
  }).join("");
  document.querySelectorAll(".ch").forEach((e) => (e.onclick = () => { S.chan = e.dataset.k; renderChannels(); }));
}

/* ---------- 프롬프트 조립 (mockup.py 의 build_prompt 와 동일 규칙) ---------- */
function buildPrompt(b, c, subject) {
  const L = [
    `Create a high-quality marketing mockup image for: ${c.label}.`,
    `Subject: ${subject}`,
    b.tone && `Brand tone: ${b.tone}`,
    (b.palette || []).length && `Color palette: ${b.palette.join(", ")}`,
    (b.style || []).length && `Visual style: ${b.style.join(", ")}`,
    `Composition: ${c.hint}. Aspect ratio ${c.aspect}.`,
    (b.avoid || []).length && `Avoid: ${b.avoid.join(", ")}.`,
    "Do not include any text, logos or watermarks in the image.",
    b.reference_note && `Reference note: ${b.reference_note}`,
    `Generate ${S.n} variations. Output aspect ratio ${c.aspect}.`,
  ];
  return L.filter(Boolean).join("\n");
}

function prepare() {
  $("err").textContent = "";
  const b = curBrand(), c = S.channels[S.chan], subject = $("subject").value.trim();
  if (!b) return ($("err").textContent = "브랜드를 먼저 선택해 주세요.");
  if (!subject) { $("subject").focus(); return ($("err").textContent = "주제를 입력해 주세요."); }
  const prompt = buildPrompt(b, c, subject);
  S.run = { brand: b, chan: S.chan, t0: Date.now() }; S.files = []; S.results = [];
  $("prompt").value = prompt;
  const sw = (b.palette || []).map(hex).filter(Boolean).map((h) => `<i style="background:${h}"></i>`).join("");
  const row = (k, v) => `<div class="pc"><b>${k}</b><span>${v}</span></div>`;
  $("promptChips").innerHTML = [
    row("주제", esc(subject)), b.tone && row("브랜드 톤", esc(b.tone)), sw && row("팔레트", `<span class="sw">${sw}</span>`),
    (b.style || []).length && row("스타일", esc(b.style.join(" · "))),
    row("채널 구도", `${esc(c.short)} ${c.aspect} · ${c.size[0]}×${c.size[1]} — ${esc(c.hint)}`),
    (b.avoid || []).length && row("피할 것", esc(b.avoid.join(", "))),
  ].filter(Boolean).join("");
  $("refCount").textContent = `${b.refs.length}장`;
  $("refs").innerHTML = b.refs.length
    ? b.refs.map((r) => `<a href="${esc(r.url)}" download="${esc(r.name)}" title="클릭하면 저장 · 끌어서 제미나이에 첨부"><img src="${esc(r.url)}" alt="${esc(r.name)}" draggable="true"><span class="tag">${esc(r.name)}</span></a>`).join("")
    : `<div class="refs-empty">이 브랜드에는 레퍼런스가 없어요. 「＋ 브랜드 불러오기」로 JSON과 이미지를 함께 선택해 추가하세요.</div>`;
  $("fitSub").textContent = `결과는 ${c.size[0]}×${c.size[1]} (${c.aspect})로 자동 맞춰 저장됩니다.`;
  $("results").innerHTML = ""; $("resultFoot").hidden = true; renderQueue();
  $("empty").hidden = true; $("flow").hidden = false; progress(2);
  copyPrompt(true);
  if (!S.demo) $("secPrompt").scrollIntoView({ behavior: "smooth", block: "start" });
}
function progress(n) { $("p2").className = n >= 2 ? (n > 2 ? "done" : "on") : ""; $("p3").className = n >= 3 ? "on" : ""; }
async function copyPrompt(auto) {
  const t = $("prompt").value;
  try { await navigator.clipboard.writeText(t); } catch { $("prompt").select(); document.execCommand("copy"); }
  $("copy").textContent = "복사됨 ✓"; setTimeout(() => ($("copy").textContent = "프롬프트 복사"), 1600);
  toast(auto ? "프롬프트가 복사됐어요. 제미나이에 붙여넣으세요" : "복사했어요");
}

/* ---------- 3단계: 사이즈 맞춤 ---------- */
function addFiles(list) {
  const imgs = [...list].filter((f) => f.type.startsWith("image/"));
  if (!imgs.length) return;
  S.files.push(...imgs); renderQueue(); progress(3);
}
function renderQueue() {
  $("queue").innerHTML = S.files.map((f, i) => `<figure><img src="${URL.createObjectURL(f)}" alt=""><button type="button" data-i="${i}" aria-label="삭제">×</button><figcaption>${esc(f.name || "붙여넣은 이미지")}</figcaption></figure>`).join("");
  $("queue").querySelectorAll("button").forEach((b) => (b.onclick = () => { S.files.splice(+b.dataset.i, 1); renderQueue(); }));
  $("fit").disabled = !S.files.length; $("clearQ").hidden = !S.files.length;
}
async function fitOne(file, w, h) {
  const url = URL.createObjectURL(file), im = new Image();
  im.src = url; await im.decode();
  const s = Math.max(w / im.naturalWidth, h / im.naturalHeight), dw = im.naturalWidth * s, dh = im.naturalHeight * s;
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const g = cv.getContext("2d"); g.imageSmoothingQuality = "high";
  g.drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh); // 비율 유지 + 중앙 크롭(cover)
  URL.revokeObjectURL(url);
  return new Promise((ok) => cv.toBlob((b) => ok(b || dataURLtoBlob(cv.toDataURL("image/png"))), "image/png"));
}
function dataURLtoBlob(d) { const [m, b] = d.split(","), bin = atob(b); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: m.match(/:(.*?);/)[1] }); }
async function doFit() {
  if (!S.run || !S.files.length) return;
  const c = S.channels[S.run.chan]; $("fit").disabled = true; $("fit").textContent = "처리 중…";
  try {
    for (const f of S.files) {
      const blob = await fitOne(f, c.size[0], c.size[1]);
      S.results.push({ url: URL.createObjectURL(blob), name: `${S.run.brand.key}_${S.run.chan}_${S.results.length + 1}.png`, size: c.size });
    }
    const sec = (Date.now() - S.run.t0) / 1000, cnt = S.files.length;
    if (!S.demo) pushHist({ type: "after", brand: S.run.brand.name, channel: c.short, n: cnt, sec });
    S.files = []; renderQueue();
    $("results").innerHTML = S.results.map((r) => `<div class="res"><div class="frame"><img src="${r.url}" alt="${esc(r.name)}"></div><footer><span><span class="ok">✓</span> ${r.size[0]}×${r.size[1]}</span><a href="${r.url}" download="${esc(r.name)}">저장</a></footer></div>`).join("");
    $("kElapsed").textContent = S.demo ? "—" : fmt(sec); $("resultFoot").hidden = false;
    toast(`${cnt}장을 ${c.size[0]}×${c.size[1]}로 맞췄어요`);
  } catch (e) { $("err").textContent = "이미지를 처리하지 못했어요: " + e.message; }
  $("fit").textContent = "채널 사이즈로 맞추기"; $("fit").disabled = !S.files.length;
}
function saveAll() { S.results.forEach((r, i) => setTimeout(() => { const a = document.createElement("a"); a.href = r.url; a.download = r.name; a.click(); }, i * 250)); }

/* ---------- 측정 리포트 ---------- */
const getHist = () => load("mk_hist", []);
function pushHist(r) { const h = getHist(); h.push({ ...r, t: Date.now() }); localStorage.setItem("mk_hist", JSON.stringify(h)); }
function renderMeasure() {
  const h = getHist(), avg = (t) => { const a = h.filter((x) => x.type === t); return a.length ? a.reduce((s, x) => s + x.sec, 0) / a.length : null; };
  const b = avg("before"), a = avg("after"), cut = b && a ? Math.round((1 - a / b) * 100) : null;
  $("kpis").innerHTML = `<div><small>Before 평균 (기존 방식)</small><b>${b ? fmt(b) : "-"}</b></div><div><small>After 평균 (이 도구)</small><b>${a ? fmt(a) : "-"}</b></div><div class="${cut > 0 ? "good" : ""}"><small>시간 단축</small><b>${cut !== null ? cut + "%" : "-"}</b></div>`;
  $("hist").innerHTML = h.length
    ? [...h].reverse().slice(0, 30).map((x) => `<tr><td>${new Date(x.t).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td><td><span class="pill ${x.type}">${x.type === "before" ? "Before" : "After"}</span></td><td>${esc(x.brand || "-")}</td><td>${esc(x.channel || "-")}</td><td>${x.n ?? "-"}</td><td>${fmt(x.sec)}</td></tr>`).join("")
    : `<tr><td colspan="6" style="color:#999;padding:18px 6px">아직 기록이 없어요. 위 타이머로 Before를 재고, 도구를 한 번 사용하면 After가 자동으로 쌓여요.</td></tr>`;
}
function tickClock() { const s = Math.floor((Date.now() - S.tStart) / 1000); $("tClock").textContent = String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); }
function exportCsv() {
  const rows = [["일시", "구분", "브랜드", "채널", "장수", "소요(초)"], ...getHist().map((x) => [new Date(x.t).toLocaleString("ko-KR"), x.type === "before" ? "Before" : "After", x.brand, x.channel, x.n ?? "", Math.round(x.sec)])];
  const csv = "﻿" + rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "mockup_time_log.csv"; a.click();
}

/* ---------- 브랜드 불러오기 ---------- */
async function importBrand(files) {
  const all = [...files], js = all.find((f) => f.name.toLowerCase().endsWith(".json")), imgs = all.filter((f) => f.type.startsWith("image/"));
  if (!js) return toast("브랜드 JSON 파일도 함께 선택해 주세요");
  try {
    const j = JSON.parse(await js.text());
    if (!j.name) throw new Error("name 항목이 없어요");
    const key = (j.key || js.name.replace(/\.json$/i, "")).replace(/[^\w가-힣-]/g, "");
    await idbPut(key, { key, name: j.name, tone: j.tone || "", palette: j.palette || [], style: j.style || [], avoid: j.avoid || [], reference_note: j.reference_note || "", refBlobs: imgs });
    await loadBrands(); renderBrands(key); toast(`'${j.name}' 브랜드를 이 브라우저에 저장했어요`);
  } catch (e) { toast("불러오지 못했어요: " + e.message); }
}

/* ---------- 초기화 ---------- */
async function init() {
  const ch = await getJSON("data/channels.json");
  S.channels = ch?.channels || {};
  await loadBrands(); renderBrands(); renderChannels();
  $("brand").onchange = showBrand;
  $("nMinus").onclick = () => { S.n = Math.max(1, S.n - 1); $("nOut").textContent = S.n; };
  $("nPlus").onclick = () => { S.n = Math.min(4, S.n + 1); $("nOut").textContent = S.n; };
  $("go").onclick = prepare;
  $("subject").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) prepare(); });
  $("copy").onclick = () => copyPrompt(false);
  const dz = $("drop");
  dz.onclick = () => $("file").click();
  dz.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") $("file").click(); };
  $("file").onchange = (e) => { addFiles(e.target.files); e.target.value = ""; };
  ["dragenter", "dragover"].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.add("over"); }));
  ["dragleave", "drop"].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.remove("over"); }));
  dz.addEventListener("drop", (e) => addFiles(e.dataTransfer.files));
  document.addEventListener("paste", (e) => { if (!$("flow").hidden && e.clipboardData.files.length) addFiles(e.clipboardData.files); });
  $("fit").onclick = doFit; $("clearQ").onclick = () => { S.files = []; renderQueue(); }; $("saveAll").onclick = saveAll;
  $("importFile").onchange = (e) => { importBrand(e.target.files); e.target.value = ""; };
  $("btnMeasure").onclick = () => { renderMeasure(); $("measure").showModal(); };
  $("tStart").onclick = () => { S.tStart = Date.now(); clearInterval(S.tick); S.tick = setInterval(tickClock, 500); tickClock(); $("tStart").disabled = true; $("tStop").disabled = false; };
  $("tStop").onclick = () => {
    clearInterval(S.tick); const sec = (Date.now() - S.tStart) / 1000;
    const b = curBrand(); pushHist({ type: "before", brand: b?.name, channel: S.channels[S.chan]?.short, n: null, sec });
    $("tStart").disabled = false; $("tStop").disabled = true; $("tClock").textContent = "00:00"; renderMeasure(); toast(`Before ${fmt(sec)} 기록`);
  };
  $("csv").onclick = exportCsv;
  $("wipe").onclick = () => { if (confirm("측정 기록을 모두 지울까요?")) { localStorage.removeItem("mk_hist"); renderMeasure(); } };
  demo();
}

/* 캡처·시연용: ?demo=1(브리프) 2(프롬프트) 3(결과) */
async function demo() {
  const d = +new URLSearchParams(location.search).get("demo"); if (!d) return;
  S.demo = true;
  S.chan = "slide"; renderChannels(); $("subject").value = "연말 선물 기획전 — 골드 리본이 둘린 선물 상자와 와인잔";
  if (d === 1) return;
  prepare(); if (d === 2) return;
  const b = curBrand();
  const pick = (b.refs.length ? b.refs : []).slice(0, 2);
  for (const r of pick) { const blob = await (await fetch(r.url)).blob(); S.files.push(new File([blob], "gemini_result.jpg", { type: blob.type })); }
  renderQueue(); await doFit();
}
init();
