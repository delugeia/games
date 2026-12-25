"use strict";

const element = id => document.getElementById(id);
const board = element("board");
const saveKey = "knotwise-v2";
let seed, puzzle, points, moves, drag, solved;

function save() {
    const snapshot = {seed, level: puzzle.level, version: 2, points, moves};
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

const cleared = new Set();
try {
    for (const level of JSON.parse(localStorage.getItem("knotwise-cleared") || "[]")) cleared.add(level);
} catch {}

function showRules(level) {
    const {tier,step,mix} = plan(level);
    element("guide").open = false;
    element("topic").textContent = difficulty(level);
    element("phase").textContent = (mix ? "Combine " + mix : "Learn " + (step+1)) + " / 5";
    element("intro").textContent = chapters[tier][1] + (puzzle.jumps ? " Use the thick lines for jumps." : "");
    element("track").replaceChildren(...Array.from({length:10}, (_,i)=>{
        const part = document.createElement("span");
        const number = tier*10+i+1;
        part.classList.toggle("current",i===step);
        part.classList.toggle("cleared",cleared.has(number));
        part.title = "Level " + number;
        return part;
    }));
    const rules = ["Remove all crossings. Drag nodes, or use Tab and the arrow keys. Hold Shift for small steps."];
    if (puzzle.discs.length) rules.push("Keep all lines clear of the purple discs.");
    if (puzzle.locked.size) rules.push("Gold nodes are fixed.");
    if (puzzle.docks.length) {
        const extra = puzzle.docks.length + puzzle.locked.size - points.length;
        rules.push("Center each blue node in a different green ring. " +
            (extra ? "Leave " + extra + " rings empty." : "Fill every ring."));
    }
    if (puzzle.band) rules.push("Orange lines need adjusting. Use horizontal or vertical neighbors" +
        (puzzle.diagonals ? " or diagonal neighbors" : "") + (puzzle.knights ? ", except for knight links." : "."));
    if (puzzle.bends) rules.push("Form one loop. I means straight and L means a right angle. Pink rims flag unmet node clues.");
    if (puzzle.stars) rules.push("Enclose every star completely and keep all purple discs outside.");
    if (puzzle.diagonals) rules.push("Use exactly " + puzzle.diagonals + " diagonal links.");
    if (puzzle.knights) rules.push("Dock both ends of " + puzzle.knights +
        (puzzle.knights === 1 ? " knight link." : " knight links.") +
        " Move two columns and one row or vice versa." + (puzzle.jumps ? " Use the thick lines for these jumps." : ""));
    if (puzzle.margins) rules.push("Border numbers give the required occupied rings in each row and column. Green means correct, pink means too many.");
    if (puzzle.pairs) rules.push(puzzle.aligned ? "Matching letters must share a row or column." :
        "Matching numbers need the same bend type. Both must be straight, both right angles or both oblique.");
    if (puzzle.pockets !== undefined) rules.push("Enclose exactly " + puzzle.pockets +
        (puzzle.pockets === 1 ? " empty diamond ring." : " empty diamond rings."));
    element("ruleList").replaceChildren(...rules.map(text => {
        const item = document.createElement("li");
        item.textContent = text;
        return item;
    }));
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
    if (saved?.seed === seed && saved.level === puzzle.level && saved.points?.length === points.length && Array.isArray(saved.moves) && saved.moves.length) {
        points = saved.points;
        moves = saved.moves;
    }
    const level = puzzle.level;
    showRules(level);
    element("seed").textContent = "#" + seed;
    element("nodeCount").textContent = points.length;
    element("level").textContent = level;
    element("lines").replaceChildren();
    element("nodes").replaceChildren();
    element("locks").replaceChildren();
    element("discs").replaceChildren();
    element("docks").replaceChildren();
    for (const {x,y} of puzzle.docks) {
        addShape("docks", "circle", {cx:x, cy:y, r:15, style:"fill:#193c42;stroke:#73ecae;stroke-width:2.5"});
    }
    for (const {x,y} of puzzle.gems ?? []) {
        addShape("docks","path",{d:"M0 -7 6 0 0 7 -6 0Z",fill:"#7df7fa",transform:"translate("+x+" "+y+")"});
    }
    for (const {x,y,r} of puzzle.discs) {
        addShape("discs", "circle", {cx:x, cy:y, r, style:"fill:#853ec6;stroke:#e6b8ff;stroke-width:2"});
    }
    for (const {x,y} of puzzle.stars ?? []) {
        addShape("discs","path", {
            d:"M0 -10 3 -3 10 -3 5 2 6 9 0 5 -6 9 -5 2 -10 -3 -3 -3Z",
            transform:"translate(" + x + " " + y + ")", fill:"#ffdf68"
        });
    }
    puzzle.margins?.forEach((targets, axis) => {
        targets.forEach((target,k) => {
            const coordinate = (axis ? puzzle.rows : puzzle.columns)[k];
            addShape("discs","text", {
                id: "target-" + axis + "-" + k,
                x: axis ? 25 : coordinate, y: axis ? coordinate : 25,
                "text-anchor":"middle", "dominant-baseline":"central",
                "font-size":24, "font-weight":700, "pointer-events":"none"
            }).textContent = target;
        });
    });
    for (const edge of puzzle.edges) {
        addShape("lines", "line", puzzle.jumps?.includes(edge) ? {class:"jump"} : {});
    }
    for (const [i,kind] of Object.entries(puzzle.bends ?? {})) {
        addShape("locks", "path", {
            id: "bend" + i, d: kind === "I" ? "M0 -6V6" : "M-4 -5V5H5",
            style: "fill:none;stroke:#061730;stroke-width:3;stroke-linecap:round"
        });
    }
    puzzle.pairs?.forEach((pair,k) => {
        for (const i of pair) {
            addShape("locks","text", {
                id:"pair-" + i, "text-anchor":"middle", "dominant-baseline":"central",
                fill:"#09162c", "font-size":13, "font-weight":800
            }).textContent = puzzle.aligned ? String.fromCharCode(65+k) : k+1;
        }
    });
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
        if (puzzle.bends?.[i]) node.setAttribute("aria-label", "Node " + (i+1) +
            (puzzle.bends[i] === "L" ? ", turn" : ", straight"));
        if (puzzle.jumps?.some(edge=>edge.includes(i))) node.ariaLabel += ", knight endpoint";
        const pair = element("pair-" + i);
        if (pair) node.ariaLabel += (puzzle.aligned ? ", align " : ", match bend ") + pair.textContent;
        node.onkeydown = event => keyboardMove(event, i);
    });
    render();
    save();
}

