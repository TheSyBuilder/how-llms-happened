// Build-time layout of the lineage map. Everything is computed from chapterMeta, threads, links and stops, so a
// new chapter needs no edit here. Server-only: the page ships the finished coordinates.
//
// Two axes: `u` runs along time (one column per chapter) and `v` runs across the threads (one row per thread).
// Wide screens draw u left to right; phones draw u top to bottom. A thread is a coloured line through its
// stations: it runs along rows, and changes row in the gap between two columns, so it never hits a station it
// does not serve. A link between two chapters with no thread in common gets a thin connector of its own.
import { chapterMeta } from "../../lib/chapter-meta";
import { links, stops, threads, type Link, type Thread } from "../../lib/lineage";

type Box = { u0: number; v0: number; u1: number; v1: number };
type Point = [u: number, v: number];
type Kind = Link["kind"];
export type Stretch = { thread?: Thread; kind: Kind; links: string; d: string };
export type Station = { slug: string; u: number; v0: number; v1: number; label: Box; lines: number; align: Align; interchange: boolean };
export type Pill = { thread: Thread; u: number; v: number };
export type MapLayout = { length: number; breadth: number; stretches: Stretch[]; stations: Station[]; pills: Pill[] };
type Align = "start" | "center" | "end";

const count = chapterMeta.length;
const columnOf = new Map(chapterMeta.map((meta, index) => [meta.slug, index]));
/** Threads that have a chapter, in reading order. Empty threads are not drawn. */
export const activeThreads = threads.filter((thread) => stops.some((stop) => stop.threads.includes(thread.id)));
const rowOf = new Map(rowOrder().map((id, row) => [id, row]));
const homeRow = stops.map((stop) => rowOf.get(stop.threads[0]!)!);
const serves = (column: number, thread: Thread) => stops[column]!.threads.includes(thread);

/** The order of rows that makes lines and connectors travel least up and down. */
function rowOrder(): Thread[] {
  const hops: [Thread, Thread, number][] = [];
  const home = (slug: string) => stops[columnOf.get(slug)!]!.threads[0]!;
  for (const { id } of activeThreads) {
    const stations = stops.filter((stop) => stop.threads.includes(id));
    stations.slice(1).forEach((stop, index) => hops.push([stations[index]!.threads[0]!, stop.threads[0]!, 1]));
  }
  for (const link of links) {
    const shared = stops[columnOf.get(link.from)!]!.threads.some((thread) => stops[columnOf.get(link.to)!]!.threads.includes(thread));
    if (!shared) hops.push([home(link.from), home(link.to), 0.6]);
  }
  let best = { cost: Infinity, order: activeThreads.map((thread) => thread.id) };
  const visit = (order: Thread[], rest: Thread[]) => {
    if (rest.length) { for (const id of rest) visit([...order, id], rest.filter((other) => other !== id)); return; }
    const cost = hops.reduce((sum, [a, b, weight]) => sum + Math.abs(order.indexOf(a) - order.indexOf(b)) * weight, 0);
    if (cost < best.cost - 1e-9) best = { cost, order };
  };
  // The first thread stays on top: it is where the story starts.
  visit([activeThreads[0]!.id], activeThreads.slice(1).map((thread) => thread.id));
  return best.order;
}

// ---- Text ----------------------------------------------------------------------------------------------------
// Advance widths of DM Sans 500 in hundredths of an em, from "!" to "~". Other scripts use a safe average.
const advances = [27, 31, 82, 59, 82, 75, 17, 38, 38, 49, 56, 20, 55, 21, 40, 69, 33, 58, 59, 62, 61, 63, 53, 62, 63, 22, 24, 56, 56, 56, 53, 102, 68, 61, 72, 69, 57, 54, 76, 69, 25, 51, 61, 54, 85, 70, 78, 59, 78, 61, 59, 57, 66, 68, 98, 62, 60, 55, 33, 40, 33, 64, 68, 22, 56, 63, 58, 64, 58, 35, 57, 59, 25, 25, 53, 24, 91, 59, 60, 63, 64, 38, 51, 40, 59, 54, 78, 52, 57, 47, 44, 25, 44, 56];
const isWide = (char: string) => /[\u2e80-\u9fff\uff00-\uffef]/.test(char);
const advance = (char: string) => (char === " " ? 26 : char === "’" ? 22 : advances[char.charCodeAt(0) - 33] ?? (isWide(char) ? 100 : 58)) / 100;
const textWidth = (text: string, size: number) => [...text].reduce((sum, char) => sum + advance(char) * size, 0);
/** The width of the same text where it is drawn widest: some browsers round each letter up to half a pixel wider. */
const widestText = (text: string, size: number) => [...text].reduce((sum, char) => sum + Math.max(advance(char) * size + 0.5, advance(char) * size * 1.06), 0);
/** The narrowest box for each number of lines, and the room those lines take where text is widest. Text breaks where a
    browser breaks it: at a space, after a hyphen that a letter follows, and between Chinese characters. */
