/* Mockup Studio 프롬프트 엔진 — 브라우저/Node 공용(DOM 없음)
 * 입력(브랜드명·내용·용도) → 업종/분위기/연출 소품 추정 → 구도·여백·사이즈 규칙이 반영된 이미지 프롬프트 3안
 */
(function (root) {
  /* ───────── 사이즈 ───────── */
  const SIZES = {
    slide:  { label: "와이드 16:9",        w: 1920, h: 1080, aspect: "16:9" },
    feed45: { label: "세로 4:5",           w: 1080, h: 1350, aspect: "4:5" },
    square: { label: "정방형 1:1",         w: 1080, h: 1080, aspect: "1:1" },
    story:  { label: "세로 9:16",          w: 1080, h: 1920, aspect: "9:16" },
    x:      { label: "X 16:9",             w: 1600, h: 900,  aspect: "16:9" },
    yt:     { label: "유튜브 16:9",        w: 1280, h: 720,  aspect: "16:9" },
    meta:   { label: "광고 1.91:1",        w: 1200, h: 628,  aspect: "1.91:1" },
    banner2:{ label: "배너 2:1",           w: 1200, h: 600,  aspect: "2:1" },
    wide3:  { label: "초와이드 3:1",       w: 1500, h: 500,  aspect: "3:1" },
    poster: { label: "포스터 2:3",         w: 1200, h: 1800, aspect: "2:3" },
    a4:     { label: "A4 세로",            w: 1240, h: 1754, aspect: "A4 (1:1.41)" },
  };
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  function sizeOf(key, cw, ch) {
    if (key === "custom") {
      const w = Math.max(64, Math.min(8000, +cw || 1080)), h = Math.max(64, Math.min(8000, +ch || 1080));
      const g = gcd(w, h), a = w / g, b = h / g;
      return { key, label: `직접 ${w}×${h}`, w, h, aspect: a < 40 && b < 40 ? `${a}:${b}` : `1:${(h / w).toFixed(2)}` };
    }
    return { key, ...(SIZES[key] || SIZES.slide) };
  }
  const kindOf = (s) => (s.w / s.h > 1.2 ? "wide" : s.w / s.h < 0.85 ? "tall" : "square");

  /* ───────── 용도(어디에 쓰나) ───────── */
  const USES = [
    { key: "p_cover", group: "제안서·문서", label: "제안서 표지", size: "slide", role: "cover" },
    { key: "p_inner", group: "제안서·문서", label: "제안서 내지·컨셉", size: "slide", role: "concept" },
    { key: "p_bg", group: "제안서·문서", label: "텍스트 많은 장표 배경", size: "slide", role: "bg" },
    { key: "sns_feed", group: "SNS", label: "인스타 피드", size: "feed45", role: "product" },
    { key: "sns_story", group: "SNS", label: "스토리·릴스", size: "story", role: "concept", note: "keep all important content inside the central 65% vertically because the top 14% and bottom 20% are covered by app UI" },
    { key: "sns_x", group: "SNS", label: "X 게시물", size: "x", role: "concept", note: "keep the key subject inside the central 80% so nothing is cropped in the timeline" },
    { key: "yt", group: "SNS", label: "유튜브 썸네일", size: "yt", role: "product", note: "high contrast, bold simple shapes, the main subject large (about half of the frame) so it stays readable at small size" },
    { key: "ad_meta", group: "광고 소재", label: "메타·SNS 광고", size: "meta", role: "product", note: "keep the key subject inside the central 80% because platforms crop the edges" },
    { key: "ad_banner", group: "광고 소재", label: "디스플레이 배너", size: "banner2", role: "product", note: "simple, instantly readable at small size with strong focal contrast" },
    { key: "ad_wide", group: "광고 소재", label: "와이드 헤더", size: "wide3", role: "cover", note: "ultra-wide panoramic composition, subject far right, a long calm area on the left" },
    { key: "ad_thumb", group: "광고 소재", label: "쇼핑·검색 썸네일", size: "square", role: "product", note: "clean and attention-grabbing on a very small thumbnail" },
    { key: "ec_hero", group: "이커머스", label: "기획전 메인 비주얼", size: "feed45", role: "cover" },
    { key: "ec_event", group: "이커머스", label: "이벤트 키비주얼", size: "feed45", role: "concept" },
    { key: "off_poster", group: "오프라인", label: "옥외·지하철 포스터", size: "poster", role: "cover", note: "bold poster composition that reads from a distance" },
    { key: "off_popup", group: "오프라인", label: "팝업·행사 현수막", size: "wide3", role: "concept", note: "ultra-wide panoramic composition, a long calm area for the headline" },
    { key: "off_flyer", group: "오프라인", label: "전단·A4", size: "a4", role: "cover", note: "leave the bottom 25% calm for details" },
    { key: "m_phone", group: "목업", label: "앱 화면 목업", size: "feed45", role: "device", device: "phone" },
    { key: "m_web", group: "목업", label: "웹사이트 목업", size: "slide", role: "device", device: "laptop" },
    { key: "m_pack", group: "목업", label: "패키지·굿즈 목업", size: "square", role: "package" },
    { key: "m_store", group: "목업", label: "매장·쇼윈도 목업", size: "slide", role: "scene", note: "a storefront or window display scene" },
  ];

  const ROLE_EN = { cover: "hero cover visual", concept: "concept / mood visual", product: "product hero visual", device: "device mockup scene", scene: "styled scene visual", bg: "calm background visual for text-heavy layouts", package: "package and merchandise mockup" };

  function composition(role, kind, use) {
    const wide = kind === "wide", copy = wide ? "the left 45% of the frame" : "the top 35% of the frame";
    switch (role) {
      case "cover": return wide
        ? "the hero subject fills the right 50% of the frame with a strong focal point; the left 45% is left as calm, clean empty space for a large headline"
        : "the hero subject sits in the lower 60% of the frame with a strong focal point; the top 35% is left as calm, clean empty space for a large headline";
      case "concept": return `a full-bleed atmospheric scene with layered depth (foreground, midground, background) and one calm low-detail area (${copy}) for overlay text`;
      case "product": return "one hero object, centered or on a rule-of-thirds point, with one or two supporting props, a generous clean surround and crisp focus";
      case "device": return use.device === "laptop"
        ? "an open laptop and a smartphone on a styled set, both screens BLANK with only a soft glow (no UI, no text, no logos) so the real screen can be composited later"
        : "a modern smartphone floating at a slight angle with its screen BLANK and softly glowing (no UI, no text, no logos) so the real screen can be composited later, with props echoing the brand around it";
      case "scene": return "a styled real-world scene with props placed as if just used, shallow depth of field and a lived-in feel";
      case "bg": return "a minimal backdrop: a smooth gradient or subtle texture with two or three small accents near the edges and at least 70% calm empty area for text, with low-contrast details";
      case "package": return "a product package mockup (choose the box, bag, tumbler or tote that fits the message) with a BLANK label area (no text, no logo), shown on a styled set with two or three supporting props";
      default: return "a balanced composition with a clear focal point";
    }
  }

  /* ───────── 분위기 ───────── */
  const MOODS = {
    premium:   { label: "프리미엄·고급",  adj: "luxurious, refined, elegant", light: "soft cinematic key light with gentle rim highlights and glossy reflections", pal: [["ink black", "#1B1B1F"], ["champagne gold", "#D4AF6A"], ["warm ivory", "#F2EBE0"]] },
    warm:      { label: "따뜻·포근",      adj: "warm, cozy, inviting",        light: "soft golden window light with a gentle falloff", pal: [["terracotta", "#C47A4A"], ["cream", "#F2D9B8"], ["coffee brown", "#8B5A3C"]] },
    minimal:   { label: "미니멀·깔끔",    adj: "minimal, clean, modern",       light: "even soft studio light with delicate shadows", pal: [["off-white", "#F5F5F3"], ["light grey", "#CFCFCB"], ["charcoal", "#2B2B30"]] },
    energetic: { label: "활기·에너지",    adj: "vibrant, joyful, energetic",   light: "bright punchy light with crisp highlights", pal: [["coral red", "#FF5A3C"], ["sunny yellow", "#FFC83D"], ["deep navy", "#2B2D42"]] },
    trendy:    { label: "트렌디·힙",      adj: "trendy, bold, youthful",       light: "hard directional light with graphic shadows", pal: [["electric violet", "#7B5CFF"], ["hot pink", "#FF6FB5"], ["near black", "#0F0F14"]] },
    trust:     { label: "신뢰·전문",      adj: "trustworthy, calm, professional", light: "clean even light with a crisp, calm feel", pal: [["deep blue", "#0B3D91"], ["pale blue", "#E8EEF7"], ["white", "#FFFFFF"]] },
    romantic:  { label: "감성·로맨틱",    adj: "romantic, soft, dreamy",       light: "diffused pastel light with a gentle glow", pal: [["blush pink", "#F4B6C2"], ["lavender", "#E8D5E8"], ["soft cream", "#FFF4F0"]] },
    tech:      { label: "테크·미래",      adj: "futuristic, intelligent, sleek", light: "cool glowing light with refractions and depth haze", pal: [["midnight blue", "#0A0F2C"], ["cyan", "#3DDCFF"], ["violet", "#8A5CFF"]] },
    nature:    { label: "자연·친환경",    adj: "natural, fresh, calming",      light: "fresh natural daylight with soft shadows", pal: [["forest green", "#2F4A3A"], ["sage", "#A8C3A0"], ["linen", "#F1EBDD"]] },
    festive:   { label: "축제·시즌",      adj: "festive, celebratory, sparkling", light: "warm glowing light with sparkling highlights", pal: [["crimson", "#7A1626"], ["pine green", "#2F4A3A"], ["gold", "#D4AF6A"]] },
  };

  /* ───────── 비주얼 스타일 ───────── */
  const STYLES = {
    studio3d:  { label: "프리미엄 3D 스튜디오", text: "photorealistic high-end 3D studio still life, hero objects on a sculpted pedestal, glossy reflective floor, tactile materials, shallow depth of field, 85mm lens look, ultra-detailed" },
    photo:     { label: "라이프스타일 사진",    text: "natural lifestyle photography, styled but candid, soft daylight, 35mm lens, shallow depth of field, realistic textures, subtle film grain" },
    flatlay:   { label: "플랫레이(탑뷰)",      text: "top-down flat lay on a seamless surface, balanced arrangement with generous negative space, soft diffused overhead light, subtle long shadows" },
    iso3d:     { label: "3D 일러스트",          text: "stylized 3D illustration, soft clay-like materials, rounded geometric forms, gentle isometric perspective, clean studio backdrop, subtle ambient occlusion" },
    editorial: { label: "에디토리얼 그래픽",    text: "bold editorial graphic composition, flat colour blocks with cut-paper layers and soft shadows, geometric shapes, poster-like high contrast" },
    gradient:  { label: "그라데이션·추상",      text: "abstract gradient scene with glass and light refractions, floating translucent shapes, soft glow, smooth mesh-gradient background, depth haze" },
  };
  const ALT = { studio3d: ["photo", "iso3d"], photo: ["studio3d", "flatlay"], flatlay: ["studio3d", "editorial"], iso3d: ["studio3d", "gradient"], editorial: ["iso3d", "flatlay"], gradient: ["studio3d", "iso3d"] };
  const VLABEL = ["A안", "B안", "C안"];

  function autoStyle(role, moods, ind) {
    if (role === "scene") return "photo";
    if (role === "bg") return "gradient";
    if (moods.includes("tech")) return role === "device" ? "gradient" : "gradient";
    if (ind === "kids" || (moods[0] === "energetic" && role !== "cover")) return "iso3d";
    if (moods.includes("minimal") && role === "product") return "flatlay";
    if (ind === "food" && role === "product") return "photo";
    return "studio3d";
  }

  /* ───────── 업종 ───────── */
  const INDUSTRY = {
    beauty: ["뷰티", ["romantic", "premium"]], fashion: ["패션", ["trendy", "premium"]], food: ["식음료", ["warm", "energetic"]],
    tech: ["앱·IT", ["tech", "trendy"]], finance: ["금융", ["trust", "premium"]], travel: ["여행", ["romantic", "nature"]],
    living: ["리빙", ["warm", "minimal"]], kids: ["키즈", ["warm", "energetic"]], health: ["건강·운동", ["nature", "energetic"]],
    auto: ["모빌리티", ["tech", "premium"]], commerce: ["커머스", ["energetic", "premium"]], general: ["일반", ["minimal"]],
  };

  /* ───────── 문구 → 시각 소품(핵심 규칙표) ───────── */
  const K = [
    ["쿠폰|할인|세일|특가|딜|%|혜택|프로모션", "할인·쿠폰", "a blank ticket-shaped coupon card and a plain price-tag shape (no printed text), with ribbon accents", ["energetic"], "commerce"],
    ["연말|크리스마스|홀리데이|성탄", "연말·홀리데이", "gift boxes with satin ribbons, glass ornament baubles, pine sprigs and warm fairy lights", ["festive", "premium"], ""],
    ["선물|기프트", "선물", "elegantly wrapped gift boxes with satin ribbon and a small blank gift tag", ["festive", "romantic"], ""],
    ["신년|새해", "신년", "champagne glasses, gold confetti and a soft sparkle of light", ["festive", "premium"], ""],
    ["봄|벚꽃|꽃", "봄", "cherry blossom petals and fresh flowers in soft pastel daylight", ["romantic", "nature"], ""],
    ["여름|썸머|휴가|바캉스|워터", "여름", "sunlit water reflections, citrus slices and palm-leaf shadows", ["energetic", "nature"], ""],
    ["가을|단풍", "가을", "fallen maple leaves, warm amber light and woven textures", ["warm"], ""],
    ["겨울|눈|스노우|윈터", "겨울", "fresh snow, frosted glass and chunky wool knit textures", ["warm", "festive"], ""],
    ["신제품|신상|신메뉴|런칭|론칭|출시|오픈|그랜드", "신제품·런칭", "a product-reveal moment: the hero object on a pedestal under a soft spotlight with a hint of curtain or ribbon", ["premium", "energetic"], ""],
    ["앱|어플|모바일|다운로드|설치", "앱", "a modern smartphone with a blank, softly glowing screen and floating accent shapes", ["tech", "trendy"], "tech"],
    ["멤버십|구독|회원|가입|웰컴", "멤버십", "a blank membership card, an invitation envelope with a wax seal and a golden key", ["premium"], ""],
    ["배송|택배|물류|새벽", "배송", "neatly stacked kraft parcel boxes with ribbon and soft motion shadows", ["trust", "energetic"], "commerce"],
    ["AI|인공지능|추천|개인화|맞춤", "AI·맞춤", "soft luminous orbs and flowing translucent glass shapes suggesting intelligence", ["tech"], "tech"],
    ["데이터|성과|분석|리포트|ROAS|지표|효율", "데이터·성과", "abstract 3D rising bar columns and glass steps (no numbers or labels)", ["trust", "tech"], ""],
    ["성장|상승|증가|확대", "성장", "ascending stepped platforms with a young sprout growing from them", ["nature", "trust"], ""],
    ["보안|안전|신뢰|보호", "보안·신뢰", "a glass shield and a polished lock form with calm blue light", ["trust"], "finance"],
    ["커피|카페|라떼|디저트|베이커리|빵", "커피·디저트", "a coffee cup with gentle steam, coffee beans and a pastry on a ceramic plate", ["warm"], "food"],
    ["딸기|과일|주스|샐러드|신선", "신선 식품", "fresh fruit with water droplets and green leaves", ["energetic", "nature"], "food"],
    ["뷰티|스킨|화장품|세럼|크림|쿠션|립스틱|립밤|메이크업", "뷰티", "cosmetic bottles, a cream texture swatch, water droplets and soft petals", ["premium", "romantic"], "beauty"],
    ["향수|퍼퓸", "향수", "a crystal perfume bottle with light refraction and a soft flare", ["premium", "romantic"], "beauty"],
    ["패션|의류|코트|니트|아우터|신발|슈즈|가방", "패션", "folded knitwear, a structured leather bag and shoes styled on a sculptural set", ["trendy", "premium"], "fashion"],
    ["여행|항공|호텔|리조트|휴양", "여행", "a vintage suitcase, a blank passport, a compass and soft golden-hour light", ["romantic", "nature"], "travel"],
    ["리빙|가구|인테리어|홈|가전|침구", "리빙", "a corner of a cozy living space with linen, a ceramic vase and a wooden side table", ["warm", "minimal"], "living"],
    ["키즈|아동|유아|육아|아기", "키즈", "wooden toys and pastel building blocks with soft rounded shapes", ["warm", "energetic"], "kids"],
    ["운동|피트니스|헬스|러닝", "운동", "dumbbells, running shoes and a water bottle in crisp dynamic light", ["energetic"], "health"],
    ["건강|영양|비타민|웰니스", "건강", "vitamin capsules in a glass jar, fresh greens and water droplets", ["nature", "minimal"], "health"],
    ["1위|베스트|랭킹|어워드|수상", "베스트", "a podium of stepped blocks with a gold medal and soft spotlights", ["premium", "energetic"], ""],
    ["이벤트|응모|추첨|경품|래플", "이벤트", "a lucky-draw capsule ball, confetti and a wrapped prize box", ["energetic", "festive"], ""],
    ["한정|마감|타임|라스트|오늘만", "한정·타임", "an elegant hourglass and clock face with a subtle sense of urgency", ["energetic"], ""],
    ["콜라보|협업|제휴|파트너", "콜라보", "two distinct objects interlocked or split-toned to suggest collaboration", ["trendy"], ""],
    ["자동차|모빌리티|전기차|드라이브", "모빌리티", "a sleek abstract car silhouette with light streaks on a reflective floor", ["tech", "premium"], "auto"],
    ["투자|금융|카드|보험|대출|적금|은행", "금융", "coins reimagined as clean 3D discs, a card shape and a rising glass chart (no numbers)", ["trust", "premium"], "finance"],
    ["채용|인재|교육|강의|클래스", "교육·채용", "books, a notebook, pencils and a light bulb in a bright, optimistic set", ["trust", "warm"], ""],
    ["몰|쇼핑|커머스|스토어|마켓", "쇼핑", "stylish shopping bags and a wrapped parcel on a bright set", ["energetic", "premium"], "commerce"],
    ["브랜딩|캠페인|리브랜딩", "브랜드 캠페인", "sculptural abstract shapes in the brand colors forming a confident hero composition", ["trendy", "premium"], ""],
  ].map(([re, tag, props, moods, ind]) => ({ re: new RegExp(re, "i"), tag, props, moods, ind }));

  /* 브랜드 설명문(위키 등)에서 톤을 읽는 단어표 */
  const TONE_WORDS = {
    premium: "프리미엄|고급|럭셔리|명품|백화점|하이엔드|luxury|premium|upscale|haute",
    warm: "따뜻|감성|아늑|수제|가족|전통|warm|cozy|heritage",
    minimal: "미니멀|심플|깔끔|모던|minimal|simple|modern",
    energetic: "활기|역동|스포츠|에너지|할인|저가|대중|energetic|sport|discount",
    trendy: "트렌디|MZ|힙|스트리트|젊은|캐주얼|trendy|streetwear|youth|casual",
    trust: "신뢰|금융|은행|보험|안전|전문|공공|대기업|trust|bank|insurance|professional",
    romantic: "로맨틱|웨딩|향수|꽃|화장품|뷰티|romantic|cosmetic|beauty|fragrance",
    tech: "기술|테크|AI|소프트웨어|스타트업|전자|플랫폼|인터넷|technology|software|platform|electronics",
    nature: "친환경|자연|유기농|ESG|농|식물|organic|natural|eco|sustainab",
    festive: "축제|명절|시즌|크리스마스|festival|holiday|seasonal",
  };
  const TONE_RE = Object.fromEntries(Object.entries(TONE_WORDS).map(([k, v]) => [k, new RegExp(v, "i")]));
  const EN_TO_MOOD = { luxury: "premium", luxurious: "premium", premium: "premium", elegant: "premium", sophisticated: "premium", warm: "warm", cozy: "warm", friendly: "warm", minimal: "minimal", clean: "minimal", simple: "minimal", modern: "minimal", playful: "energetic", energetic: "energetic", vibrant: "energetic", bold: "trendy", trendy: "trendy", youthful: "trendy", edgy: "trendy", trustworthy: "trust", reliable: "trust", professional: "trust", romantic: "romantic", feminine: "romantic", soft: "romantic", futuristic: "tech", tech: "tech", innovative: "tech", natural: "nature", eco: "nature", fresh: "nature", organic: "nature", festive: "festive", celebratory: "festive" };

  const uniq = (a) => [...new Set(a)];
  const top = (score, n) => Object.entries(score).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);

  /** 내용 문구에서 연출 소품·분위기·업종을 읽는다 */
  function analyze(text) {
    const hits = K.map((k) => ({ ...k, at: (text || "").search(k.re) })).filter((k) => k.at >= 0).sort((a, b) => a.at - b.at); // 문구 앞쪽(핵심 메시지)에 나온 키워드를 우선
    const ms = {}, is = {};
    hits.forEach((h) => { h.moods.forEach((m, i) => (ms[m] = (ms[m] || 0) + 2 - i * 0.5)); if (h.ind) is[h.ind] = (is[h.ind] || 0) + 1; });
    return { hits, moods: top(ms, 3), industry: top(is, 1)[0] || "" };
  }
  /** 브랜드 설명문(위키 요약 등)에서 업종·톤을 추정한다 */
  function inferTone(text) {
    const a = analyze(text), ms = {};
    Object.entries(TONE_RE).forEach(([m, re]) => { const c = (String(text).match(new RegExp(re.source, "gi")) || []).length; if (c) ms[m] = c; });
    a.moods.forEach((m) => (ms[m] = (ms[m] || 0) + 1));
    const industry = a.industry || "";
    (INDUSTRY[industry]?.[1] || []).forEach((m) => (ms[m] = (ms[m] || 0) + 0.5));
    return { industry, moods: top(ms, 3), hits: a.hits };
  }
  /** AI(제미나이·Claude)가 웹 리서치한 결과 텍스트를 읽는다 */
  function parseResearch(text) {
    const t = String(text || "");
    const colors = uniq((t.match(/#[0-9a-fA-F]{6}\b/g) || []).map((c) => c.toUpperCase())).slice(0, 4);
    const moods = uniq((t.toLowerCase().match(/[a-z]+/g) || []).map((w) => EN_TO_MOOD[w]).filter(Boolean)).slice(0, 3);
    const line = (re) => { const m = t.match(re); return m ? m[1].trim() : ""; };
    const style = line(/(?:visual style|비주얼 스타일|스타일)[^:：]*[:：]\s*(.+)/i);
    const avoid = line(/(?:avoid|피해야 할 것|금지)[^:：]*[:：]\s*(.+)/i);
    const industryTxt = line(/(?:업종|industry)[^:：]*[:：]\s*(.+)/i);
    const ind = inferTone(industryTxt).industry;
    return { colors, moods, style, avoid, industry: ind, raw: t };
  }
  function researchPrompt(brand) {
    return `'${brand}' 브랜드를 웹에서 검색해서(공식 사이트·최근 캠페인 기준) 광고 시안 제작용 비주얼 가이드를 아래 형식으로만 답해줘. 설명은 빼고 형식만.\n\n업종: (한 단어)\n대표 컬러: (공식 로고·사이트 기준 HEX 2~3개, 예: #7A1626, #D4AF6A)\n톤앤매너 키워드: (영어 단어 5개 이내, 예: luxury, warm, minimal)\n비주얼 스타일: (조명·소재·구도 특징 1~2줄, 영어)\n피해야 할 것: (브랜드 이미지와 맞지 않는 표현, 영어 쉼표 구분)\n출처: (URL)`;
  }

  /* ───────── 프롬프트 생성 ───────── */
  function splitSlides(content) {
    const blocks = String(content || "").split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
    return blocks.length ? blocks : [];
  }

  function resolve(opts) {
    const use = USES.find((u) => u.key === opts.use) || USES[0];
    const size = sizeOf(opts.size && opts.size !== "auto" ? opts.size : use.size, opts.cw, opts.ch);
    const slides = splitSlides(opts.content);
    const an = analyze(slides.join(" "));
    const brandTone = opts.brandTone || { moods: [], industry: "" };
    const industry = opts.industry && opts.industry !== "auto" ? opts.industry : an.industry || brandTone.industry || "general";
    const moods = (opts.moods && opts.moods.length ? opts.moods : uniq([...an.moods, ...(brandTone.moods || []), ...(INDUSTRY[industry]?.[1] || [])]).slice(0, 3)).filter((m) => MOODS[m]);
    const finalMoods = moods.length ? moods : ["minimal"];
    const style = opts.style && opts.style !== "auto" ? opts.style : autoStyle(use.role, finalMoods, industry);
    const colors = (opts.colors || []).filter((c) => /^#[0-9a-f]{6}$/i.test(c));
    return { use, size, slides, an, industry, moods: finalMoods, style, colors };
  }

  function paletteLine(colors, moods) {
    const m = MOODS[moods[0]];
    const sup = m.pal.map(([n, h]) => `${n} ${h}`).join(", ");
    if (colors.length) return `the brand color ${colors.slice(0, 2).join(" and ")} is the dominant accent, supported by ${sup}`;
    return sup;
  }

  function buildOne(ctx, text, styleKey, opts, multi) {
    const { use, size, moods, industry, colors, an } = ctx;
    const kind = kindOf(size), mood = MOODS[moods[0]], mood2 = moods[1] ? MOODS[moods[1]] : null, st = STYLES[styleKey];
    const hitsHere = analyze(text).hits;
    const hits = hitsHere.length ? hitsHere : an.hits;
    const props = hits.slice(0, 3).map((h) => h.props);
    const propLine = props.length ? props.join("; ") : `abstract sculptural objects and materials that visually echo the idea of "${text.replace(/\s+/g, " ").slice(0, 60)}"`;
    const brand = (opts.brand || "").trim();
    const adj = uniq([mood.adj, mood2 ? mood2.adj : ""]).filter(Boolean).join(", ");
    const L = [];
    L.push(`Create a ${size.aspect} (${size.w}×${size.h}) ${ROLE_EN[use.role]}${brand ? ` for the brand "${brand}"` : ""}. Use the brand name only as art direction and never render it as text.`);
    L.push(`Message to express visually (context only, never write it in the image): "${text.replace(/\s+/g, " ").trim()}"`);
    L.push(`Build the scene around: ${propLine}.`);
    L.push(`Composition: ${composition(use.role, kind, use)}.${use.note ? " " + use.note.charAt(0).toUpperCase() + use.note.slice(1) + "." : ""}`);
    L.push(`Style: ${st.text}.`);
    L.push(`Lighting and mood: ${mood.light}; the overall mood is ${adj}.`);
    L.push(`Color palette: ${paletteLine(colors, moods)}.`);
    if (opts.brandNote) L.push(`Brand visual notes: ${opts.brandNote}`);
    if (multi) L.push("This image belongs to a series: keep the same visual language, palette and lighting across all images.");
    if (opts.refs) L.push("Match the lighting, color grading and material feel of the attached reference images, but create new objects and a new layout; ignore any text or logos in them.");
    L.push(opts.people ? "People may appear but keep faces softly out of focus or cropped." : "No people, faces or hands.");
    const avoid = ["text, letters, numbers, logos, watermarks", "UI screenshots", "real third-party brand marks", "clutter", "distorted objects", "low resolution"];
    if (opts.avoidExtra) avoid.push(opts.avoidExtra);
    L.push(`Avoid: ${avoid.join(", ")}.`);
    const short = `${st.label.replace(/\(.*\)/, "")}, ${props[0] || "abstract objects"}, ${mood.adj.split(",")[0]}, ${colors[0] || MOODS[moods[0]].pal[0][1]} palette, ${size.aspect}, copy space, no text`;
    return { prompt: L.join("\n"), short, props: hits.slice(0, 3).map((h) => h.tag) };
  }

  function build(opts) {
    const ctx = resolve(opts);
    const multi = ctx.slides.length > 1;
    const alts = [ctx.style, ...ALT[ctx.style]];
    const slides = ctx.slides.map((text) => {
      const variants = alts.map((sk, i) => ({ id: "ABC"[i], label: VLABEL[i], style: sk, styleLabel: STYLES[sk].label, ...buildOne(ctx, text, sk, opts, multi) }));
      return { text, tags: variants[0].props, variants };
    });
    return {
      use: ctx.use, size: ctx.size, industry: ctx.industry, industryLabel: INDUSTRY[ctx.industry]?.[0] || "일반",
      moods: ctx.moods, style: ctx.style, colors: ctx.colors, palette: MOODS[ctx.moods[0]].pal, slides,
      copySpace: ctx.use.role === "bg" ? "70% 이상 여백" : kindOf(ctx.size) === "wide" ? "왼쪽 45%" : "위쪽 35%",
    };
  }

  const api = { SIZES, USES, MOODS, STYLES, INDUSTRY, sizeOf, analyze, inferTone, parseResearch, researchPrompt, build, resolve, splitSlides };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.MK = api;
})(typeof window !== "undefined" ? window : globalThis);
