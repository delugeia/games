"use strict";

// The first byte is the level. The next four bytes select the puzzle.
function seedLevel(value) {
    return Math.max(1, Math.min(levels.length, parseInt(value.slice(0, 2), 16)));
}

function randomSuffix() {
    const bits = crypto.getRandomValues(new Uint32Array(1))[0];
    return bits.toString(16).padStart(8, "0");
}

function newSeed(level) {
    return level.toString(16).padStart(2, "0") + randomSuffix();
}

function generator(state) {
    return function random() {
        state = (state + 0x6D2B79F5) | 0;
        let value = Math.imul(state ^ (state >>> 15), state | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 2 ** 32;
    };
}

function side(a, b, p) {
    return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

function onSegment(a, b, p) {
    return side(a, b, p) === 0 && (p.x - a.x) * (p.x - b.x) + (p.y - a.y) * (p.y - b.y) <= 0;
}

function conflicts([a, b], [c, d]) {
    // Shared endpoints are fine. A line passing through another node or
    // doubling back along another line is still a conflict.
    const inside = (p, u, v) => p !== u && p !== v && onSegment(u, v, p);
    if (inside(a,c,d) || inside(b,c,d) || inside(c,a,b) || inside(d,a,b)) return true;
    return side(a,b,c) * side(a,b,d) < 0 && side(c,d,a) * side(c,d,b) < 0;
}

function crossings(points, edges) {
    const lines = edges.map(([i, j]) => [points[i], points[j]]);
    const marked = new Set();
    let count = 0;
    lines.forEach((line, i) => {
        for (let j = 0; j < i; j++) {
            if (conflicts(line, lines[j])) {
                count++;
                marked.add(i);
                marked.add(j);
            }
        }
    });
    return {count, marked};
}

function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

// Each level specifies [nodes, connections], grouped by difficulty.
const levels = [
    [5, 5], [6, 6], [6, 7], [7, 8], [7, 9],
    [8, 9], [8, 10], [9, 12], [9, 13], [10, 15],
    [11, 18], [12, 19], [12, 21], [13, 24], [14, 27],
    [15, 26], [16, 29], [17, 31], [17, 33], [18, 36],
    [19, 38], [21, 43], [22, 46], [24, 52], [25, 56],
    [26, 59], [27, 63], [28, 67], [30, 73], [32, 80],
    [33, 85], [40, 107]
];

function difficulty(level) {
    return ["Beginner","Easy","Medium","Hard","Expert","Master","Insane"][Math.floor((level - 1) / 5)];
}

function ringPoint(turn, radius = 800 / 3) {
    const angle = 2 * Math.PI * turn;
    return {x: 400 + radius * Math.sin(angle), y: 400 - radius * Math.cos(angle)};
}

function shuffle(values, random) {
    for (let i = values.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [values[i], values[j]] = [values[j], values[i]];
    }
    return values;
}

// Build a solution from scattered points, then keep only its connections.
// Locked vertices are sampled directly from the playable starting ring.
function scatter(size, ring, locks, random) {
    const points = Array.from(locks, i => ring[i]);
    // Dense levels need few hull vertices to fit their edge budget.
    // Place a varied corner between each pair of locks and fill the interior.
    if (locks.length >= 3) {
        for (let i = 0; i < locks.length; i++) {
            const turn = locks[0] / size + (i + 0.4 + random() * 0.2) / locks.length;
            const p = ringPoint(turn, 270 + random() * 35);
            points.push({x: Math.round(p.x), y: Math.round(p.y)});
        }
    }
    const radius = locks.length >= 3 ? 205 : 275;
    while (points.length < size) {
        let best;
        let gap = 48 ** 2;
        for (let trial = 0; trial < 96; trial++) {
            const point = {
                x: 115 + Math.floor(random() * 571),
                y: 115 + Math.floor(random() * 571)
            };
            if ((point.x - 400) ** 2 + (point.y - 400) ** 2 > radius ** 2) continue;
            let nearest = Infinity;
            for (const p of points) {
                const squared = (p.x - point.x) ** 2 + (p.y - point.y) ** 2;
                nearest = Math.min(nearest, squared);
            }
            if (nearest > gap) {
                gap = nearest;
                best = point;
            }
        }
        if (!best) return null;
        points.push(best);
    }
    return points;
}

function connected(size, edges) {
    const seen = new Set([0]);
    for (const i of seen) {
        for (const [a, b] of edges) {
            if (i === a) seen.add(b);
            if (i === b) seen.add(a);
        }
    }
    return seen.size === size;
}

// Prefer short edges, with seed-dependent variation. Reject any crossing,
// overlap or line through a third vertex before adding it to the graph.
function planarEdges(points, target, minimum, random) {
    const candidates = [];
    points.forEach((p, i) => {
        for (let j = 0; j < i; j++) {
            candidates.push({i, j, score: distance(p, points[j]) * (0.8 + random() * 0.4)});
        }
    });
    candidates.sort((a,b) => a.score - b.score);
    const edges = [];
    const lines = [];
    const degree = points.map(() => 0);
    for (const {i,j} of candidates) {
        const line = [points[i], points[j]];
        if (lines.some(other => conflicts(line, other))) continue;
        if (points.some((p,k) => k !== i && k !== j && onSegment(...line, p))) continue;
        edges.push([i,j]);
        lines.push(line);
        degree[i]++;
        degree[j]++;
    }
    if (edges.length < target || degree.some(d => d < minimum)) return null;

    // Thin the triangulation to the level's edge budget. Prefer removing
    // edges between busy vertices, without separating any part of the graph.
    shuffle(edges, random);
    while (edges.length > target) {
        edges.sort(([a,b],[c,d]) => degree[c] + degree[d] - degree[a] - degree[b]);
        const index = edges.findIndex(([a,b], k) => degree[a] > minimum && degree[b] > minimum &&
            connected(points.length, edges.filter((_, i) => i !== k)));
        if (index < 0) return null;
        const [a,b] = edges.splice(index, 1)[0];
        degree[a]--;
        degree[b]--;
    }
    return edges;
}

function irregularPuzzle(seed) {
    const level = seedLevel(seed);
    const random = generator(parseInt(seed.slice(2), 16) ^ Math.imul(level, 0x9e3779b9));
    const [size, target] = levels[level - 1];
    // Normalize tiny differences in browser trigonometry before comparing distances.
    const ring = Array.from({length: size}, (_, i) => {
        const p = ringPoint(i / size);
        return {x: +p.x.toFixed(9), y: +p.y.toFixed(9)};
    });
    const count = Math.max(0, Math.floor((level - 1) / 5) - 2);
    const offset = Math.floor(random() * size);
    const slots = Array.from({length: count}, (_, i) => (offset + Math.floor(i * size / count)) % size);
    const locked = new Set(slots.map((_,i) => i));
    const free = ring.filter((_,i) => !slots.includes(i));
    for (let attempt = 0; attempt < 32; attempt++) {
        const solution = scatter(size, ring, slots, random);
        if (!solution) continue;
        const edges = planarEdges(solution, target, level >= 16 ? 3 : 2, random);
        if (!edges) continue;
        // Give large puzzles some short, readable connections. Perturb the
        // angular ordering before dealing nodes onto the starting ring.
        const movable = solution.slice(count).map((_,i) => count + i);
        const angle = i => {
            const radians = Math.atan2(solution[i].x - 400, 400 - solution[i].y);
            return Math.round(1e8 * (radians < 0 ? radians + 2 * Math.PI : radians));
        };
        const around = movable.sort((a,b) => angle(a) - angle(b));
        let start;
        let best = Infinity;
        for (let trial = 0; trial < 12; trial++) {
            const candidate = solution.slice();
            const order = around.slice();
            if (size < 11 || trial === 0) shuffle(order, random);
            else {
                for (let k = 0; k < Math.ceil(size / 7); k++) {
                    const a = Math.floor(random() * order.length);
                    const b = Math.floor(random() * order.length);
                    [order[a], order[b]] = [order[b], order[a]];
                }
            }
            order.forEach((i,j) => candidate[i] = free[j]);
            const {count: tangled} = crossings(candidate, edges);
            const score = Math.abs(tangled - size * 0.65);
            if (tangled && score < best) {
                start = candidate;
                best = score;
            }
        }
        if (start) return {level, edges, start, locked};
    }
    // Keep a bounded generation time even for unusually constrained seeds.
    return null;
}

// Shuffle the two SVG lists independently. Neither the node labels nor
// the sequence or direction of the lines should reveal construction order.
function makePuzzle(seed) {
    // The zero suffix is checked for every level as a bounded fallback.
    const graph = irregularPuzzle(seed) ?? irregularPuzzle(seed.slice(0, 2) + "00000000");
    const random = generator(parseInt(seed.slice(2), 16) ^ 0x6c8e9cf5);
    const order = shuffle(graph.start.map((_,i) => i), random);
    if (order.every((id, i) => id === i)) order.push(order.shift());
    const index = [];
    order.forEach((old, i) => index[old] = i);
    const start = order.map(i => graph.start[i]);
    const locked = new Set(order.flatMap((old,i) => graph.locked.has(old) ? [i] : []));
    const edges = shuffle(graph.edges, random).map(([a,b]) =>
        random() < 0.5 ? [index[a], index[b]] : [index[b], index[a]]);

    return {level: graph.level, start, edges, locked};
}

// Interface
const element = id => document.getElementById(id);
const board = element("board");
const saveKey = "tangled-v1";
let seed, puzzle, points, moves, drag, solved;

function save() {
    const snapshot = {seed, version: 2, points, moves};
    // Attach progress to this visit without adding a Back step for every move.
    // Keep the latest game separately for reopening the bare game URL.
    try {
        history.replaceState({game: saveKey, snapshot}, "", "#" + seed);
    } catch {
        // Some browsers limit history writes during rapid keyboard moves.
    }
    try {
        localStorage.setItem(saveKey, JSON.stringify(snapshot));
    } catch {
        // Private browsing or storage limits should never block play.
    }
}

function validSeed(value) {
    return /^[0-9a-f]{10}$/i.test(value);
}

function addShape(parent, tag, attributes) {
    const shape = document.createElementNS(board.namespaceURI, tag);
    for (const key in attributes) shape.setAttribute(key, attributes[key]);
    element(parent).append(shape);
    return shape;
}

function loadPuzzle(visit = history.state) {
    options.close();
    selection.close();
    drag = null;
    // A new shared link has no snapshot, even if its seed matches a save.
    let saved = visit?.game === saveKey ? visit.snapshot : null;
    seed = location.hash.slice(1).toLowerCase();
    if (!seed) {
        try { saved = JSON.parse(localStorage.getItem(saveKey)); } catch {}
        // Only restore positions recorded for the current graph layout.
        if (saved?.version === 2) seed = saved.seed;
    }
    if (!validSeed(seed)) seed = newSeed(1);
    if (saved?.version !== 2) saved = null;
    puzzle = makePuzzle(seed);
    points = puzzle.start.slice();
    moves = [];
    if (saved?.seed === seed && saved.points?.length === points.length && Array.isArray(saved.moves) && saved.moves.length) {
        points = saved.points;
        moves = saved.moves;
    }
    const level = puzzle.level;
    element("seed").textContent = "#" + seed;
    element("nodeCount").textContent = points.length;
    element("level").textContent = level;
    element("difficulty").textContent = difficulty(level);
    element("lines").replaceChildren();
    element("nodes").replaceChildren();
    element("locks").replaceChildren();
    for (const edge of puzzle.edges) addShape("lines", "line", {});
    points.forEach((point, i) => {
        if (puzzle.locked.has(i)) {
            addShape("nodes", "circle", {class: "locked", "aria-label": "Locked node " + (i+1)});
            addShape("locks", "path", {
                id: "lock" + i,
                d: "M-6 -2H6V7H-6Z M-4 -2V-4A4 4 0 0 1 4 -4V-2H2V-4A2 2 0 0 0 -2 -4V-2Z"
            });
            return;
        }
        const node = addShape("nodes", "circle", {tabindex: 0, "aria-label": "Node " + (i+1)});
        node.onkeydown = event => keyboardMove(event, i);
    });
    render();
    save();
}

function render() {
    const {count, marked} = crossings(points, puzzle.edges);
    solved = count === 0 && !drag;
    document.body.classList.toggle("won", solved);
    puzzle.edges.forEach(([a,b], i) => {
        const line = element("lines").children[i];
        line.classList.toggle("cross", marked.has(i));
        line.setAttribute("x1", points[a].x);
        line.setAttribute("x2", points[b].x);
        line.setAttribute("y1", points[a].y);
        line.setAttribute("y2", points[b].y);
    });
    points.forEach(({x,y}, i) => {
        const node = element("nodes").children[i];
        node.setAttribute("cx", x);
        node.setAttribute("cy", y);
        // Enlarging nodes must not move pieces or obscure a close neighbor.
        let radius = nodeRadius;
        points.forEach((other, j) => {
            if (i !== j) radius = Math.min(radius, distance(points[i], other) / 2 - 1.5);
        });
        node.setAttribute("r", radius);
        if (puzzle.locked.has(i)) {
            element("lock" + i).setAttribute("transform", "translate(" + x + " " + y + ") scale(" + radius / 10 + ")");
        }
        node.classList.toggle("active", drag?.i === i);
    });
    element("moves").textContent = moves.length;
    element("count").textContent = count;
    element("undo").disabled = !moves.length;
    element("next").hidden = !solved;
    element("new").hidden = solved;
    element("next").textContent = puzzle.level === levels.length ? "Play again" : "Next level →";
    element("message").textContent = solved
        ? "Untangled! You cleared every crossing in " + moves.length + (moves.length === 1 ? " move." : " moves.")
        : puzzle.locked.size
        ? "Gold nodes are locked. Move the blue nodes until no lines cross."
        : "Drag the nodes until no lines cross. Or use Tab to select a node and arrow keys to move it.";
}

function move(i, x, y) {
    if (puzzle.locked.has(i)) return;
    const target = {
        x: Math.max(25, Math.min(775, Math.round(x))),
        y: Math.max(25, Math.min(775, Math.round(y)))
    };
    if (points.some((p,j) => i !== j && distance(p, target) < Math.min(nodeRadius * 2 + 5, distance(p, points[i])))) return;
    points[i] = target;
    return true;
}

function commit(i, before) {
    if (distance(points[i], before)) moves.push({i, before});
    render();
    save();
}

function position(event) {
    const box = board.getBoundingClientRect();
    return {
        x: (event.clientX - box.left) * 800 / box.width,
        y: (event.clientY - box.top) * 800 / box.height
    };
}

// Let a finger land near a small node. Pick the closest when targets overlap.
board.onpointerdown = event => {
    if (drag || solved || event.button !== 0) return;
    const p = position(event);
    let i = -1;
    let limit = Math.max(nodeRadius + 2, (event.pointerType === "touch" ? 23 : 14) * 800 / board.clientWidth);
    points.forEach((point, index) => {
        const gap = distance(p, point);
        if (gap <= limit) {
            limit = gap;
            i = index;
        }
    });
    if (i < 0 || puzzle.locked.has(i)) return;
    const before = points[i];
    drag = {i, before, id: event.pointerId, dx: before.x - p.x, dy: before.y - p.y};
    event.currentTarget.setPointerCapture(event.pointerId);
    render();
};

board.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    const p = position(event);
    const x = p.x + drag.dx, y = p.y + drag.dy;
    if (points[drag.i] === drag.before && distance({x, y}, drag.before) < 1) return;
    if (move(drag.i, x, y)) render();
};

board.onpointerup = event => {
    if (drag?.id !== event.pointerId) return;
    const {i, before} = drag;
    drag = null;
    commit(i, before);
};

board.onlostpointercapture = board.onpointercancel = event => {
    if (drag?.id !== event.pointerId) return;
    points[drag.i] = drag.before;
    drag = null;
    render();
};

function keyboardMove(event, i) {
    const direction = {ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1]}[event.key];
    if (!direction || drag || solved) return;
    event.preventDefault();
    const before = points[i];
    const step = event.shiftKey ? 3 : 18;
    move(i, before.x + step * direction[0], before.y + step * direction[1]);
    commit(i, before);
}