function wraps(text: string, size: number, maxLines: number) {
  const words = text.split(/(?<=\s)(?=\S)|(?<=\p{L}-)(?=\p{L})|(?<=[\u2e80-\u9fff\uff00-\uffef])|(?=[\u2e80-\u9fff\uff00-\uffef])/u);
  const linesAt = (width: number) => {
    const lines = [""];
    for (const word of words) {
      const line = lines.at(-1)!;
      if (line && textWidth((line + word).trimEnd(), size) > width) lines.push(word); else lines[lines.length - 1] = line + word;
    }
    return lines;
  };
  const longest = Math.max(...words.map((word) => textWidth(word.trimEnd(), size)));
  const options: { width: number; room: number; lines: number }[] = [];
  for (let width = Math.ceil(longest); options.at(-1)?.lines !== 1; width += 2) {
    const text = linesAt(width), lines = text.length;
    if (lines <= maxLines && lines !== options.at(-1)?.lines) options.push({ width: width + 3, room: Math.max(width + 3, ...text.map((line) => widestText(line.trimEnd(), size))), lines });
    if (width > 600) break;
  }
  return options;
}

// ---- Routes --------------------------------------------------------------------------------------------------
// Positions along time are column numbers; g + 0.5 is the gap after column g.
type Run = { thread: Thread; row: number; from: number; to: number; track: number };
type Jog = { thread: Thread; gap: number; from: Run; to: Run; track: number };
type Route = { thread: Thread; a: number; b: number; runs: Run[]; jogs: Jog[] };

function routeThreads(): { routes: Route[]; runs: Run[]; jogs: Jog[] } {
  const routes: Route[] = [], runs: Run[] = [], jogs: Jog[] = [];
  const blocked = (thread: Thread, row: number, from: number, to: number) => {
    let hits = 0;
    for (let column = Math.ceil(from); column <= to; column++) if (homeRow[column] === row && !serves(column, thread)) hits++;
    return hits * 20 + (row === rowOf.get(thread) ? 0 : (to - from) * 0.4);
  };
  const crowded = (gap: number, a: number, b: number) =>
    jogs.filter((jog) => jog.gap === gap && Math.min(jog.from.row, jog.to.row) <= Math.max(a, b) && Math.max(jog.from.row, jog.to.row) >= Math.min(a, b)).length * 1.5;
  for (const { id } of activeThreads) {
    const columns = stops.flatMap((stop, column) => (stop.threads.includes(id) ? [column] : []));
    let last: Run | undefined;
    for (const [index, b] of columns.entries()) {
      if (index === 0) continue;
      const a = columns[index - 1]!, rowA = homeRow[a]!, rowB = homeRow[b]!;
      // Every way through one middle row, with the two changes of row in any two gaps between the stations.
      let best = { cost: Infinity, legs: [] as [row: number, from: number, to: number][] };
      const consider = (cost: number, legs: [number, number, number][]) => { if (cost < best.cost - 1e-9) best = { cost, legs }; };
      if (rowA === rowB) consider(blocked(id, rowA, a, b), [[rowA, a, b]]);
      for (let first = a; first < b; first++) {
        const g1 = first + 0.5;
        if (rowA !== rowB)
          consider(blocked(id, rowA, a, g1) + blocked(id, rowB, g1, b) + Math.abs(rowA - rowB) + crowded(first, rowA, rowB) + 1, [[rowA, a, g1], [rowB, g1, b]]);
        for (let second = first; second < b; second++) for (let middle = 0; middle < activeThreads.length; middle++) {
          if (middle === rowA || middle === rowB || second === first) continue;
          const g2 = second + 0.5;
          consider(
            blocked(id, rowA, a, g1) + blocked(id, middle, g1, g2) + blocked(id, rowB, g2, b) + Math.abs(rowA - middle) + Math.abs(middle - rowB) + crowded(first, rowA, middle) + crowded(second, middle, rowB) + 3,
            [[rowA, a, g1], [middle, g1, g2], [rowB, g2, b]],
          );
        }
      }
      const route: Route = { thread: id, a, b, runs: [], jogs: [] };
      for (const [row, from, to] of best.legs) {
        // A line that stays on its row through a station is one run, so it keeps one track.
        if (last && last.row === row && last.to === from) last.to = to;
        else {
          const run: Run = { thread: id, row, from, to, track: 0 };
          if (last && last.to === from && route.runs.length > 0) {
            const jog: Jog = { thread: id, gap: Math.floor(from), from: last, to: run, track: 0 };
            jogs.push(jog); route.jogs.push(jog);
          }
          runs.push(run); last = run;
        }
        route.runs.push(last);
      }
      routes.push(route);
    }
  }
  return { routes, runs, jogs };
}
const overlaps = (a0: number, a1: number, b0: number, b1: number) => a0 <= b1 && b0 <= a1;

