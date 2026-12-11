// 키보 스샷 읽기: 게임 「키보 먹이 주기」 화면 캡처 → 키보 이름·레벨·상세 스탯 6개(잠재력 등급 글자 포함)·인자.
// 글자 인식은 브라우저 안에서 Tesseract.js(CDN)로 한다. 이미지는 밖으로 나가지 않는다.
// 칸 위치는 1920×1080 화면 기준 좌표. 16:9가 아니면(울트라와이드·16:10·창모드 제목줄) 몇 가지 배치를 시험해
// 키보 이름이 가장 잘 맞는 배치를 쓴다(layouts).

const TESS_URL = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";

// 1920×1080 기준 칸 [x0, y0, x1, y1]. 화면 두 가지: 「키보 먹이 주기」(feed), 「키보 오두막」(hut, 키보를 고른 상태)
const SCREENS = {
 feed: {
  title: "먹이 주기",
  name: [1410, 186, 1608, 228],
  lv: [1292, 172, 1392, 232],
  stat: {
    hp: [1520, 326, 1700, 372], over: [1376, 398, 1476, 444], atk: [1648, 420, 1790, 466],
    crit: [1336, 522, 1470, 570], def: [1620, 562, 1730, 610], brk: [1474, 616, 1580, 664],
  },
  // 인자 칸: 2열 × 4줄(선천 + 인자 최대 7칸). 글자는 칸 오른쪽에 붙어 있다
  dnaRows: [700, 742, 784, 826], dnaH: 36, dnaCols: [[1330, 1544], [1606, 1822]],
 },
 hut: {
  title: "키보 오두막",
  name: [1298, 148, 1438, 186],
  lv: [1464, 146, 1548, 190], // "80/80" — 앞 숫자
  bond: [1806, 514, 1852, 562], // 키보 그림 오른쪽 아래 클로버 숫자 = 키보 호감도
  sp: [1340, 720, 1402, 750], // 특기(키보 특수 스킬) "Lv.3" = 원천맥 단계(사용자 12-11)
  stat: {
    hp: [1316, 286, 1424, 324], over: [1184, 352, 1258, 390], atk: [1428, 370, 1512, 410],
    crit: [1148, 464, 1246, 502], def: [1404, 498, 1474, 536], brk: [1274, 548, 1342, 586],
  },
  dnaRows: [780, 822, 864, 906], dnaH: 32, dnaCols: [[1300, 1524], [1580, 1802]],
 },
 form: {
  title: "편성",
  name: [216, 166, 332, 200],
  // 레벨 칸 없음: 레벨은 3D 키보 머리 위 이름표("Lv.72")뿐인데 흰 숫자가 배경에 묻혀 못 읽음 → 비워 두면 그대로
  bond: [544, 162, 586, 206],
  sp: [258, 620, 308, 650],
  stat: {
    hp: [386, 266, 484, 304], over: [262, 332, 330, 364], atk: [494, 350, 576, 384],
    crit: [228, 440, 318, 474], def: [472, 474, 538, 506], brk: [348, 518, 414, 552],
  },
  dnaRows: [702, 742, 782, 822], dnaH: 30, dnaCols: [[246, 398], [428, 588]],
 },
};
export const GRADE_LV = { D: 3, C: 4, B: 5, A: 6, S: 7, SS: 8, SSS: 9 };

function loadTess() {
  if (globalThis.Tesseract) return Promise.resolve();
  return new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = TESS_URL; s.onload = ok; s.onerror = () => fail(new Error("글자 인식 라이브러리를 못 불러왔습니다(인터넷 연결 확인)."));
    document.head.append(s);
  });
}

let workersP = null;
function workers() {
  workersP ??= (async () => {
    await loadTess();
    const T = globalThis.Tesseract;
    const [kor, num, grade, mix, digit] = await Promise.all(["kor", "eng", "eng", "eng", "eng"].map((l) => T.createWorker(l, 1)));
    await kor.setParameters({ tessedit_pageseg_mode: "7", user_defined_dpi: "300" });
    await num.setParameters({ tessedit_pageseg_mode: "7", user_defined_dpi: "300", tessedit_char_whitelist: "0123456789,.%/" });
    await grade.setParameters({ tessedit_pageseg_mode: "8", user_defined_dpi: "300", tessedit_char_whitelist: "SABCD" });
    await mix.setParameters({ tessedit_pageseg_mode: "7", user_defined_dpi: "300", tessedit_char_whitelist: "SABCD0123456789,.%" });
    await digit.setParameters({ tessedit_pageseg_mode: "10", user_defined_dpi: "300", tessedit_char_whitelist: "0123456789" }); // 숫자 한두 글자(호감도)
    return { kor, num, grade, mix, digit };
  })().catch((e) => { workersP = null; throw e; });
  return workersP;
}