element("undo").onclick = () => {
    if (drag || !moves.length) return;
    const {i, before} = moves.pop();
    points[i] = before;
    render();
    save();
};

element("restart").onclick = () => {
    if (drag) return;
    points = puzzle.start.slice();
    moves = [];
    render();
    save();
};

function startSeed(value) {
    if (value === seed) loadPuzzle(null);
    else location.hash = value;
}

function changePuzzle(level) {
    let next;
    do { next = newSeed(level); } while (next === seed);
    startSeed(next);
}

element("new").onclick = () => changePuzzle(puzzle.level);
element("next").onclick = () => changePuzzle(Math.min(levels.length, puzzle.level + 1));
element("copy").onclick = async () => {
    try {
        await navigator.clipboard.writeText(location.href);
        element("message").textContent = "Puzzle link copied. Anyone with the link starts at move zero.";
    } catch {
        element("message").textContent = "Copy the puzzle link from your address bar.";
    }
};

// Appearance belongs to this browser, independently of shared seeds and saves.
const options = element("options");
const selection = element("selection");
const size = element("size");
const weight = element("weight");
const indicators = element("indicators");
const startLevel = element("startLevel");
const seedInput = element("seedInput");
const appearanceKey = "tangled-appearance";
let nodeRadius;

function applyAppearance() {
    document.body.classList.toggle("plain", !indicators.checked);
    nodeRadius = 10.5 * size.valueAsNumber / 100;
    document.body.style.setProperty("--weight", weight.valueAsNumber / 100);
    for (const slider of [size, weight]) {
        element(slider.id + "Value").value = slider.value + "%";
        slider.setAttribute("aria-valuetext", slider.value + "%");
    }
    document.querySelectorAll("#preview circle").forEach(node => node.setAttribute("r", nodeRadius));
    if (puzzle) render();
}

