"use strict";

function generateChallenge(seed, level) {
    const random = generator(parseInt(seed.slice(2), 16) ^ Math.imul(level, 0x9e3779b9));
    for (let attempt = 0; attempt < 32; attempt++) {
        const board = level <= 34 ? obstacleBoard(level, random)
            : level === 35 ? lengthBoard(random) : loopBoard(level, random);
        if (!board) continue;
        const {solution, edges, locked} = board;
        if (crossings(solution, edges).count) continue;
        const start = solution.map((point,i) => {
            if (locked.has(i)) return point;
            const p = ringPoint(i / solution.length, level < 35 ? 800 / 3 : 350);
            return {x: +p.x.toFixed(9), y: +p.y.toFixed(9)};
        });
        if (!crossings(start, edges).count) continue;
        // Only the shuffled puzzle and its clues survive generation.
        delete board.solution;
        return {...board, level, start};
    }
    return null;
}

// Shuffle before building any clues so every reference uses the displayed IDs.
function layout(points, links, anchors, random) {
    const order = shuffle(points.map((_,i) => i), random);
    const id = [];
    order.forEach((old,i) => id[old] = i);
    const edges = shuffle(links, random).map(([a,b]) =>
        random() < 0.5 ? [id[a], id[b]] : [id[b], id[a]]);
    const locked = new Set(anchors.map(i => id[i]));
    const solution = order.map(i => points[i]);
    const docks = shuffle(solution.filter((_,i) => !locked.has(i)), random);
    return {solution, edges, locked, docks, discs: []};
}

function obstacleBoard(level, random) {
    const rim = Array.from({length:40}, (_,i) => {
        const p = ringPoint(i / 40);
        return {x: Math.round(p.x), y: Math.round(p.y)};
    });
    const points = scatter(40, rim, [0,10,20,30], random);
    if (!points) return null;
    const edges = planarEdges(points, 107, 3, random);
    if (!edges) return null;
    if (level === 34) {
        // Grow two triangular wings on opposite hull edges. Each contains
        // one extra node connected to all three corners.
        for (const [a,b] of [[0,4],[2,6]]) {
            if (!edges.some(edge => edge.includes(a) && edge.includes(b))) return null;
            const x = (points[a].x + points[b].x) / 2;
            const y = (points[a].y + points[b].y) / 2;
            const radius = Math.hypot(x-400,y-400);
            const tip = points.length, inner = tip + 1;
            for (const offset of [108,52]) {
                points.push({x: Math.round(x + offset*(x-400)/radius),
                             y: Math.round(y + offset*(y-400)/radius)});
            }
            edges.push([a,tip],[b,tip],[a,inner],[b,inner],[tip,inner]);
        }
    }
    const board = layout(points, edges, [8,9,10,11], random);
    if (level === 33) board.docks = [];
    else {
        for (const x of [70,730]) {
            for (const y of [120,300,500,680]) board.docks.push({x,y});
        }
        shuffle(board.docks,random);
    }
    // Leave a safety margin around each disc for human placement error.
    for (let trial = 0; trial < 600 && board.discs.length < 4; trial++) {
        const disc = {x: 170 + Math.floor(random()*460), y: 170 + Math.floor(random()*460), r: 23};
        if (board.discs.some(other => distance(disc,other) < 90)) continue;
        if (edges.some(([a,b]) => hitsDisc(points[a],points[b],disc))) continue;
        board.discs.push({...disc, r: 15});
    }
    return board.discs.length === 4 ? board : null;
}

function lengthBoard(random) {
    const points = [], edges = [];
    const jitter = () => Math.round(random()*12-6);
    for (let i = 0; i < 64; i++) {
        const x = i%8, y = Math.floor(i/8);
        points.push({x:106+84*x+jitter(), y:106+84*y+jitter()});
        if (x && (x !== 4 || [1,2,5,6].includes(y))) edges.push([i-1,i]);
        if (y && (y !== 4 || [1,5].includes(x))) edges.push([i-8,i]);
    }
    const board = layout(points, edges, [18,21,42,45], random);
    board.band = [68,102];
    const gaps = Array.from({length:49}, (_,i) => ({x:148+84*(i%7), y:148+84*Math.floor(i/7)}));
    shuffle(gaps, random);
    board.discs = gaps.slice(0,4).map(p => ({...p,r:22}));
    board.docks.push(...gaps.slice(4,16));
    shuffle(board.docks,random);
    return board;
}