/** Lines that share a row or a gap run side by side on their own tracks; the home line keeps the middle one. */
function assignTracks(runs: Run[], jogs: Jog[]) {
  const pull = (run: Run) => jogs.reduce((sum, jog) => sum + (jog.from === run ? jog.to.row - run.row : jog.to === run ? jog.from.row - run.row : 0), 0);
  const isHome = (run: Run) => rowOf.get(run.thread) === run.row;
  const placed: Run[] = [];
  for (const run of [...runs].sort((a, b) => Number(isHome(b)) - Number(isHome(a)) || b.to - b.from - (a.to - a.from))) {
    const up = pull(run) <= 0;
    run.track = [0, ...(up ? [-1, 1, -2, 2, -3, 3] : [1, -1, 2, -2, 3, -3])].find((track) =>
      placed.every((other) => other.row !== run.row || other.track !== track || !overlaps(run.from, run.to, other.from, other.to)))!;
    placed.push(run);
  }
  const span = (jog: Jog) => [Math.min(jog.from.row, jog.to.row), Math.max(jog.from.row, jog.to.row)] as const;
  for (let gap = 0; gap < count; gap++) {
    const here = jogs.filter((jog) => jog.gap === gap), done: Jog[] = [];
    for (const jog of here) {
      jog.track = here.findIndex((_, track) => done.every((other) => other.track !== track || !overlaps(...span(jog), ...span(other))));
      done.push(jog);
    }
  }
}

