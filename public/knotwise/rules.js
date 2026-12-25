"use strict";

// The first byte is the level. The next four bytes select the puzzle.
function seedLevel(value) {
    return Math.max(1, Math.min(maxLevel, parseInt(value.slice(0, 2), 16)));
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
function hitsDisc(a, b, disc) {
    // Clamp the projection to the segment so both endpoints count too.
    const dx = b.x - a.x, dy = b.y - a.y;
    const projection = ((disc.x - a.x) * dx + (disc.y - a.y) * dy) / (dx*dx + dy*dy);
    const t = Math.max(0, Math.min(1, projection));
    return Math.hypot(a.x + t*dx - disc.x, a.y + t*dy - disc.y) < disc.r;
}

// Allow about 20 degrees of slack so pointer placement needn't be exact.
function bendKind(i, coords, edges) {
    const [a,b] = edges.filter(pair => pair.includes(i))
        .map(pair => coords[pair.find(j => j !== i)]);
    const p = coords[i];
    const cosine = ((a.x-p.x)*(b.x-p.x) + (a.y-p.y)*(b.y-p.y)) / (distance(p,a)*distance(p,b));
    if (cosine <= -0.94) return "I";
    if (Math.abs(cosine) <= 0.34) return "L";
    return "oblique";
}

// A ray from a point inside a simple loop meets its boundary an odd
// number of times. Count just one endpoint at each vertex on the ray.
function insideLoop({x,y}, coords, edges) {
    let inside = false;
    for (const [i,j] of edges) {
        const a = coords[i], b = coords[j];
        if ((a.y > y) === (b.y > y)) continue;
        if (a.x + (y-a.y) * (b.x-a.x) / (b.y-a.y) > x) inside = !inside;
    }
    return inside;
}

const chapters = [
    ["Untangle", "Drag a blue node until no lines cross. Try pulling a loop outward."],
    ["Locks", "Gold nodes stay put. Route the blue nodes around them."],
    ["Obstacles", "Steer every line clear of the purple discs."],
    ["Enclosures", "Make a loop around the stars. Leave the purple discs outside."],
    ["Rings", "Drop each blue node into a separate green ring. It snaps into place."],
    ["Lengths", "Orange lines are too long or short. Connect neighboring rings horizontally or vertically."],
    ["Bends", "At an I, continue straight. At an L, turn a right angle."],
    ["Row targets", "Count filled rings across each row and down each column. Match the border numbers."],
    ["Pockets", "Leave diamond rings empty inside your loop to reach the target."],
    ["Diagonals", "Connect neighboring rings. Use exactly the requested number of diagonal steps."],
    ["Bend pairs", "Give matching numbers the same bend. Both can be straight, right angles or slanted."],
    ["Alignment", "Put matching letters in the same row or column."],
    ["Knight links", "A knight link spans two columns and one row, or two rows and one column."],
    ["Finale", "Combine the clues. Try placing the paired nodes before filling the gaps."]
];
const maxLevel = chapters.length * 10;
function chapter(level) {
    return Math.floor((level - 1) / 10);
}
function difficulty(level) {
    return chapters[chapter(level)][0];
}

// Each chapter has five teaching boards, then five combinations.
// The last chapter builds toward the 80-node competition board.
function plan(level) {
    const tier = chapter(level);
    const step = (level - 1) % 10;
    const mix = Math.max(0, step - 4);
    const base = tier < 3 ? 6 : tier < 8 ? 8 : 12;
    const size = tier === 13 ? [16,24,32,40,48,48,56,64,72,80][step]
        : base + Math.min(step,4) * (tier < 8 ? 4 : 6);
    const finale = tier === 13;
    const pockets = tier === 8 || (tier > 8 && mix >= 4) || (finale && step >= 2);
    const knights = tier === 12 ? 1 + Math.floor(step/4) : finale && step >= 3 ? 1 + Math.floor(mix*3/5) : 0;
    const diagonals = tier === 9 || (tier >= 10 && mix >= 2) || finale
        ? 2 + 2 * Math.floor(step/3) : 0;
    return {
        level, tier, step, mix, size, pockets, knights, diagonals,
        locks: tier === 1 ? 1 + Math.floor(step/4) : tier > 1 && mix && tier < 7 ? Math.ceil(mix/2) : 0,
        obstacles: tier === 2 || tier === 3 || (tier > 3 && mix >= 2) || finale,
        stars: tier === 3 || (tier > 3 && mix >= 3) || finale,
        rings: tier >= 4,
        lengths: tier === 5 || (tier > 5 && mix > 0) || !!(diagonals || knights),
        bends: tier === 6 || (tier > 6 && mix >= 2) || finale,
        margins: tier === 7 || (tier >= 8 && mix >= 1) || finale,
        pairs: tier === 10 || tier === 11 || (tier === 12 && mix >= 3) || finale,
        aligned: tier === 11 || (tier >= 12 && step % 2 === 1)
    };
}

function cycle(size) {
    return Array.from({length:size}, (_,i) => [i,(i+1)%size]);
}

// Add only non-intersecting chords, keeping the outer cycle intact.
function freeBoard(spec, random) {
    const {size, mix} = spec;
    const offset = random();
    const solution = Array.from({length:size}, (_,i) => {
        const p = ringPoint(offset+i/size, 314);
        return {x:Math.round(p.x), y:Math.round(p.y)};
    });
    const edges = cycle(size);
    const chords = [];
    for (let a=0; a<size; a++) {
        for (let b=a+2; b<size; b++) {
            if (a || b !== size-1) chords.push([a,b]);
        }
    }
    for (const [a,b] of shuffle(chords,random)) {
        if (edges.length >= size + 2*mix) break;
        if (!edges.some(([u,v]) => conflicts([solution[a],solution[b]], [solution[u],solution[v]]))) edges.push([a,b]);
    }
    return {solution, edges, docks:[]};
}

function site(i) {
    return {x:67+74*(i%10), y:67+74*Math.floor(i/10)};
}

// Replace a side of the loop with the other three sides of an unused
// square. This grows a single loop without revisiting a site.
function growLoop(size, random, pockets) {
    const cells = pockets ? [33,34,35,45,55,54,53,43] : [44,45,55,54];
    const used = new Set(cells);
    if (pockets) used.add(44); // Keep the central ring empty and enclosed.
    while (cells.length < size) {
        const choices = [];
        cells.forEach((a,i) => {
            const b = cells[(i+1)%cells.length];
            const step = Math.abs(a-b) === 1 ? 10 : 1;
            for (const delta of [-step,step]) {
                const c = a+delta, d = b+delta;
                if (c < 0 || d < 0 || c >= 100 || d >= 100 || used.has(c) || used.has(d)) continue;
                if (distance(site(a),site(c)) !== 74) continue;
                choices.push([i+1,c,d]);
            }
        });
        if (!choices.length) return null;
        const [at,c,d] = choices[Math.floor(random()*choices.length)];
        cells.splice(at,0,c,d);
        used.add(c);
        used.add(d);
    }
    return cells;
}

// A shortcut across a corner makes a diagonal. Extending a diagonal
// by one orthogonal step can instead make a 2-by-1 knight link.
function trimCorner(cells, knight, random) {
    const options = [];
    cells.forEach((cell,i) => {
        const a = site(cells.at(i-1)), p = site(cell), b = site(cells[(i+1)%cells.length]);
        const span = (u,v) => ((u.x-v.x)/74)**2 + ((u.y-v.y)/74)**2;
        if (span(a,b) === (knight ? 5 : 2) && span(a,p)+span(p,b) === (knight ? 3 : 2)) {
            options.push(i);
        }
    });
    if (!options.length) return false;
    cells.splice(options[Math.floor(random()*options.length)],1);
    return true;
}

function gridBoard(spec, random) {
    const {size, diagonals, knights, pockets, mix, tier} = spec;
    const cells = growLoop(size + diagonals + 2*knights, random, pockets);
    if (!cells) return null;
    for (let i=0; i<diagonals+knights; i++) {
        if (!trimCorner(cells, false, random)) return null;
        if (i < knights && !trimCorner(cells, true, random)) return null;
    }

    // Fit small teaching boards to the same square as a full 10 by 10 grid.
    const xs = cells.map(c => c%10), ys = cells.map(c => Math.floor(c/10));
    const width = Math.max(...xs)-Math.min(...xs)+1;
    const height = Math.max(...ys)-Math.min(...ys)+1;
    const span = Math.max(width,height);
    const unit = 2*Math.floor(333/(span-1));
    const position = (i,min,n) => 400 + (i-min-(n-1)/2)*unit;
    const columns = Array.from({length:width}, (_,i) => position(i,0,width));
    const rows = Array.from({length:height}, (_,i) => position(i,0,height));
    const solution = cells.map((_,i) => ({
        x:columns[xs[i]-Math.min(...xs)], y:rows[ys[i]-Math.min(...ys)]
    }));
    const edges = cycle(size);
    const board = {solution, edges, unit, columns, rows, docks:[]};
    if (!spec.rings) return board;
    const spares = [];
    for (const x of columns) for (const y of rows) {
        if (!solution.some(p => p.x === x && p.y === y)) spares.push({x,y});
    }
    shuffle(spares,random);
    if (pockets) {
        const inner = spares.filter(p => insideLoop(p,solution,edges));
        if (!inner.length) return null;
        const targets = inner.slice(0,1+mix);
        board.pockets = targets.length;
        const others = [...solution, ...spares.filter(p => !inner.includes(p))];
        board.gems = shuffle([...targets,...shuffle(others,random).slice(0,mix*3)],random);
    }
    const fullGrid = tier >= 7;
    if (spec.margins && !spares.length) return null;
    board.docks = shuffle([...solution,...spares.slice(0,fullGrid ? spares.length : mix)],random);
    if (spec.lengths) board.band = [unit-4, Math.ceil(unit*Math.sqrt(knights ? 5 : diagonals ? 2 : 1))+4];
    if (diagonals || knights) board.diagonals = diagonals;
    if (knights) {
        board.knights = knights;
        if (!mix) board.jumps = edges.filter(([a,b]) => distance(solution[a],solution[b]) > unit*2);
    }
    if (spec.margins) board.margins = [columns,rows].map((axis,k) =>
        axis.map(v => solution.filter(p => (k ? p.y : p.x) === v).length));
    return board;
}

function placeClues(board,spec,random) {
    const {edges,solution,locked} = board;
    const available = shuffle(solution.map((_,i)=>i).filter(i=>!locked.has(i)),random);
    const kinds = solution.map((_,i)=>bendKind(i,solution,edges));
    if (spec.pairs) {
        board.aligned = spec.aligned;
        board.pairs = [];
        const count = 1 + Math.floor(spec.step/2) + (spec.tier === 13 ? spec.mix : 0);
        for (let i=available.length-1; i>0 && board.pairs.length<count; i--) {
            const a = available[i], p = solution[a];
            const index = available.findIndex((b,j) => j<i && (spec.aligned
                ? (p.x === solution[b].x || p.y === solution[b].y) && distance(p,solution[b]) >= 2*board.unit
                : kinds[a] === kinds[b]));
            if (index < 0) continue;
            available.splice(i,1);
            board.pairs.push([a,...available.splice(index,1)]);
            i--;
        }
        if (!board.pairs.length) return false;
    }
    if (spec.bends) {
        board.bends = {};
        for (const i of available) {
            if (kinds[i] !== "oblique" && (spec.tier === 6 || random()<0.55)) board.bends[i] = kinds[i];
        }
        if (!Object.keys(board.bends).length) return false;
    }
    board.discs = [];
    if (!spec.obstacles && !spec.stars) return true;
    const inside = [], outside = [];
    const delta = board.unit ? board.unit/2 : 41;
    for (let x=400%delta; x<=755; x+=delta) {
        for (let y=400%delta; y<=755; y+=delta) {
            if (x<45 || y<45) continue;
            const point = {x,y,r:27};
            if (board.docks.some(p=>distance(p,point)<37)) continue;
            if (edges.some(([a,b])=>hitsDisc(solution[a],solution[b],point))) continue;
            (spec.stars && insideLoop(point,solution,edges) ? inside : outside).push(point);
        }
    }
    // On an even grid, ring centers fall half a step from the board center.
    // Candidate points on the half-step lattice include every cell center.
    function spaced(candidates,count,r) {
        const picked = [];
        for (const {x,y} of shuffle(candidates,random)) {
            if (picked.every(p=>distance(p,{x,y})>=66)) picked.push({x,y,r});
            if (picked.length===count) break;
        }
        return picked;
    }
    if (spec.stars) {
        board.stars = spaced(inside,1+spec.mix*2,10);
        if (!board.stars.length) return false;
    }
    if (spec.obstacles) {
        board.discs = spaced(outside,1+Math.floor(spec.step/3),20);
        if (!board.discs.length) return false;
    }
    return true;
}

// Scramble a solved cycle in small steps, retaining the arrangement
// closest to this lesson's crossing budget. Locks never move.
function scramble(board,spec,random) {
    const {solution,edges,locked} = board;
    const ids = solution.map((_,i)=>i).filter(i=>!locked.has(i));
    const offset = random();
    const start = solution.slice();
    ids.forEach((id,i)=>{
        const p = ringPoint(offset+i/ids.length, spec.size>48 ? 350 : 800/3);
        start[id] = {x:+p.x.toFixed(7), y:+p.y.toFixed(7)};
    });
    if (ids.some(i=>[...locked].some(j=>distance(start[i],start[j])<44))) return null;
    const target = spec.mix ? Math.round(spec.size*(0.38+0.16*spec.mix**2))
        : 1+Math.floor(spec.step*spec.size/16);
    let best = Infinity, result;
    for (let k=0; k<60; k++) {
        const a = ids[Math.floor(random()*ids.length)];
        const b = ids[Math.floor(random()*ids.length)];
        [start[a],start[b]] = [start[b],start[a]];
        const count = crossings(start,edges).count;
        const error = Math.abs(count-target);
        if (count && error < best) {
            result = start.slice();
            best = error;
            if (!error) break;
        } else if (error>best) {
            [start[a],start[b]] = [start[b],start[a]];
        }
    }
    return result;
}

// Tab order and node labels should not give away the solved loop.
// Update the original edge arrays so marked jumps keep their identity.
function shuffleNodes(board,random) {
    const order = shuffle(board.solution.map((_,i)=>i),random);
    const id = [];
    order.forEach((old,i)=>id[old]=i);
    board.solution = order.map(i=>board.solution[i]);
    board.start = order.map(i=>board.start[i]);
    board.locked = new Set([...board.locked].map(i=>id[i]));
    for (const edge of board.edges) {
        if (random()<0.5) edge.reverse();
        edge[0] = id[edge[0]];
        edge[1] = id[edge[1]];
    }
    if (board.bends) {
        board.bends = Object.fromEntries(Object.entries(board.bends).map(([i,kind])=>[id[i],kind]));
    }
    if (board.pairs) board.pairs = board.pairs.map(([a,b])=>[id[a],id[b]]);
}

function generate(spec,random) {
    const board = spec.tier<3 ? freeBoard(spec,random) : gridBoard(spec,random);
    if (!board || crossings(board.solution,board.edges).count) return null;
    const order = shuffle(board.solution.map((_,i)=>i),random);
    board.locked = new Set(order.slice(0,spec.locks));
    board.docks = board.docks.filter(p=>![...board.locked].some(i=>board.solution[i]===p));
    if (!placeClues(board,spec,random)) return null;
    board.start = scramble(board,spec,random);
    if (!board.start) return null;
    shuffle(board.edges,random);
    shuffleNodes(board,random);
    board.level = spec.level;
    delete board.solution;
    return board;
}

function makePuzzle(seed) {
    const spec = plan(seedLevel(seed));
    // The second pass uses a tested sequence for this level, even if
    // a particular seed repeatedly grows a loop into a dead end.
    for (const suffix of [parseInt(seed.slice(2),16),0]) {
        const random = generator(suffix ^ Math.imul(spec.level,0x9e3779b9));
        for (let attempt=0; attempt<128; attempt++) {
            const puzzle = generate(spec,random);
            if (puzzle) return puzzle;
        }
    }
    throw new Error("No valid layout for level " + spec.level);
}