function site(i) {
    return {x:67+74*(i%10), y:67+74*Math.floor(i/10)};
}

// Replace a side of the loop with the other three sides of an unused
// square. This grows a single loop without revisiting a site.
function growLoop(size, random) {
    const cells = [44,45,55,54];
    const used = new Set(cells);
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

function loopBoard(level, random) {
    const knights = level === 42 ? 4 : 0;
    const diagonals = level < 38 ? 0 : knights ? 8 : 12;
    const cells = growLoop(80 + diagonals + 2*knights, random);
    if (!cells) return null;
    for (let i = 0; i < knights + diagonals; i++) {
        if (!trimCorner(cells, false, random)) return null;
        if (i < knights && !trimCorner(cells, true, random)) return null;
    }
    const links = cells.map((_,i) => [i,(i+1)%cells.length]);
    const board = layout(cells.map(site), links, level < 38 ? [44,45,55,54].map(c => cells.indexOf(c)) : [], random);
    const {solution, edges, locked} = board;
    board.band = [68, knights ? 171 : diagonals ? 110 : 102];
    if (level >= 38) board.diagonals = diagonals;
    if (knights) board.knights = knights;
    const allSites = Array.from({length:100}, (_,i) => site(i));
    const lockedSites = new Set(level < 38 ? [44,45,55,54] : []);
    if (level >= 37) board.docks = allSites.filter((_,i) => !lockedSites.has(i));

    const kinds = solution.map((_,i) => bendKind(i, solution, edges));
    board.bends = {};
    const unmarked = [];
    kinds.forEach((kind,i) => {
        if (locked.has(i)) return;
        if (kind === "oblique" || (level >= 39 && random() < 0.34)) unmarked.push(i);
        else board.bends[i] = kind;
    });
    if (level >= 40) {
        board.pairs = [];
        board.aligned = level >= 41;
        shuffle(unmarked,random);
        while (unmarked.length && board.pairs.length < (board.aligned ? 12 : 15)) {
            const i = unmarked.pop(), a = solution[i];
            const k = unmarked.findIndex(j => board.aligned
                ? (a.x === solution[j].x || a.y === solution[j].y) && distance(a,solution[j]) >= 222
                : kinds[i] === kinds[j]);
            if (k >= 0) board.pairs.push([i,unmarked.splice(k,1)[0]]);
        }
        if (board.pairs.length < 5) return null;
    }

    const inside = [], outside = [];
    for (let x = 104; x <= 696; x += 74) {
        for (let y = 104; y <= 696; y += 74) {
            const p = {x,y,r:25};
            if (edges.some(([a,b]) => hitsDisc(solution[a],solution[b],p))) continue;
            if (!insideLoop(p,solution,edges)) outside.push({x,y,r:22});
            else if (level < 40 || (x>104 && x<696 && y>104 && y<696)) inside.push({x,y});
        }
    }
    if (outside.length < 4 || inside.length < 10) return null;
    board.discs = shuffle(outside,random).slice(0,4);
    if (level >= 37) board.stars = shuffle(inside,random).slice(0,14);
    if (level >= 39) {
        board.margins = ["x","y"].map(axis => Array.from({length:10}, (_,k) =>
            solution.filter(p => p[axis] === 67+74*k).length));
    }
    if (level >= 41) {
        if (knights) board.gems = shuffle(allSites.slice(),random).slice(0,56);
        board.pockets = (board.gems ?? allSites).filter(p =>
            !solution.some(q => distance(p,q) === 0) && insideLoop(p,solution,edges)).length;
    }
    return board;
}