// ---- Geometry -----------------------------------------------------------------------------------------------
export type MapSize = {
  length: number; // along time, in px
  start: number; end: number; // free space before the first station and after the last
  pitch: number; // between rows
  track: number; // between parallel lines
  radius: number; // station
  curve: number;
  breaks?: number[]; breakSize?: number; // extra room before these columns (era headings on phones)
  room?: number[]; // per gap between two columns: how much wider than usual it is (1 = usual)
};
function geometry(size: MapSize, top: number) {
  const { routes, jogs } = plan;
  const tracksIn = (gap: number) => Math.max(0, ...jogs.filter((jog) => jog.gap === gap).map((jog) => jog.track + 1));
  const weights = Array.from({ length: count - 1 }, (_, gap) => (size.breaks ? 1 : [0.65, 1][tracksIn(gap)] ?? 1 + (tracksIn(gap) - 1) * 0.3) * (size.room?.[gap] ?? 1));
  const extra = (size.breaks?.length ?? 0) * (size.breakSize ?? 0);
  const unit = (size.length - size.start - size.end - extra) / weights.reduce((sum, weight) => sum + weight, 0);
  const columns = [size.start + (size.breaks?.includes(0) ? size.breakSize! : 0)];
  weights.forEach((weight, gap) => columns.push(columns[gap]! + weight * unit + (size.breaks?.includes(gap + 1) ? size.breakSize! : 0)));
  const rowV = (row: number) => top + row * size.pitch;
  const runV = (run: Run) => rowV(run.row) + run.track * size.track;
  const jogU = (jog: Jog) => {
    const from = columns[jog.gap]!, to = columns[jog.gap + 1]!;
    // Under an era heading the change of row happens just before the heading, not across it.
    const middle = size.breaks?.includes(jog.gap + 1) ? from + (to - from - size.breakSize!) / 2 : (from + to) / 2;
    return middle + (jog.track - (tracksIn(jog.gap) - 1) / 2) * size.track;
  };
  const paths = routes.map((route) => {
    const points: Point[] = [[columns[route.a]!, runV(route.runs[0]!)]];
    for (const jog of route.jogs) points.push([jogU(jog), runV(jog.from)], [jogU(jog), runV(jog.to)]);
    points.push([columns[route.b]!, runV(route.runs.at(-1)!)]);
    return points;
  });
  const stations = stops.map((stop, column) => {
    const offsets = routes.flatMap((route) => [...(route.a === column ? [runV(route.runs[0]!)] : []), ...(route.b === column ? [runV(route.runs.at(-1)!)] : [])]);
    if (!offsets.length) offsets.push(rowV(homeRow[column]!));
    const interchange = stop.threads.length > 1, v0 = Math.min(...offsets);
    // An interchange is always drawn long, even where one of its threads has no line yet.
    return { slug: stop.slug, u: columns[column]!, v0, v1: Math.max(...offsets, interchange ? v0 + size.track : v0), interchange };
  });
  return { columns, rowV, paths, stations };
}
/** Rounded right angles. `swap` draws time downwards. */
function draw(points: Point[], curve: number, swap: boolean) {
  const at = ([u, v]: Point) => (swap ? [v, u] : [u, v]).map((value) => Math.round(value * 10) / 10).join(" ");
  const bends = points.filter((point, index) => index === 0 || Math.hypot(point[0] - points[index - 1]![0], point[1] - points[index - 1]![1]) > 0.01);
  let d = `M${at(bends[0]!)}`;
  for (let index = 1; index < bends.length - 1; index++) {
    const before = bends[index - 1]!, here = bends[index]!, after = bends[index + 1]!;
    const back = Math.hypot(here[0] - before[0], here[1] - before[1]), ahead = Math.hypot(after[0] - here[0], after[1] - here[1]);
    const r = Math.min(curve, back / 2, ahead / 2);
    const toward = (to: Point, distance: number): Point => [here[0] + ((to[0] - here[0]) * r) / distance, here[1] + ((to[1] - here[1]) * r) / distance];
    d += `L${at(toward(before, back))}Q${at(here)} ${at(toward(after, ahead))}`;
  }
  return `${d}L${at(bends.at(-1)!)}`;
}
const boxesOf = (points: Point[], pad: number): Box[] => points.slice(1).map((point, index) => {
  const before = points[index]!;
  return { u0: Math.min(before[0], point[0]) - pad, u1: Math.max(before[0], point[0]) + pad, v0: Math.min(before[1], point[1]) - pad, v1: Math.max(before[1], point[1]) + pad };
});
const hit = (a: Box, b: Box, gap = 0) => a.u0 < b.u1 + gap && b.u0 < a.u1 + gap && a.v0 < b.v1 + gap && b.v0 < a.v1 + gap;

// ---- Which line carries which link -------------------------------------------------------------------------
const plan = (() => { const routed = routeThreads(); assignTracks(routed.runs, routed.jogs); return routed; })();
const carried = new Map<Route, Link[]>(plan.routes.map((route) => [route, []]));
const connectors: Link[] = [];
for (const link of links) {
  const from = columnOf.get(link.from)!, to = columnOf.get(link.to)!;
  const options = activeThreads.filter(({ id }) => serves(from, id) && serves(to, id))
    .map(({ id }) => plan.routes.filter((route) => route.thread === id && route.a >= from && route.b <= to))
    .sort((a, b) => a.length - b.length);
  if (options[0]) for (const route of options[0]) carried.get(route)!.push(link); else connectors.push(link);
}
const pairs = (list: Link[]) => list.map((link) => `${link.from}>${link.to}`).join(" ");
// Solid where at least one documented link runs along the stretch. A stretch with none is our own grouping.
const threadStretches = (paths: Point[][], curve: number, swap: boolean): Stretch[] => plan.routes.map((route, index) => {
  const list = carried.get(route)!;
  return { thread: route.thread, kind: list.some((link) => link.kind === "built-on") ? "built-on" : "echo", links: pairs(list), d: draw(paths[index]!, curve, swap) };
});

