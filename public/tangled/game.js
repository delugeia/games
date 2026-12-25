"use strict";

// The first byte is the level. The next four bytes select the puzzle.
function seedLevel(value) {
    return Math.max(1, Math.min(32, parseInt(value.slice(0, 2), 16)));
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

// Preserve the original layouts for eight-character links and saves.
function legacyPuzzle(seed) {
    const number = parseInt(seed, 16);
    const level = (number >>> 27) + 1;
    const random = generator(number);
    const size = [5,6,6,7,7,8,8,9,9,10,11,12,12,13,14,15,16,17,17,18][level - 1]
        ?? Math.min(25, 19 + Math.floor((level - 21) * 0.6));
    const columns = Math.ceil(Math.sqrt(size * 1.5));
    const rows = Math.ceil(size / columns);
    const solution = [];
    const edges = [];

    // Build a connected grid. Each square can have at most one diagonal.
    // Complete a triangle where the last row ends to avoid dangling corners.
    for (let i = 0; i < size; i++) {
        const x = i % columns;
        const y = Math.floor(i / columns);
        solution.push({x: 80 + 640 * x / (columns - 1), y: 80 + 640 * y / (rows - 1)});
        if (x) edges.push([i - 1, i]);
        if (y) edges.push([i - columns, i]);
        if (x && y && random() < 0.28) {
            edges.push(random() < 0.5 ? [i - columns - 1, i] : [i - columns, i - 1]);
        }
    }
    const remainder = size % columns;
    if (remainder) edges.push([size - 1, size - columns]);

    // Shuffle the node identities, keeping the slots exactly one turn / size apart.
    const ringRadius = 800 / 3;
    const ring = solution.map((_, i) => {
        const angle = 2 * Math.PI * i / size;
        return {x: 400 + ringRadius * Math.sin(angle), y: 400 - ringRadius * Math.cos(angle)};
    });
    // The first two horizontal edges in successive rows cross in this order.
    // This gives us a guaranteed tangled fallback even if every shuffle fails.
    let start = ring.slice();
    [start[1], start[columns]] = [start[columns], start[1]];
    let best = Infinity;
    for (let attempt = 0; attempt < 48; attempt++) {
        // For larger grids, wind alternating rows around the ring before
        // swapping nodes. This keeps nearby connections easier to follow.
        const candidate = ring.slice();
        if (size >= 10) {
            const offset = Math.floor(random() * size);
            candidate.push(...candidate.splice(0, offset));
            for (let row = columns; row < size; row += 2 * columns) {
                const reversed = candidate.slice(row, row + columns).reverse();
                candidate.splice(row, reversed.length, ...reversed);
            }
            for (let k = 0; k < Math.ceil(size / 5); k++) {
                const i = Math.floor(random() * size);
                const j = Math.floor(random() * size);
                [candidate[i], candidate[j]] = [candidate[j], candidate[i]];
            }
        } else {
            for (let i = size - 1; i > 0; i--) {
                const j = Math.floor(random() * (i + 1));
                [candidate[i], candidate[j]] = [candidate[j], candidate[i]];
            }
        }
        const {count} = crossings(candidate, edges);
        const score = Math.abs(count - Math.round(size * 0.65));
        if (count > 0 && score < best) {
            start = candidate;
            best = score;
            if (!score) break;
        }
    }
    return {level, edges, start, solution, locked: new Set()};
}

// Each entry describes the number of nodes in a layer and the number of
// nested layers. A 1 in column three adds a center node. The last value is the edge count.
const levels = [
    [5,1,0,5], [6,1,0,6], [6,1,0,7], [7,1,0,8], [7,1,0,9],
    [8,1,0,9], [8,1,0,10], [9,1,0,12], [9,1,0,13], [10,1,0,15],
    [5,2,1,18], [6,2,0,19], [6,2,0,21], [6,2,1,24], [7,2,0,27],
    [5,3,0,26], [8,2,0,29], [8,2,1,31], [8,2,1,33], [6,3,0,36],
    [6,3,1,38], [7,3,0,43], [7,3,1,46], [8,3,0,52], [8,3,1,56],
    [13,2,0,59], [9,3,0,63], [9,3,1,67], [10,3,0,73], [8,4,0,80],
    [8,4,1,85], [10,4,0,107]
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

function makePuzzle(seed) {
    if (seed.length === 8) return legacyPuzzle(seed);
    const level = seedLevel(seed);
    const random = generator(parseInt(seed.slice(2), 16) ^ Math.imul(level, 0x9e3779b9));
    const [width, layers, center, target] = levels[level - 1];
    const size = width * layers + center;
    const ring = Array.from({length: size}, (_, i) => ringPoint(i / size));
    const solution = [];
    const edges = [];
    const extras = [];
    const locked = new Set();
    const slots = new Map();
    const lockCount = Math.max(0, Math.floor((level - 1) / 5) - 2);
    const offset = Math.floor(random() * size);

    // Anchor outer vertices to actual starting slots, even when a center
    // node means the number of slots isn't divisible by the polygon width.
    for (let i = 0; i < lockCount; i++) {
        const vertex = Math.floor(i * width / lockCount);
        locked.add(vertex);
        slots.set(vertex, (offset + Math.round(vertex * size / width)) % size);
    }

    // Each band is a row of convex quadrilaterals. Either diagonal is safe,
    // but taking both would introduce a crossing in the solution.
    for (let layer = 0; layer < layers; layer++) {
        const radius = 800 / 3 - layer * 60;
        for (let i = 0; i < width; i++) {
            const a = layer * width + i;
            const b = layer * width + (i + 1) % width;
            const p = ringPoint(offset / size + i / width, radius);
            solution.push(locked.has(a) ? ring[slots.get(a)] : {x: Math.round(p.x), y: Math.round(p.y)});
            edges.push([a,b]);
            if (layer) {
                edges.push([a - width, a]);
                extras.push(random() < 0.5 ? [a - width,b] : [b - width,a]);
            }
        }
    }
    const inner = Array.from({length: width}, (_, i) => (layers - 1) * width + i);
    if (center) {
        solution.push({x: 400, y: 400});
        const spokes = shuffle(inner, random).map(i => [i, size - 1]);
        edges.push(...spokes.slice(0, 3));
        extras.push(...spokes.slice(3));
    } else {
        // Clip random corners from the innermost polygon to triangulate it.
        while (inner.length > 3) {
            const i = Math.floor(random() * inner.length);
            inner.splice(i, 1);
            extras.push([inner.at(i - 1), inner[i % inner.length]]);
        }
    }
    edges.push(...shuffle(extras, random).slice(0, target - edges.length));

    // Vary the graph by replacing some original edges with unused diagonals.
    // Retain a connected graph and at least three neighbors from Hard onward.
    if (level >= 16) {
        const unused = extras.filter(edge => !edges.includes(edge));
        const degree = solution.map((_, i) => edges.filter(pair => pair.includes(i)).length);
        for (const edge of shuffle(edges.slice(), random)) {
            if (!unused.length) break;
            if (edge.some(i => degree[i] <= 3)) continue;
            const index = edges.indexOf(edge);
            const replacement = unused.at(-1);
            edges[index] = replacement;
            const seen = new Set([0]);
            for (const i of seen) {
                for (const pair of edges) if (pair.includes(i)) pair.forEach(j => seen.add(j));
            }
            if (seen.size !== size) {
                edges[index] = edge;
                continue;
            }
            unused.pop();
            edge.forEach(i => degree[i]--);
            replacement.forEach(i => degree[i]++);
        }
    }

    const occupied = new Set(slots.values());
    const free = ring.filter((_, i) => !occupied.has(i));
    const movable = solution.map((_,i) => i).filter(i => !locked.has(i));
    // Wind neighboring columns in alternating directions around the ring.
    // A few swaps add knots without making every connection span the board.
    const order = [];
    for (let i = 0; i < width; i++) {
        for (let k = 0; k < layers; k++) {
            const j = (i % 2 ? layers - k - 1 : k) * width + i;
            if (!locked.has(j)) order.push(j);
        }
    }
    if (center) order.push(size - 1);
    const orderedSlots = ring.slice(offset).concat(ring.slice(0, offset)).filter(p => free.includes(p));
    let start;
    let best = Infinity;
    for (let attempt = 0; attempt < 10; attempt++) {
        const candidate = solution.slice();
        if (layers === 1) {
            shuffle(free, random);
            movable.forEach((i,j) => candidate[i] = free[j]);
        } else {
            order.forEach((i,j) => candidate[i] = orderedSlots[j]);
            for (let k = 0; k < Math.ceil(size / 8); k++) {
                const i = movable[Math.floor(random() * movable.length)];
                const j = movable[Math.floor(random() * movable.length)];
                [candidate[i], candidate[j]] = [candidate[j], candidate[i]];
            }
        }
        const {count} = crossings(candidate, edges);
        const score = Math.abs(count - size * 0.65);
        if (count && score < best) {
            start = candidate;
            best = score;
        }
    }
    // Hard and above cannot fit on a ring without crossings (minimum degree 3).
    // For easier puzzles, interleave the
    // endpoints of two boundary edges for a guaranteed tangled fallback.
    if (!start) {
        start = ring.slice();
        [start[1], start[2]] = [start[2], start[1]];
    }
    return {level, edges, start, solution, locked};
}

// Interface
const element = id => document.getElementById(id);
const board = element("board");
const saveKey = "tangled-v1";
let seed, puzzle, points, moves, drag, solved;

function save() {
    try {
        localStorage.setItem(saveKey, JSON.stringify({seed, points, moves}));
    } catch {
        // Private browsing or storage limits should never block play.
    }
}

function validSeed(value) {
    return /^(?:[0-9a-f]{8}|[0-9a-f]{10})$/i.test(value);
}

function addShape(parent, tag, attributes) {
    const shape = document.createElementNS(board.namespaceURI, tag);
    for (const key in attributes) shape.setAttribute(key, attributes[key]);
    element(parent).append(shape);
    return shape;
}

function loadPuzzle() {
    options.close();
    selection.close();
    drag = null;
    let saved;
    seed = location.hash.slice(1).toLowerCase();
    // Only the bare homepage link resumes a save. Explicit links always replay.
    if (!seed) {
        try { saved = JSON.parse(localStorage.getItem(saveKey)); } catch {}
        seed = saved?.seed;
    }
    if (!validSeed(seed)) seed = newSeed(1);
    history.replaceState(null, "", "#" + seed);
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
    element("next").textContent = puzzle.level === 32 ? "Play again" : "Next level →";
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
    render();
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
    move(drag.i, x, y);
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

function changePuzzle(level) {
    let next;
    do { next = newSeed(level); } while (next === seed);
    location.hash = next;
}

element("new").onclick = () => changePuzzle(puzzle.level);
element("next").onclick = () => changePuzzle(Math.min(32, puzzle.level + 1));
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

for (let level = 1; level <= 32; level++) {
    startLevel.add(new Option("Level " + level + " · " + difficulty(level), level));
}

function enteredSeed() {
    return seedInput.value.trim().replace(/^#/, "").toLowerCase();
}

function updateSeed() {
    const value = enteredSeed();
    // Older links encode the level differently. Keep the active legacy puzzle replayable.
    if (value === seed && seed.length === 8) {
        startLevel.value = puzzle.level;
        seedInput.setCustomValidity("");
        return;
    }
    if (/^[0-9a-f]{2}/.test(value)) startLevel.value = seedLevel(value);
    seedInput.setCustomValidity(/^[0-9a-f]{10}$/.test(value)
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
    if (seed.length === 8 && enteredSeed() === seed) return levelChanged();
    const prefix = enteredSeed().slice(0, 2);
    if (/^[0-9a-f]{2}$/.test(prefix)) generateDraft(prefix);
    else levelChanged();
};
element("startPuzzle").onsubmit = event => {
    event.preventDefault();
    const value = enteredSeed();
    selection.close();
    if (value === seed) loadPuzzle();
    else location.hash = value;
};

window.addEventListener("hashchange", loadPuzzle);
loadPuzzle();
