#!/usr/bin/env node
/* 터미널/Claude Code용 프롬프트 생성기 — 웹앱과 같은 docs/engine.js 를 사용한다.
 * 사용: node tools/prompt.js --brand 스타벅스 --use p_cover --content "봄 신메뉴 딸기 라떼 런칭" [--colors "#00704A,#1E3932"] [--moods warm,premium] [--variant B] [--short] [--list]
 */
const MK = require("../docs/engine.js");
const a = {}; const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) { const k = argv[i]; if (k.startsWith("--")) { const v = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true; a[k.slice(2)] = v; } }
if (a.list) { for (const u of MK.USES) { const s = MK.sizeOf(u.size); console.log(`${u.key.padEnd(10)} ${u.group} / ${u.label}  (${s.w}x${s.h})`); } process.exit(0); }
if (a.research) { console.log(MK.researchPrompt(String(a.research))); process.exit(0); }
if (!a.content) { console.error('필수: --content "내용"  (용도 목록: --list, 브랜드 리서치 질문: --research 브랜드명)'); process.exit(1); }
const r = MK.build({
  brand: a.brand || "", content: String(a.content).replace(/\\n/g, "\n"), use: a.use || "p_cover", size: a.size || "auto", cw: a.w, ch: a.h,
  colors: a.colors ? String(a.colors).split(",") : [], moods: a.moods ? String(a.moods).split(",") : [], style: a.style || "auto",
  brandNote: a.note || "", avoidExtra: a.avoid || "", people: !!a.people, refs: !!a.refs,
});
console.log(`# ${r.use.label} · ${r.size.w}x${r.size.h} (${r.size.aspect}) · 업종 ${r.industryLabel} · 분위기 ${r.moods.join("/")} · 헤드카피 자리 ${r.copySpace}\n`);
r.slides.forEach((s, i) => {
  const vs = a.variant ? s.variants.filter((v) => v.id === String(a.variant).toUpperCase()) : s.variants;
  vs.forEach((v) => { console.log(`## ${i + 1}번째 시안 · ${v.label} (${v.styleLabel})\n${a.short ? v.short : v.prompt}\n`); });
});