// ---- Connectors ---------------------------------------------------------------------------------------------
/** The parts of a line that no box covers, as separate lines: a connector breaks where a name sits on it. */
function cutAround(points: Point[], boxes: Box[], gap: number): Point[][] {
  const pieces: Point[][] = [];
  let piece: Point[] = [];
  const close = () => { if (piece.length > 1) pieces.push(piece); piece = []; };
  points.slice(1).forEach((to, index) => {
    const from = points[index]!, distance = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (!distance) return;
    const at = (part: number): Point => [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part];
    // Along each segment, sort the covered stretches and keep what lies between them.
    const covered = boxes.flatMap((box) => {
      if (!hit(boxesOf([from, to], 0)[0]!, box, gap)) return [];
      const axis = from[0] === to[0] ? 1 : 0, low = (axis ? box.v0 : box.u0) - gap, high = (axis ? box.v1 : box.u1) + gap;
      const ends = [(low - from[axis]) / (to[axis] - from[axis]), (high - from[axis]) / (to[axis] - from[axis])].sort((a, b) => a - b);
      return [[Math.max(0, ends[0]!), Math.min(1, ends[1]!)] as const];
    }).sort((a, b) => a[0] - b[0]);
    let done = 0;
    for (const [start, end] of [...covered, [1, 1] as const]) {
      if (start > done) { if (!piece.length) piece.push(at(done)); piece.push(at(start)); }
      if (end > start) close();
      done = Math.max(done, end);
    }
  });
  close();
  return pieces;
}
const lengthOf = (pieces: Point[][]) => pieces.reduce((sum, points) => sum + points.slice(1).reduce((part, point, index) => part + Math.hypot(point[0] - points[index]![0], point[1] - points[index]![1]), 0), 0);
/** Straight up or down out of one station, across between two rows, and straight into the other. */
function connect(link: Link, stations: { u: number; v0: number; v1: number }[], rowV: (row: number) => number, pitch: number, names: Box[]) {
  const from = columnOf.get(link.from)!, to = columnOf.get(link.to)!, a = stations[from]!, b = stations[to]!;
  const down = homeRow[to]! >= homeRow[from]!, low = Math.min(homeRow[from]!, homeRow[to]!), high = Math.max(low + 1, homeRow[from]!, homeRow[to]!);
  let best = { shown: -1, pieces: [] as Point[][] };
  for (let row = low; row < high; row++) for (const part of [0.5, 0.35, 0.65]) {
    const v = rowV(row) + pitch * part;
    const pieces = cutAround([[a.u, down ? a.v1 : a.v0], [a.u, v], [b.u, v], [b.u, down ? b.v0 : b.v1]], names, 3.5);
    // Every way is equally long, so the one that shows most is the one names cover least.
    const shown = lengthOf(pieces);
    if (shown > best.shown + 1) best = { shown, pieces };
  }
  return best.pieces.map((points) => draw(points, 10, false)).join("");
}

// ---- Wide layout: place every label by search --------------------------------------------------------------
export type WideOptions = { width: number; titleSize: number; title: (slug: string) => string; threadLabel: (thread: Thread) => string };
/** The left-to-right map at one width. It stays valid when the page stretches it: positions scale with the width
    and names keep their size, so gaps only grow. */