// 배치: 1920×1080 좌표 → 이미지 좌표. 16:9면 하나, 아니면 후보 여러 개
function layouts(W, H) {
  const r = W / H, out = [];
  const sw = W / 1920, sh = H / 1080;
  if (Math.abs(r - 16 / 9) < 0.01) return [{ id: "16:9", s: sw, ox: 0, oy: 0 }];
  if (r > 16 / 9) { // 가로가 더 긴 화면(울트라와이드): 높이에 맞추고 오른쪽 붙임 / 가운데
    out.push({ id: "넓은 화면·오른쪽", s: sh, ox: W - 1920 * sh, oy: 0 });
    out.push({ id: "넓은 화면·가운데", s: sh, ox: (W - 1920 * sh) / 2, oy: 0 });
  } else { // 세로가 더 긴 화면(16:10, 창모드 제목줄): 너비에 맞추고 아래 붙임 / 가운데
    out.push({ id: "제목줄·아래 붙임", s: sw, ox: 0, oy: H - 1080 * sw });
    out.push({ id: "세로 긴 화면·가운데", s: sw, ox: 0, oy: (H - 1080 * sw) / 2 });
  }
  out.push({ id: "늘림", s: sw, sy: sh, ox: 0, oy: 0 });
  return out;
}
const mapBox = (L, [x0, y0, x1, y1]) => {
  const sy = L.sy ?? L.s;
  return [L.ox + x0 * L.s, L.oy + y0 * sy, L.ox + x1 * L.s, L.oy + y1 * sy];
};

