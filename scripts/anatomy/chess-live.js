(function (root, api) {
const D = __DATA__;
const P = D.P;
const $ = (s) => root.querySelector('[data-part="' + s + '"]');
const NS = "http://www.w3.org/2000/svg";
const layer = $("pieces"), marks = $("marks");
const hands = [$("hand-0"), $("hand-1")], hours = [$("hour-0"), $("hour-1")];
const plungers = [$("plunger-0"), $("plunger-1")];
const bezels = [$("bezel-0"), $("bezel-1")];
const C = api.controls;
const ctl = (n) => C && C.querySelector('[data-ch="' + n + '"]');
const cam = cameraOf(P);

// ============================================================================
// the rules. Squares are 0..63, a1 = 0, h1 = 7, a8 = 56. White pieces are
// upper case. A position is { b, turn, castle, ep, half, full }.
// ============================================================================
const FILES = "abcdefgh";
const sqName = (s) => FILES[s & 7] + ((s >> 3) + 1);
const isW = (p) => !!p && p === p.toUpperCase();
const colorOf = (p) => (p ? (isW(p) ? "w" : "b") : null);
const KN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]], ALL = DIAG.concat(ORTH);
const at = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1);
function startPos() {
  const b = new Array(64).fill(null), back = "RNBQKBNR";
  for (let f = 0; f < 8; f++) { b[f] = back[f]; b[8 + f] = "P"; b[48 + f] = "p"; b[56 + f] = back[f].toLowerCase(); }
  return { b, turn: "w", castle: { K: true, Q: true, k: true, q: true }, ep: -1, half: 0, full: 1 };
}
function attacked(b, s, by) {
  const f = s & 7, r = s >> 3, w = by === "w";
  const pr = r + (w ? -1 : 1);
  for (const df of [-1, 1]) { const t = at(f + df, pr); if (t >= 0 && b[t] === (w ? "P" : "p")) return true; }
  for (const [df, dr] of KN) { const t = at(f + df, r + dr); if (t >= 0 && b[t] === (w ? "N" : "n")) return true; }
  for (const [df, dr] of ALL) { const t = at(f + df, r + dr); if (t >= 0 && b[t] === (w ? "K" : "k")) return true; }
  for (const [dirs, kinds] of [[DIAG, "BQ"], [ORTH, "RQ"]]) {
    for (const [df, dr] of dirs) {
      let ff = f + df, rr = r + dr;
      for (;;) {
        const t = at(ff, rr); if (t < 0) break;
        const p = b[t];
        if (p) { if (colorOf(p) === by && kinds.includes(p.toUpperCase())) return true; break; }
        ff += df; rr += dr;
      }
    }
  }
  return false;
}
const kingSq = (b, c) => b.indexOf(c === "w" ? "K" : "k");
const inCheck = (pos, c = pos.turn) => attacked(pos.b, kingSq(pos.b, c), c === "w" ? "b" : "w");
function pseudo(pos) {
  const { b, turn } = pos, out = [], w = turn === "w", them = w ? "b" : "w";
  const add = (from, to, extra = {}) => out.push({ from, to, piece: b[from], cap: b[to], ...extra });
  for (let s = 0; s < 64; s++) {
    const p = b[s];
    if (!p || colorOf(p) !== turn) continue;
    const f = s & 7, r = s >> 3, t = p.toUpperCase();
    if (t === "P") {
      const dr = w ? 1 : -1, last = w ? 7 : 0, startR = w ? 1 : 6;
      const one = at(f, r + dr);
      if (one >= 0 && !b[one]) {
        add(s, one, one >> 3 === last ? { promo: w ? "Q" : "q" } : {});
        const two = at(f, r + 2 * dr);
        if (r === startR && !b[two]) add(s, two, { double: true });
      }
      for (const df of [-1, 1]) {
        const c = at(f + df, r + dr);
        if (c < 0) continue;
        if (b[c] && colorOf(b[c]) === them) add(s, c, c >> 3 === last ? { promo: w ? "Q" : "q" } : {});
        else if (c === pos.ep) out.push({ from: s, to: c, piece: p, cap: w ? "p" : "P", ep: true });
      }
    } else if (t === "N" || t === "K") {
      for (const [df, dr] of t === "N" ? KN : ALL) { const c = at(f + df, r + dr); if (c >= 0 && colorOf(b[c]) !== turn) add(s, c); }
      if (t === "K") {
        const home = w ? 4 : 60, cs = pos.castle;
        if (s === home && !attacked(b, s, them)) {
          if (cs[w ? "K" : "k"] && !b[s + 1] && !b[s + 2] && b[s + 3] === (w ? "R" : "r") && !attacked(b, s + 1, them) && !attacked(b, s + 2, them)) add(s, s + 2, { castle: "K" });
          if (cs[w ? "Q" : "q"] && !b[s - 1] && !b[s - 2] && !b[s - 3] && b[s - 4] === (w ? "R" : "r") && !attacked(b, s - 1, them) && !attacked(b, s - 2, them)) add(s, s - 2, { castle: "Q" });
        }
      }
    } else {
      const dirs = t === "B" ? DIAG : t === "R" ? ORTH : ALL;
      for (const [df, dr] of dirs) {
        let ff = f + df, rr = r + dr;
        for (;;) {
          const c = at(ff, rr); if (c < 0) break;
          if (b[c]) { if (colorOf(b[c]) === them) add(s, c); break; }
          add(s, c); ff += df; rr += dr;
        }
      }
    }
  }
  return out;
}
function make(pos, mv) {
  const b = pos.b.slice(), w = pos.turn === "w";
  b[mv.to] = mv.promo || b[mv.from]; b[mv.from] = null;
  if (mv.ep) b[mv.to + (w ? -8 : 8)] = null;
  if (mv.castle === "K") { b[mv.to - 1] = b[mv.to + 1]; b[mv.to + 1] = null; }
  if (mv.castle === "Q") { b[mv.to + 1] = b[mv.to - 2]; b[mv.to - 2] = null; }
  const castle = { ...pos.castle };
  const touch = (s) => { if (s === 4) castle.K = castle.Q = false; if (s === 60) castle.k = castle.q = false; if (s === 0) castle.Q = false; if (s === 7) castle.K = false; if (s === 56) castle.q = false; if (s === 63) castle.k = false; };
  touch(mv.from); touch(mv.to);
  return { b, turn: w ? "b" : "w", castle, ep: mv.double ? (mv.from + mv.to) / 2 : -1, half: mv.cap || mv.piece.toUpperCase() === "P" ? 0 : pos.half + 1, full: pos.full + (w ? 0 : 1) };
}
function legal(pos) { return pseudo(pos).filter((mv) => !inCheck(make(pos, mv), pos.turn)); }
function san(pos, mv, list) {
  if (mv.castle) return mv.castle === "K" ? "O-O" : "O-O-O";
  const t = mv.piece.toUpperCase();
  let s = "";
  if (t === "P") s = mv.cap ? FILES[mv.from & 7] + "x" : "";
  else {
    s = t;
    const rivals = list.filter((o) => o.from !== mv.from && o.to === mv.to && o.piece === mv.piece);
    if (rivals.length) {
      if (!rivals.some((o) => (o.from & 7) === (mv.from & 7))) s += FILES[mv.from & 7];
      else if (!rivals.some((o) => o.from >> 3 === mv.from >> 3)) s += (mv.from >> 3) + 1;
      else s += sqName(mv.from);
    }
    if (mv.cap) s += "x";
  }
  s += sqName(mv.to) + (mv.promo ? "=Q" : "");
  const next = make(pos, mv);
  if (inCheck(next)) s += legal(next).length ? "+" : "#";
  return s;
}
function insufficient(b) {
  const rest = b.filter((p) => p && p.toUpperCase() !== "K");
  return rest.length === 0 || (rest.length === 1 && "BN".includes(rest[0].toUpperCase()));
}