export function wideLayout({ width, titleSize, title, threadLabel }: WideOptions): MapLayout {
  const lineHeight = Math.round(titleSize * 1.25), yearHeight = 15, yearRoom = 32, radius = 9, pillHeight = 26;
  const pillWidth = (thread: Thread) => textWidth(threadLabel(thread), 14) * 1.06 + 22;
  const start = pillWidth(activeThreads[0]!.id) + radius + 12, end = 40;
  const labels = stops.map((stop) => wraps(title(stop.slug), titleSize, 3));

  // Labels and name plates each have a few possible places; `cost` is lowest for the tidiest one.
  // `room` is the box where text is widest. Names keep their distance as they are here, and never touch even there.
  type Option = Box & { cost: number; align: Align; room: Box; lines: number };
  type Item = { key: string; options: Option[] };
  const plateKey = (thread: Thread) => `plate ${thread}`; // a chapter and a thread can share a name
  const attempt = (pitch: number, room: number[]) => {
    const size: MapSize = { length: width, start, end, pitch, track: 8, radius, curve: 12, room };
    const top = 72, breadth = top + (activeThreads.length - 1) * pitch + 76;
    const { paths, stations, rowV } = geometry(size, top);
    const discs = stations.map((station): Box => ({ u0: station.u - radius, u1: station.u + radius, v0: station.v0 - radius, v1: station.v1 + radius }));
    const lines = paths.flatMap((points) => boxesOf(points, 5)), strokes = paths.flatMap((points) => boxesOf(points, 4));
    const items: Item[] = [];

    for (const [column, { slug, u, v0, v1 }] of stations.entries()) {
      const options: Option[] = [];
      for (const { width: w, room: most, lines: rows } of labels[column]!) for (const below of [true, false]) for (const lift of [0, 8]) for (const shift of [0, -0.25, 0.25, -0.5, 0.5]) {
        const h = yearHeight + rows * lineHeight, align: Align = shift === 0.5 ? "start" : shift === -0.5 ? "end" : "center";
        const middle = u + (Math.abs(shift) === 0.5 ? shift * w - Math.sign(shift) * radius : shift * w);
        const v = below ? v1 + radius + 3 + lift : v0 - radius - 3 - lift - h;
        const box = { u0: middle - w / 2, u1: middle + w / 2, v0: v, v1: v + h };
        if (box.u0 < 0 || box.u1 > width || box.v0 < 0 || box.v1 > breadth) continue;
        if (discs.some((disc, other) => other !== column && hit(box, disc, 3)) || lines.some((line) => hit(box, line))) continue;
        // Wider text grows away from the side it is aligned to.
        const more = Math.max(most, yearRoom) - w, room = { ...box, u0: box.u0 - (align === "start" ? 0 : align === "end" ? more : more / 2), u1: box.u1 + (align === "end" ? 0 : align === "start" ? more : more / 2) };
        if (discs.some((disc, other) => other !== column && hit(room, disc, 1)) || strokes.some((stroke) => hit(room, stroke))) continue;
        options.push({ ...box, room, lines: rows, cost: rows * 0.6 + lift * 0.1 + Math.abs(shift) * 1.6, align });
      }
      items.push({ key: slug, options });
    }
    for (const { id } of activeThreads) {
      // The name plate sits on the thread's own row, before its first station there.
      const first = stops.findIndex((stop) => stop.threads[0] === id);
      if (first < 0) continue;
      const w = pillWidth(id), options: Option[] = [], row = rowV(rowOf.get(id)!);
      for (const away of [0, 10, 20, 30]) for (const drop of [0, -14, 14, -26, 26, -40, 40]) {
        const right = stations[first]!.u - radius - 7 - away, box = { u0: right - w, u1: right, v0: row + drop - pillHeight / 2, v1: row + drop + pillHeight / 2 };
        if (box.u0 < 0 || discs.some((disc) => hit(box, disc, 2)) || lines.some((line) => hit(box, line))) continue;
        options.push({ ...box, room: box, lines: 1, cost: away * 0.1 + Math.abs(drop) * 0.12, align: "end" });
      }
      items.push({ key: plateKey(id), options });
    }
    // Search from the left. Two partial placements that agree on every label a later one can still touch are the
    // same from here on, so only the cheaper one is kept.
    const leftmost = new Map(items.map((item) => [item, Math.min(...item.options.map((option) => option.u0))]));
    items.sort((a, b) => leftmost.get(a)! - leftmost.get(b)!);
    const near = items.map((item, index) => items.slice(0, index).flatMap((other, before) => {
      const table = item.options.map((option) => other.options.map((against) => hit(option, against, 5) || hit(option.room, against.room, 1)));
      return table.some((row) => row.includes(true)) ? [{ before, table }] : [];
    }));
    const lastUse = items.map((_, index) => near.reduce((last, list, later) => (list.some((entry) => entry.before === index) ? later : last), index));
    let states: { cost: number; chosen: number[] }[] = [{ cost: 0, chosen: [] }];
    for (const [index, item] of items.entries()) {
      const open = items.flatMap((_, before) => (before <= index && lastUse[before]! > index ? [before] : []));
      const next = new Map<string, (typeof states)[number]>();
      // Pick -1 leaves the item without a place, at a price no tidy layout reaches.
      for (const state of states) for (let pick = -1; pick < item.options.length; pick++) {
        const cost = state.cost + (pick < 0 ? 1000 : item.options[pick]!.cost);
        if (pick >= 0 && near[index]!.some(({ before, table }) => state.chosen[before]! >= 0 && table[pick]![state.chosen[before]!])) continue;
        const key = open.map((before) => (before === index ? pick : state.chosen[before])).join();
        if (cost < (next.get(key)?.cost ?? Infinity)) next.set(key, { cost, chosen: [...state.chosen, pick] });
      }
      states = [...next.values()].sort((a, b) => a.cost - b.cost).slice(0, 100);
    }
    const placed = new Map(items.map((item, index) => [item.key, item.options[states[0]!.chosen[index]!]]));
    return { placed, size, breadth, paths, stations, rowV };
  };

  // Rows move apart until every name has a place. If that is not enough, the columns beside a name without one take
  // some width from the rest and the rows start over. If that fails too, a name is too long for this map.
  const homeless = ({ placed }: { placed: Map<string, Option | undefined> }) => [...placed].flatMap(([key, option]) => (option ? [] : [key]));
  const room = Array.from({ length: count - 1 }, () => 1);
  let result = attempt(80, room);
  for (let round = 0; round < 12 && homeless(result).length; round++) {
    if (round) for (const key of homeless(result)) {
      const column = columnOf.get(key) ?? stops.findIndex((stop) => plateKey(stop.threads[0]!) === key);
      for (const gap of [column - 1, column]) if (gap in room) room[gap]! *= 1.25;
    }
    for (let pitch = round ? 80 : 86; pitch <= 110; pitch += 6) {
      result = attempt(pitch, room);
      if (!homeless(result).length) break;
    }
  }
  if (homeless(result).length)
    throw new Error(`The lineage map has no room at ${width}px for: ${homeless(result).join(", ")}. Shorten that name, or a neighbour's, in \`short\` (src/lib/lineage.ts) or in its translation.`);
  const { placed, size, breadth, paths, stations, rowV } = result;
  const taken = [...placed.values()].map((option) => option!.room);
  return {
    length: width, breadth,
    stretches: [
      ...threadStretches(paths, size.curve, false),
      ...connectors.map((link): Stretch => ({ kind: link.kind, links: pairs([link]), d: connect(link, stations, rowV, size.pitch, taken) })),
    ],
    stations: stations.map((station) => { const { room, lines, align } = placed.get(station.slug)!; return { ...station, label: room, lines, align }; }),
    pills: activeThreads.flatMap(({ id }) => { const box = placed.get(plateKey(id)); return box ? [{ thread: id, u: box.u1, v: (box.v0 + box.v1) / 2 }] : []; }),
  };
}