// 칸 잘라 3배 키우고 흑백(오츠 이진화, 글자는 검정). 금색 글자(S 등급)도 배경과 갈리게 밝기로 나눈다
function crop(img, [x0, y0, x1, y1], scale = 3) {
  const w = Math.max(1, Math.round((x1 - x0) * scale)), h = Math.max(1, Math.round((y1 - y0) * scale));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high";
  g.drawImage(img, x0, y0, x1 - x0, y1 - y0, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h), p = d.data, n = w * h;
  const lum = new Float32Array(n), hist = new Array(256).fill(0);
  let gold = 0;
  for (let i = 0; i < n; i++) {
    const r = p[i * 4], gg = p[i * 4 + 1], b = p[i * 4 + 2];
    lum[i] = 0.299 * r + 0.587 * gg + 0.114 * b;
    hist[Math.round(lum[i])]++;
  }
  // 오츠 문턱
  let sum = 0; for (let t = 0; t < 256; t++) sum += t * hist[t];
  let sB = 0, wB = 0, best = 0, th = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue;
    const wF = n - wB; if (!wF) break;
    sB += t * hist[t];
    const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2;
    if (v > best) { best = v; th = t; }
  }
  let dark = 0; for (let i = 0; i < n; i++) if (lum[i] <= th) dark++;
  const inkIsDark = dark <= n / 2; // 글자가 적은 쪽
  const ink = new Uint8Array(n);
  for (let i = 0; i < n; i++) ink[i] = (lum[i] <= th) === inkIsDark ? 1 : 0;
  // 위·아래 가장자리에 닿은 덩어리(칸 위의 아이콘 끝 등)는 지운다
  const stack = [];
  for (let x = 0; x < w; x++) { stack.push(x, (h - 1) * w + x); }
  while (stack.length) {
    const i = stack.pop();
    if (!ink[i]) continue;
    ink[i] = 0;
    const x = i % w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < n - w) stack.push(i + w);
  }
  for (let i = 0; i < n; i++) {
    if (ink[i]) { const r = p[i * 4], gg = p[i * 4 + 1], b = p[i * 4 + 2]; if (r > 170 && r - b > 90 && gg > 100) gold++; }
    const v = ink[i] ? 0 : 255;
    p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = v; p[i * 4 + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  const inkN = ink.reduce((a, b) => a + b, 0);
  return { canvas: c, ink, w, h, goldRatio: inkN ? gold / inkN : 0 };
}

// 흑백으로 바꾸지 않고 키우기만(굵은 글씨가 뭉개질 때 다시 읽기용)
function plainCrop(img, [x0, y0, x1, y1], scale = 2, pad = 16) {
  const w = Math.round((x1 - x0) * scale), h = Math.round((y1 - y0) * scale);
  const c = document.createElement("canvas");
  c.width = w + pad * 2; c.height = h + pad * 2;
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = "high";
  g.drawImage(img, x0, y0, x1 - x0, y1 - y0, pad, pad, w, h);
  return c;
}

// 잉크 열 묶음(글자 덩어리) 나누기 → [{x0, x1, y0, y1}]
function runs({ ink, w, h }) {
  const out = [];
  let cur = null;
  for (let x = 0; x < w; x++) {
    let y0 = -1, y1 = -1;
    for (let y = 0; y < h; y++) if (ink[y * w + x]) { if (y0 < 0) y0 = y; y1 = y; }
    if (y0 >= 0) {
      if (!cur) cur = { x0: x, x1: x, y0, y1 };
      else { cur.x1 = x; cur.y0 = Math.min(cur.y0, y0); cur.y1 = Math.max(cur.y1, y1); }
    } else if (cur) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  return out.filter((r) => r.x1 - r.x0 >= 2 && r.y1 - r.y0 >= h * 0.25); // 점·티끌 빼기
}
function subCanvas(src, x0, x1, pad = 12) {
  const c = document.createElement("canvas");
  const w = x1 - x0 + 1;
  c.width = w + pad * 2; c.height = src.height + pad * 2;
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(src, x0, 0, w, src.height, pad, pad, w, src.height);
  return c;
}
const padCanvas = (src) => subCanvas(src, 0, src.width - 1);

const ocr = async (worker, canvas) => (await worker.recognize(canvas)).data.text.trim();

// 스탯 칸: 앞의 큰 글자(등급: D·C·B·A·S, SS·SSS)와 숫자를 열 묶음 높이로 나눠 따로 읽는다
async function readStat(W, img, box, isPct) {
  const cr = crop(img, box);
  const rs = runs(cr);
  if (!rs.length) return { raw: "", value: null, grade: null };
  const hs = rs.map((r) => r.y1 - r.y0);
  const digitH = [...hs].sort((a, b) => a - b)[Math.floor(hs.length / 2)];
  let k = 0; // 앞쪽에서 숫자보다 확실히 큰 덩어리 = 등급 글자
  while (k < rs.length - 1 && hs[k] > digitH * 1.12) k++;
  if (k === 0) k = 1; // 크기 차이가 안 나면 첫 덩어리를 등급으로 본다
  const gx1 = rs[k - 1].x1, nx0 = rs[k].x0;
  const [gt, nt] = await Promise.all([
    ocr(W.grade, subCanvas(cr.canvas, rs[0].x0, gx1)),
    ocr(W.num, subCanvas(cr.canvas, nx0, rs[rs.length - 1].x1)),
  ]);
  let g = gt.replace(/[^SABCD]/g, "");
  if (!g) g = (await ocr(W.mix, padCanvas(cr.canvas))).match(/^[SABCD]+/)?.[0] ?? ""; // 글자만 따로 못 읽으면 칸 통째로
  const grade = /^S{1,3}$/.test(g) ? g : /^[ABCD]$/.test(g[0] ?? "") ? g[0] : cr.goldRatio > 0.3 ? "S" : null;
  const m = nt.replace(/\s/g, "").match(/\d[\d,]*(?:\.\d+)?/);
  let value = m ? Number(m[0].replace(/,/g, "")) : null;
  if (value != null && isPct) value = value / 100;
  return { raw: `${gt} ${nt}`.trim(), value, grade };
}

// ---------- 이름 맞추기 ----------
const norm = (s) => String(s ?? "").replace(/[^가-힣A-Za-z0-9]/g, "");
function lev(a, b) {
  const m = a.length, n = b.length;
  if (!m || !n) return Math.max(m, n);
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
export const similar = (a, b) => { a = norm(a); b = norm(b); return a && b ? 1 - lev(a, b) / Math.max(a.length, b.length) : 0; };
// 후보 [{id, name}] 중 가장 비슷한 것들(점수 내림차순)
export function rank(text, cands, top = 5) {
  return cands.map((c) => ({ ...c, score: similar(text, c.name) })).sort((a, b) => b.score - a.score).slice(0, top);
}

// ---------- 전체 읽기 ----------
// kibos: [{id, name}], dnas: [{id, name, slot: "innate"|"special"|"normal"}] (전 종족 — 이름을 잘못 읽어도 인자는 맞추게)
export async function readKiboShot(img, { kibos, dnas, onStatus = () => {} }) {
  const W0 = img.naturalWidth ?? img.width, H0 = img.naturalHeight ?? img.height;
  onStatus("글자 인식 준비 중(처음 한 번은 몇 초 걸림)…");
  const W = await workers();
  onStatus("키보 이름 읽는 중…");
  // 화면 종류 × 배치마다 이름을 읽어 가장 잘 맞는 것을 고른다
  let best = null;
  search: for (const [sid, BOX] of Object.entries(SCREENS)) for (const L of layouts(W0, H0)) {
    const t = await ocr(W.kor, padCanvas(crop(img, mapBox(L, BOX.name)).canvas));
    const shiny = /이색/.test(t);
    const ranked = rank(t.replace(/이색|별[빛빚빗]/g, ""), kibos); // 「이색」「별빛」은 개체 꾸밈말(종족 이름 아님)
    const cand = { L, BOX, sid, text: t, shiny, ranked, score: ranked[0]?.score ?? 0 };
    if (!best || cand.score > best.score) best = cand;
    if (cand.score >= 0.75) break search;
  }
  const { L, BOX } = best;
  onStatus("레벨·스탯 읽는 중…");
  let lv = BOX.lv ? Number((await ocr(W.num, padCanvas(crop(img, mapBox(L, BOX.lv)).canvas))).match(/\d+/)?.[0]) || null : null;
  if (lv != null && (lv < 1 || lv > 100)) lv = null;
  let bond = null;
  if (BOX.bond) {
    // 가운데 가장 큰 덩어리(숫자)만 — 양옆은 클로버 잎 끝
    const cr = crop(img, mapBox(L, BOX.bond)), rs = runs(cr).sort((a, b) => (b.y1 - b.y0) * (b.x1 - b.x0) - (a.y1 - a.y0) * (a.x1 - a.x0));
    const t = rs.length ? await ocr(W.digit, subCanvas(cr.canvas, rs[0].x0, rs[0].x1, 30)) : "";
    const n = Number(t.match(/\d+/)?.[0]);
    if (n >= 0 && n <= 10) bond = n;
  }
  let sp = null; // 특기 Lv: 맨 끝 덩어리(숫자)만
  if (BOX.sp) {
    const cr = crop(img, mapBox(L, BOX.sp)), rs = runs(cr);
    const t = rs.length ? await ocr(W.digit, subCanvas(cr.canvas, rs[rs.length - 1].x0, rs[rs.length - 1].x1, 30)) : "";
    const n = Number(t.match(/\d/)?.[0]);
    if (n >= 1 && n <= 5) sp = n;
  }
  const stats = {};
  for (const [key, box] of Object.entries(BOX.stat)) stats[key] = await readStat(W, img, mapBox(L, box), key === "crit");
  onStatus("인자 읽는 중…");
  const dna = [], skipped = [];
  for (const y of BOX.dnaRows) for (const [x0, x1] of BOX.dnaCols) {
    // 흑백 → 글자 둘레만 → 원본 색 순서로 읽어 보고 가장 잘 맞는 것
    const box = mapBox(L, [x0, y, x1, y + BOX.dnaH]);
    const cr = crop(img, box), rs = runs(cr);
    const tries = [() => padCanvas(cr.canvas)];
    if (rs.length) tries.push(() => subCanvas(cr.canvas, rs[0].x0, rs[rs.length - 1].x1, 24));
    tries.push(() => plainCrop(img, box, 2));
    let t = "", ranked = [];
    for (const mk of tries) {
      const tt = await ocr(W.kor, mk());
      const rk = norm(tt).length >= 2 ? rank(tt, dnas, 4) : [];
      if ((rk[0]?.score ?? 0) > (ranked[0]?.score ?? 0)) { t = tt; ranked = rk; }
      if ((ranked[0]?.score ?? 0) >= 0.8) break;
    }
    if ((ranked[0]?.score ?? 0) < 0.5) { skipped.push(t); continue; } // 빈 칸·티끌
    dna.push({ text: t, ranked });
  }
  const boxes = [BOX.name, ...(BOX.lv ? [BOX.lv] : []), ...(BOX.bond ? [BOX.bond] : []), ...(BOX.sp ? [BOX.sp] : []), ...Object.values(BOX.stat),
    ...BOX.dnaRows.flatMap((y) => BOX.dnaCols.map(([x0, x1]) => [x0, y, x1, y + BOX.dnaH]))].map((b) => mapBox(L, b));
  return { screen: BOX.title, layout: L.id, aspectOk: L.id === "16:9", name: best, lv, bond, sp, stats, dna, skipped, boxes };
}

export function canvasFromImage(img) {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth ?? img.width; c.height = img.naturalHeight ?? img.height;
  c.getContext("2d").drawImage(img, 0, 0);
  return c;
}

// 검사용(헤드리스 시험)
export const _crop = crop, _runs = runs;