// ---- the opponent: negamax with alpha-beta, captures searched until quiet -----
const VAL = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };
const CENTRE = Array.from({ length: 64 }, (_, s) => { const f = s & 7, r = s >> 3; return 3.5 - Math.max(Math.abs(f - 3.5), Math.abs(r - 3.5)); });
function evaluate(pos) {
  let score = 0;
  const endgame = pos.b.filter((p) => p && "QqRr".includes(p)).length <= 2;
  for (let s = 0; s < 64; s++) {
    const p = pos.b[s];
    if (!p) continue;
    const t = p.toUpperCase(), w = isW(p), r = w ? s >> 3 : 7 - (s >> 3);
    let v = VAL[t];
    if (t === "N" || t === "B") v += CENTRE[s] * 8 - (r === 0 ? 10 : 0);
    else if (t === "P") v += r * (endgame ? 14 : 6) + (CENTRE[s] >= 2.5 ? 12 : 0);
    else if (t === "Q") v += CENTRE[s] * 2;
    else if (t === "K") v += endgame ? CENTRE[s] * 10 : (r === 0 ? 14 : -r * 12) + ([1, 2, 6].includes(s & 7) ? 10 : 0);
    score += w ? v : -v;
  }
  return pos.turn === "w" ? score : -score;
}
const gain = (m) => (m.cap ? VAL[m.cap.toUpperCase()] * 10 - VAL[m.piece.toUpperCase()] : 0) + (m.promo ? 800 : 0);
const order = (list) => list.sort((a, c) => gain(c) - gain(a));
let nodes = 0;
function quiesce(pos, alpha, beta, depth) {
  nodes++;
  const stand = evaluate(pos);
  if (stand >= beta || depth === 0) return stand;
  if (stand > alpha) alpha = stand;
  for (const mv of order(pseudo(pos).filter((m) => m.cap))) {
    const next = make(pos, mv);
    if (inCheck(next, pos.turn)) continue;
    const v = -quiesce(next, -beta, -alpha, depth - 1);
    if (v >= beta) return v;
    if (v > alpha) alpha = v;
  }
  return alpha;
}
function search(pos, depth, alpha, beta, ply) {
  nodes++;
  if (depth === 0 || nodes > 90000) return quiesce(pos, alpha, beta, 4);
  const list = order(legal(pos));
  if (!list.length) return inCheck(pos) ? -100000 + ply : 0;
  let best = -Infinity;
  for (const mv of list) {
    const v = -search(make(pos, mv), depth - 1, -beta, -alpha, ply + 1);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}
function think(pos, lvl) {
  const noise = [0, 70, 22, 8][lvl];
  nodes = 0;
  let best = null, bestV = -Infinity;
  for (const mv of order(legal(pos))) {
    const v = -search(make(pos, mv), lvl - 1, -Infinity, Infinity, 1) + (Math.random() - 0.5) * 2 * noise;
    if (v > bestV) { bestV = v; best = mv; }
  }
  return best;
}

// ============================================================================
// the set on the board
// ============================================================================
const sqXY = (s) => [-D.HALF + D.SQ * ((s & 7) + 0.5), D.HALF - D.SQ * ((s >> 3) + 0.5)];
const depthOfXY = (x, y) => x * cam.cosA + y * cam.sinA;
let men = [], game, frame = 0, prev = 0, running = false, selected = false;
let you = "w", level = 2, limit = 300, mode = "demo";
// left alone, the board replays Rubinstein's Immortal: Rotlewi–Rubinstein, Łódź 1907, 0-1
const REPLAY = { name: "Rotlewi–Rubinstein, Łódź 1907", result: "0-1 · Rotlewi resigned", moves: "d4 d5 Nf3 e6 e3 c5 c4 Nc6 Nc3 Nf6 dxc5 Bxc5 a3 a6 b4 Bd6 Bb2 O-O Qd2 Qe7 Bd3 dxc4 Bxc4 b5 Bd3 Rd8 Qe2 Bb7 O-O Ne5 Nxe5 Bxe5 f4 Bc7 e4 Rac8 e5 Bb6+ Kh1 Ng4 Be4 Qh4 g3 Rxc3 gxh4 Rd2 Qxd2 Bxe4+ Qg2 Rh3".split(" ") };
const bare = (s) => s.replace(/[+#]/g, "");
function replayMove() {
  const want = REPLAY.moves[game.moves.length];
  if (!want) return null;
  const list = legal(game.pos);
  return list.find((m) => bare(san(game.pos, m, list)) === bare(want)) || null;
}
let sel = -1, hover = -1, aiTimer = 0, lowWarned = false, endWait = 0, sortedN = -1;
const pressAt = [0, 1];

function newMen() {
  layer.textContent = "";
  men = [];
  game.pos.b.forEach((p, s) => {
    if (!p) return;
    const el = document.createElementNS(NS, "use");
    el.setAttribute("href", "#anat-ch-" + (isW(p) ? "w" : "b") + p.toLowerCase());
    el.setAttribute("class", isW(p) ? "m m-wpc" : "m m-bpc"); // realistic colours: boxwood and ebony
    el.setAttribute("data-sq", s);
    layer.appendChild(el);
    const [x, y] = sqXY(s);
    men.push({ el, sq: s, p, x, y, z: 0, from: null, to: null, t: 1, out: false });
  });
  sortedN = -1;
}
function newGame(as) {
  clearTimeout(aiTimer);
  mode = as ? "play" : "demo";
  if (as) you = as;
  game = { pos: startPos(), time: { w: limit, b: limit }, over: null, last: null, moves: [], press: [0, 1] };
  sel = -1; lowWarned = false; endWait = 0;
  if (drag) { drag = null; root.removeAttribute("data-dragging"); }
  newMen();
  schedule();
  api.hold(mode === "play");
  root.style.touchAction = mode === "play" ? "none" : "";
  api.poke();
}
const human = (c) => mode === "play" && c === you;
function schedule() {
  clearTimeout(aiTimer);
  if (!game || game.over || human(game.pos.turn)) return;
  const wait = mode === "demo" ? 1500 : 450 + Math.random() * 400;
  aiTimer = setTimeout(() => {
    if (!running || game.pending) { schedule(); return; }
    if (mode === "demo") {
      const mv = replayMove();
      if (mv) play(mv); else { game.over = REPLAY.result; endWait = 7; snd.notify(); }
      return;
    }
    const mv = think(game.pos, level);
    if (mv) play(mv);
  }, wait);
}
function slide(m, to, lead = 0) { m.from = [m.x, m.y, m.z]; m.to = to; m.t = lead; }
function play(mv) {
  const pos = game.pos, note = san(pos, mv, legal(pos));
  const mover = men.find((m) => !m.out && m.sq === mv.from);
  // a captured man goes to the tray, white ones on the near column
  const capSq = mv.ep ? mv.to + (pos.turn === "w" ? -8 : 8) : mv.cap ? mv.to : -1;
  if (capSq >= 0) {
    const victim = men.find((m) => !m.out && m.sq === capSq);
    if (victim) {
      const n = men.filter((m) => m.out && isW(m.p) === isW(victim.p)).length;
      victim.out = true; victim.sq = -1;
      slide(victim, [isW(victim.p) ? D.tray.x : D.tray.x2, D.tray.y0 + n * D.tray.step, D.tray.z], -0.15);
    }
  }
  mover.sq = mv.to;
  slide(mover, [...sqXY(mv.to), 0]);
  if (mv.promo) { mover.promo = mv.promo; mover.p = mv.promo; }
  if (mv.castle) {
    const rookFrom = mv.castle === "K" ? mv.to + 1 : mv.to - 2, rookTo = mv.castle === "K" ? mv.to - 1 : mv.to + 1;
    const rook = men.find((m) => !m.out && m.sq === rookFrom);
    rook.sq = rookTo;
    slide(rook, [...sqXY(rookTo), 0], -0.35);
  }
  game.pos = make(pos, mv);
  game.last = mv;
  game.moves.push((pos.turn === "w" ? pos.full + ". " : pos.full + "… ") + note);
  game.pending = { side: pos.turn, mv, note };
  sel = -1;
}
function finishMove() {
  const { side, mv, note } = game.pending;
  game.pending = null;
  if (note.includes("#")) snd.notify(); else if (note.includes("+")) snd.check(); else if (mv.cap) snd.capture(); else snd.tock();
  game.press = side === "w" ? [1, 0] : [0, 1];
  snd.clack(0.22);
  if (!legal(game.pos).length) game.over = inCheck(game.pos) ? (side === "w" ? "white" : "black") + " wins by checkmate" : "stalemate · draw";
  else if (insufficient(game.pos.b)) game.over = "insufficient material · draw";
  else if (game.pos.half >= 100) game.over = "fifty-move rule · draw";
  if (game.over) { endWait = 5; api.hold(false); }
  schedule();
}

// ---- drawing -----------------------------------------------------------------
function quad(s, inset = 0) {
  const [cx, cy] = sqXY(s), h = D.SQ / 2 - inset;
  return pathOf([[cx - h, cy - h], [cx + h, cy - h], [cx + h, cy + h], [cx - h, cy + h]].map(([x, y]) => iso([x, y, D.BT], P))) + "Z";
}
function dot(s, r) {
  const [cx, cy] = sqXY(s), pts = [];
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; pts.push(iso([cx + Math.cos(a) * r, cy + Math.sin(a) * r, D.BT], P)); }
  return pathOf(pts) + "Z";
}
let marksKey = "";
function drawMarks() {
  const check = !game.pending && inCheck(game.pos) ? kingSq(game.pos.b, game.pos.turn) : -1;
  const key = [sel, hover, mode, game.last && game.last.from, game.last && game.last.to, check, game.moves.length].join(",");
  if (key === marksKey) return;
  marksKey = key;
  const targets = sel >= 0 ? legal(game.pos).filter((m) => m.from === sel) : [];
  let html = "";
  if (game.last) html += `<path class="ch-mark-last" d="${quad(game.last.from)}${quad(game.last.to)}"/>`;
  if (check >= 0) html += `<path class="ch-mark-check" d="${quad(check, 1)}"/>`;
  if (sel >= 0) html += `<path class="ch-mark-sel" d="${quad(sel, 0.8)}"/>`;
  const dots = targets.filter((m) => !m.cap).map((m) => dot(m.to, D.SQ * 0.16)).join("");
  const hits = targets.filter((m) => m.cap).map((m) => quad(m.to, 1.6)).join("");
  if (dots) html += `<path class="ch-mark-dot" d="${dots}"/>`;
  if (hits) html += `<path class="ch-mark-hit" d="${hits}"/>`;
  if (hover >= 0 && mode === "play") html += `<path class="ch-mark-hover" d="${quad(hover, 0.4)}"/>`;
  marks.innerHTML = html;
}
const ease = (t) => t * t * (3 - 2 * t);
const clockText = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const lowLine = () => Math.min(20, limit * 0.1);
function handPath(cx, cz, len, tail, turn) {
  const a = turn * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
  return pathOf([iso([cx - s * tail, D.dialPlane, cz - c * tail], P), iso([cx + s * len, D.dialPlane, cz + c * len], P)]);
}
function draw(dt) {
  let moved = false;
  for (const m of men) {
    if (m.t < 1) {
      m.t = Math.min(1, m.t + dt / (api.still ? 0.001 : m.out ? 0.7 : 0.42));
      const t = ease(Math.max(0, m.t));
      m.x = m.from[0] + (m.to[0] - m.from[0]) * t;
      m.y = m.from[1] + (m.to[1] - m.from[1]) * t;
      m.z = m.from[2] + (m.to[2] - m.from[2]) * t + (m.out ? 16 : 9) * Math.sin(Math.PI * Math.max(0, m.t));
      if (m.t >= 1 && m.promo) { m.el.setAttribute("href", "#anat-ch-" + (isW(m.promo) ? "w" : "b") + "q"); m.promo = null; }
      moved = true;
    }
    const tr = translateAlong(P, [m.x, m.y, m.z]);
    if (m.tr !== tr) { m.el.setAttribute("transform", tr); m.tr = tr; m.el.setAttribute("data-sq", m.sq); }
  }
  if (moved || drag || sortedN !== men.length) {
    // paint far to near; a man in the air is drawn over the rest
    const key = (m) => depthOfXY(m.x, m.y) + (m.t < 1 || m.drag ? 1000 : 0);
    men.slice().sort((a, b) => key(a) - key(b)).forEach((m, i) => { if (layer.children[i] !== m.el) layer.insertBefore(m.el, layer.children[i] || null); });
    sortedN = men.length;
  }
  if (game.pending && men.every((m) => m.t >= 1)) finishMove();
  drawMarks();
  ["w", "b"].forEach((side, i) => {
    const [cx, cz] = D.dials[i], left = game.time[side];
    const minute = (60 - left / 60) / 60;
    hands[i].setAttribute("d", handPath(cx, cz, D.dialR - 3.2, 2.2, minute));
    hours[i].setAttribute("d", handPath(cx, cz, D.dialR - 7.4, 1.5, (5 + minute) / 12));
    pressAt[i] += (game.press[i] - pressAt[i]) * (api.still ? 1 : 1 - Math.exp(-dt / 0.06));
    plungers[i].setAttribute("transform", translateAlong(P, [0, 0, -2.4 * pressAt[i]]));
    bezels[i].toggleAttribute("data-low", left <= lowLine() && !game.over);
  });
  say();
}
function say() {
  // "2. Nf3 Nf6" once black has answered, as lichess writes it
  const last = game.moves[game.moves.length - 1] || "", before = game.moves[game.moves.length - 2] || "";
  const tail = last.includes("… ") && before.split(". ")[0] === last.split("… ")[0] ? before + " " + last.split("… ")[1] : last;
  let status;
  if (game.over) status = game.over + (mode === "play" ? " · click the board for a rematch, or watch replay" : " · " + REPLAY.name);
  else if (mode === "demo") status = REPLAY.name + " · click to play";
  else status = (game.pos.turn === you ? "your move" : "computer thinking") + (!game.pending && inCheck(game.pos) ? " · check" : "");
  const low = mode === "play" && !game.over && game.time[you] <= lowLine() ? " · low time!" : "";
  api.say((tail ? tail + " · " : "") + status + " · ⏱ " + clockText(game.time.w) + " / " + clockText(game.time.b) + low);
}
function tick(now) {
  const dt = prev ? Math.min((now - prev) / 1000, 1 / 20) : 1 / 60;
  prev = now;
  if (!game.over && !game.pending && game.moves.length) {
    const side = game.pos.turn;
    game.time[side] = Math.max(0, game.time[side] - dt);
    if (human(side) && !lowWarned && game.time[side] <= lowLine()) { lowWarned = true; snd.low(); }
    if (game.time[side] <= 0) { game.over = (side === "w" ? "white" : "black") + " lost on time"; endWait = 5; clearTimeout(aiTimer); snd.notify(); api.hold(false); }
  }
  if (game.over && endWait > 0) { endWait -= dt; if (endWait <= 0 && mode === "demo") newGame(); }
  draw(dt);
  frame = running ? requestAnimationFrame(tick) : 0;
}

// ---- sounds: synthesized, lichess-like; only while this tab is showing --------
const snd = {
  ok() { return selected && SFX.live; },
  tock() {
    if (!this.ok()) return;
    const t = SFX.now() + 0.005, v = 0.9 + Math.random() * 0.2;
    SFX.noise(t, 0.05, 1700 * v, 1.3, 0.55);
    SFX.tone(t, 230 * v, 0.1, 0.34, "sine", 120);
    SFX.tone(t, 640 * v, 0.035, 0.09, "triangle", 470);
  },
  capture() {
    if (!this.ok()) return;
    const t = SFX.now() + 0.005;
    SFX.noise(t, 0.035, 2600, 1.1, 0.6);
    SFX.tone(t, 300, 0.07, 0.3, "triangle", 150);
    SFX.noise(t + 0.045, 0.05, 1500, 1.2, 0.45);
    SFX.tone(t + 0.045, 210, 0.09, 0.28, "sine", 110);
  },
  check() { this.tock(); if (this.ok()) SFX.tone(SFX.now() + 0.06, 1320, 0.14, 0.07, "sine", 1240); },
  clack(delay = 0) {
    if (!this.ok()) return;
    const t = SFX.now() + delay;
    SFX.noise(t, 0.022, 3200, 0.9, 0.36, "highpass");
    SFX.tone(t, 150, 0.07, 0.2, "triangle", 85);
    SFX.noise(t + 0.032, 0.014, 2600, 1.2, 0.15);
  },
  // lichess warns once when your clock runs low
  low() {
    if (!this.ok()) return;
    const t = SFX.now();
    [0, 0.22, 0.44].forEach((d, i) => SFX.tone(t + d, i === 2 ? 1175 : 988, 0.12, 0.11, "sine"));
  },
  notify() {
    if (!this.ok()) return;
    const t = SFX.now();
    SFX.tone(t, 784, 0.18, 0.1, "triangle");
    SFX.tone(t + 0.16, 1047, 0.3, 0.1, "triangle");
  },
};

// ---- input ---------------------------------------------------------------------
function squareAt(event) {
  const use = !drag && event.target.closest && event.target.closest("use[data-sq]");
  if (use && Number(use.getAttribute("data-sq")) >= 0) return Number(use.getAttribute("data-sq"));
  const [x, y] = floorAt(P, svgPointOf(root, event), D.BT);
  const f = Math.floor((x + D.HALF) / D.SQ), r = Math.floor((D.HALF - y) / D.SQ);
  return f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1;
}
// Moving works both ways lichess allows: click a man then click a square, or
// press on a man and drag it there. A press that doesn't travel is a click.
let drag = null;
const DRAG_PX = 4;
const yourTurn = () => mode === "play" && !game.over && !game.pending && game.pos.turn === you;
function tryMove(from, to) {
  const mv = legal(game.pos).find((m) => m.from === from && m.to === to);
  if (mv) play(mv);
  return mv;
}
function endDrag(e, drop) {
  const d = drag;
  drag = null;
  root.removeAttribute("data-dragging");
  if (!d || !men.includes(d.man)) return;
  d.man.drag = false;
  sortedN = -1;
  if (!d.moved) {
    // a plain click on the man that was already picked up puts it down again
    if (d.wasSel) sel = -1;
    return;
  }
  const to = drop && yourTurn() ? squareAt(e) : -1;
  const mv = to >= 0 && to !== d.from ? tryMove(d.from, to) : null;
  if (mv) {
    // it was carried there by hand: land it where it is, no slide
    d.man.from = null; d.man.t = 1;
    [d.man.x, d.man.y] = sqXY(mv.to); d.man.z = 0;
    if (d.man.promo) { d.man.el.setAttribute("href", "#anat-ch-" + (isW(d.man.promo) ? "w" : "b") + "q"); d.man.promo = null; }
  } else {
    [d.man.x, d.man.y] = sqXY(d.from); d.man.z = 0;
    sel = d.from;
  }
}
root.addEventListener("pointerdown", (e) => {
  if (selected) SFX.arm();
  if (e.button !== 0 || !yourTurn() || e.target.closest('[data-ctl="plunger"]')) return;
  const s = squareAt(e);
  if (s < 0) return;
  const p = game.pos.b[s];
  if (p && colorOf(p) === you) {
    const man = men.find((m) => !m.out && m.sq === s);
    if (!man) return;
    drag = { man, from: s, wasSel: sel === s, moved: false, cx: e.clientX, cy: e.clientY };
    sel = s;
    try { root.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
    api.poke();
  } else if (sel >= 0) {
    if (!tryMove(sel, s)) sel = -1;
    api.poke();
  }
});
root.addEventListener("pointermove", (e) => {
  if (!drag) { hover = squareAt(e); return; }
  if (!drag.moved && Math.hypot(e.clientX - drag.cx, e.clientY - drag.cy) < DRAG_PX) return;
  if (!yourTurn() || !men.includes(drag.man)) { endDrag(e, false); return; }
  if (!drag.moved) { drag.moved = true; drag.man.drag = true; root.setAttribute("data-dragging", ""); }
  // the man rides under the pointer, lifted a little off the board
  const [x, y] = floorAt(P, svgPointOf(root, e), D.BT);
  const m = drag.man, lim = D.HALF + D.SQ;
  m.x = Math.max(-lim, Math.min(lim, x)); m.y = Math.max(-lim, Math.min(lim, y)); m.z = 3;
  hover = squareAt(e);
  api.poke();
});
root.addEventListener("pointerup", (e) => endDrag(e, true));
root.addEventListener("pointercancel", (e) => endDrag(e, false));
root.addEventListener("pointerleave", () => { if (!drag) hover = -1; });
root.addEventListener("click", (e) => {
  api.poke();
  if (e.target.closest('[data-ctl="plunger"]')) { snd.clack(); return; }
  const s = squareAt(e);
  if (s < 0) return;
  if (mode === "demo" || game.over) {
    // a click on the board starts a game against the computer
    newGame(ctl("side") ? ctl("side").value : you);
    if (game.pos.b[s] && colorOf(game.pos.b[s]) === you && game.pos.turn === you) sel = s;
  }
  // during a game, moves are handled on press and release above
});
if (C) {
  ctl("new").addEventListener("click", () => newGame(ctl("side").value));
  ctl("side").addEventListener("change", () => newGame(ctl("side").value));
  ctl("level").addEventListener("change", () => { level = Number(ctl("level").value); api.poke(); });
  ctl("time").addEventListener("change", () => { limit = Number(ctl("time").value); newGame(mode === "play" ? you : null); });
  ctl("resign").addEventListener("click", () => { if (mode === "play" && !game.over) { game.over = "you resigned · " + (you === "w" ? "black" : "white") + " wins"; clearTimeout(aiTimer); snd.notify(); api.hold(false); api.poke(); } });
  // back to the Rubinstein replay from any point, mid-game or after one ends
  ctl("watch").addEventListener("click", () => newGame());
}
soundButton(C);
newGame();
// reduced motion: show a position a few moves in, and hold it
if (api.still) {
  for (let i = 0; i < 44; i++) { const mv = replayMove(); if (!mv) break; play(mv); men.forEach((m) => { if (m.t < 1) { m.t = 1; m.x = m.to[0]; m.y = m.to[1]; m.z = m.to[2]; } }); game.pending = null; game.press = game.pos.turn === "w" ? [0, 1] : [1, 0]; }
  clearTimeout(aiTimer);
}
draw(0);
return {
  start() { if (running) return; running = true; prev = 0; frame = requestAnimationFrame(tick); },
  stop() { running = false; if (frame) cancelAnimationFrame(frame); frame = 0; },
  select(on, fromClick) {
    selected = on;
    if (!on) api.hold(false);
    // coming back to this tab, the replay starts again from the opening rather
    // than picking up wherever it was left when the cycler moved on
    if (on && mode === "demo" && !api.still && game.moves.length) newGame();
    if (on && fromClick) SFX.arm();
  },
};
})