// ---- Tall layout: threads are narrow columns, every label sits beside them ----------------------------------
export function tallLayout({ step, pitch, eraStarts, eraSize }: { step: number; pitch: number; eraStarts: number[]; eraSize: number }): MapLayout {
  const size: MapSize = { length: step * count + eraStarts.length * eraSize, start: step / 2, end: step / 2, pitch, track: 5, radius: 8, curve: 9, breaks: eraStarts, breakSize: eraSize };
  const { paths, stations, rowV } = geometry(size, 14);
  const wires = connectors.map((link): Stretch => {
    const a = stations[columnOf.get(link.from)!]!, b = stations[columnOf.get(link.to)!]!, forward = b.v0 >= a.v0;
    const v = rowV(homeRow[columnOf.get(link.to)!]!) + (forward ? -0.5 : 0.5) * pitch;
    return { kind: link.kind, links: pairs([link]), d: draw([[a.u, forward ? a.v1 : a.v0], [a.u, v], [b.u, v], [b.u, forward ? b.v0 : b.v1]], 7, true) };
  });
  return {
    length: size.length, breadth: 28 + (activeThreads.length - 1) * pitch,
    stretches: [...threadStretches(paths, size.curve, true), ...wires],
    stations: stations.map((station) => ({ ...station, label: { u0: 0, v0: 0, u1: 0, v1: 0 }, lines: 0, align: "start" })),
    pills: [],
  };
}