function saveAppearance() {
    applyAppearance();
    try {
        localStorage.setItem(appearanceKey, JSON.stringify({size: size.value, weight: weight.value, indicators: indicators.checked}));
    } catch {
        // Changes still work for the current session.
    }
}

try {
    const preferences = JSON.parse(localStorage.getItem(appearanceKey));
    if (preferences) {
        size.value = preferences.size ?? 100;
        weight.value = preferences.weight ?? 100;
        indicators.checked = preferences.indicators ?? true;
    }
} catch {}
applyAppearance();
size.oninput = weight.oninput = indicators.onchange = saveAppearance;
element("defaults").onclick = () => {
    size.value = weight.value = 100;
    saveAppearance();
};
element("done").onclick = element("close").onclick = () => options.close();

for (let level = 1; level <= levels.length; level++) {
    startLevel.add(new Option("Level " + level + " · " + difficulty(level), level));
}

function enteredSeed() {
    return seedInput.value.trim().replace(/^#/, "").toLowerCase();
}

function updateSeed() {
    const value = enteredSeed();
    if (/^[0-9a-f]{2}/.test(value)) startLevel.value = seedLevel(value);
    seedInput.setCustomValidity(validSeed(value)
        ? "" : "Enter ten hexadecimal characters (0–9 or a–f).");
}

function generateDraft(prefix) {
    const previous = enteredSeed().slice(2);
    let suffix;
    do {
        suffix = randomSuffix();
    } while (suffix === previous || prefix + suffix === seed);
    seedInput.value = prefix + suffix;
    updateSeed();
}

function levelChanged() {
    generateDraft(Number(startLevel.value).toString(16).padStart(2, "0"));
}

element("settings").onclick = () => {
    options.showModal();
    options.scrollTop = 0;
};

element("choose").onclick = () => {
    seedInput.value = seed;
    updateSeed();
    selection.showModal();
    selection.scrollTop = 0;
};
element("closeSelection").onclick = () => selection.close();

startLevel.onchange = levelChanged;
seedInput.oninput = updateSeed;
element("randomize").onclick = event => {
    const button = event.currentTarget;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        button.animate([{ backgroundColor: "#34758a" }, { backgroundColor: "#17243e" }], 180);
    } else {
        button.querySelector("svg").animate(
            [{ transform: "rotate(0)" }, { transform: "rotate(-360deg)" }],
            { duration: 240, easing: "ease-out" }
        );
    }
    const prefix = enteredSeed().slice(0, 2);
    if (/^[0-9a-f]{2}$/.test(prefix)) generateDraft(prefix);
    else levelChanged();
};
element("startPuzzle").onsubmit = event => {
    event.preventDefault();
    const value = enteredSeed();
    selection.close();
    startSeed(value);
};

// A cached document can return with a drag that never received pointerup.
window.addEventListener("pageshow", event => {
    if (event.persisted) loadPuzzle();
});
window.addEventListener("hashchange", () => loadPuzzle());
loadPuzzle();