function render() {
    const {count, marked} = crossings(points, puzzle.edges);
    let blocked = 0;
    puzzle.edges.forEach(([a,b], i) => {
        if (puzzle.discs.some(disc => hitsDisc(points[a], points[b], disc))) {
            blocked++;
            marked.add(i);
        }
    });
    const occupied = new Set();
    const sites = [];
    let undocked = 0;
    if (puzzle.docks.length) {
        points.forEach((p,i) => {
            if (puzzle.locked.has(i)) { sites[i] = p; return; }
            const spot = puzzle.docks.find(d => distance(p,d) <= 15);
            sites[i] = spot;
            if (!spot || occupied.has(spot)) undocked++;
            else occupied.add(spot);
        });
    }
    const stretched = new Set();
    let knightCount = 0;
    if (puzzle.band) {
        const [min, max] = puzzle.band;
        puzzle.edges.forEach(([a,b], i) => {
            const length = distance(points[a],points[b]);
            if (length < min || length > max) stretched.add(i);
            // A loose endpoint can be the right distance without landing on a ring.
            if (puzzle.jumps?.includes(puzzle.edges[i]) && (!sites[a] || !sites[b])) stretched.add(i);
            if (puzzle.knights && sites[a] && sites[b]) {
                const dx = Math.abs(sites[a].x - sites[b].x) / puzzle.unit;
                const dy = Math.abs(sites[a].y - sites[b].y) / puzzle.unit;
                const jump = dx * dy === 2;
                if (puzzle.jumps && puzzle.jumps.includes(puzzle.edges[i]) !== jump) stretched.add(i);
                if (jump) knightCount++;
                else if (Math.max(dx,dy) > 1) stretched.add(i);
            }
        });
    }
    const wrongBends = new Set();
    for (const [i,kind] of Object.entries(puzzle.bends ?? {})) {
        if (bendKind(Number(i), points, puzzle.edges) !== kind) wrongBends.add(Number(i));
    }
    for (const [a,b] of puzzle.pairs ?? []) {
        const match = puzzle.aligned
            ? sites[a] && sites[b] && (sites[a].x === sites[b].x || sites[a].y === sites[b].y)
            : bendKind(a, points, puzzle.edges) === bendKind(b, points, puzzle.edges);
        if (!match) {
            wrongBends.add(a);
            wrongBends.add(b);
        }
    }
    let misplaced = 0;
    const pockets = puzzle.pockets === undefined ? 0 :
        puzzle.docks.filter(spot => !occupied.has(spot) &&
            (!puzzle.gems || puzzle.gems.some(g => g.x === spot.x && g.y === spot.y)) &&
            insideLoop(spot, points, puzzle.edges)).length;
    if (puzzle.stars) {
        for (const star of puzzle.stars) {
            const touching = puzzle.edges.some(([a,b]) => hitsDisc(points[a], points[b], {...star,r:10}));
            if (touching || !insideLoop(star, points, puzzle.edges)) misplaced++;
        }
        misplaced += puzzle.discs.filter(d => insideLoop(d, points, puzzle.edges)).length;
    }
    // Count diagonals by their landing sites, allowing the player to drop
    // anywhere inside each ring without turning a row into a diagonal.
    const diagonals = puzzle.diagonals === undefined ? 0 : puzzle.edges.filter(([a,b]) =>
        sites[a] && sites[b] && sites[a].x !== sites[b].x && sites[a].y !== sites[b].y).length - knightCount;
    const rightQuota = (puzzle.diagonals === undefined || diagonals === puzzle.diagonals) &&
        knightCount === (puzzle.knights ?? 0);
    // Count each ring once, including when a second node overlaps it.
    let missedTargets = 0;
    puzzle.margins?.forEach((targets, axis) => {
        const totals = targets.map(() => 0);
        for (const spot of occupied) {
            const index = axis ? puzzle.rows.indexOf(spot.y) : puzzle.columns.indexOf(spot.x);
            totals[index]++;
        }
        targets.forEach((target,k) => {
            const actual = totals[k];
            if (actual !== target) missedTargets++;
            element("target-" + axis + "-" + k).setAttribute("fill",
                actual === target ? "#53edb5" : actual < target ? "#f1f6ff" : "#ff7099");
        });
    });
    const rightPockets = puzzle.pockets === undefined || pockets === puzzle.pockets;
    solved = !count && !blocked && !undocked && !stretched.size && !wrongBends.size && !misplaced && rightQuota && rightPockets && !missedTargets && !drag;
    if (solved && !cleared.has(puzzle.level)) {
        cleared.add(puzzle.level);
        element("track").children[(puzzle.level-1)%10].classList.add("cleared");
        try { localStorage.setItem("knotwise-cleared", JSON.stringify([...cleared])); } catch {}
    }
    document.body.classList.toggle("won", solved);
    puzzle.edges.forEach(([a,b], i) => {
        const line = element("lines").children[i];
        line.classList.toggle("cross", marked.has(i));
        line.style.stroke = stretched.has(i) ? "#ffb34f" : "";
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
        const symbol = puzzle.bends?.[i] ? element("bend" + i) : puzzle.pairs && element("pair-" + i);
        if (symbol) {
            symbol.setAttribute("transform", "translate(" + x + " " + y + ") scale(" + radius / 10 + ")");
            node.style.stroke = wrongBends.has(i) ? "#ff7099" : "";
        }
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
    element("next").textContent = puzzle.level === maxLevel ? "Play again" : "Next level →";
    element("message").textContent = solved
        ? (puzzle.level === maxLevel ? "Finale solved! " : "Untangled! ") +
            moves.length + (moves.length === 1 ? " move. " : " moves. ") +
            (cleared.size === maxLevel ? "All 140 levels complete!" : cleared.size + " of " + maxLevel + " levels cleared.")
        : levelProgress();

    function levelProgress() {
        const checks = [];
        if (puzzle.discs.length) checks.push("Blocked lines " + blocked);
        if (puzzle.docks.length) checks.push("Undocked " + undocked);
        if (puzzle.band) checks.push("Orange lines " + stretched.size);
        if (puzzle.bends || puzzle.pairs) checks.push("Pink nodes " + wrongBends.size);
        if (puzzle.stars) checks.push("Wrong sides " + misplaced);
        if (puzzle.diagonals !== undefined) checks.push("Diagonals " + diagonals + "/" + puzzle.diagonals);
        if (puzzle.margins) checks.push("Unmet borders " + missedTargets);
        if (puzzle.pockets !== undefined) checks.push((puzzle.gems ? "Diamonds " : "Empty rings ") + pockets + "/" + puzzle.pockets);
        if (puzzle.knights) checks.push("Knights " + knightCount + "/" + puzzle.knights);
        return checks.join("  ·  ");
    }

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
    const ring = puzzle.docks.find(p=>distance(p,points[i])<=24);
    if (ring && distance(points[i],before)) move(i,ring.x,ring.y);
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
element("next").onclick = () => changePuzzle(Math.min(maxLevel, puzzle.level + 1));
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
const appearanceKey = "knotwise-appearance";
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

const startChapter = element("startChapter");
chapters.forEach(([name],tier)=>{
    startChapter.add(new Option((tier*10+1) + "–" + (tier*10+10) + " · " + name, tier));
});

function listLessons(tier) {
    startChapter.value = tier;
    startLevel.replaceChildren();
    for (let i=1; i<=10; i++) {
        const level = tier*10+i;
        const title = (cleared.has(level) ? "✓ " : "") + "Level " + level +
            (i<=5 ? " · Learn " + i : " · Combine " + (i-5));
        startLevel.add(new Option(title,level));
    }
}

function enteredSeed() {
    return seedInput.value.trim().replace(/^#/, "").toLowerCase();
}

function updateSeed() {
    const value = enteredSeed();
    if (/^[0-9a-f]{2}/.test(value)) {
        const level = seedLevel(value);
        if (chapter(level) !== Number(startChapter.value)) listLessons(chapter(level));
        startLevel.value = level;
    }
    const {tier,step,size,mix} = plan(Number(startLevel.value));
    element("levelNote").textContent = (mix ? "Combine " + mix : "Learn " + (step+1)) +
        "/5 · " + size + " nodes. " + chapters[tier][1];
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
    listLessons(chapter(puzzle.level));
    seedInput.value = seed;
    updateSeed();
    selection.showModal();
    selection.scrollTop = 0;
};
element("closeSelection").onclick = () => selection.close();

startChapter.onchange = () => {
    listLessons(Number(startChapter.value));
    levelChanged();
};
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
