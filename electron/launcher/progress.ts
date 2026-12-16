import type { Transfer } from "../../src/types";
export type Report = (
  stage: string,
  percent: number,
  detail?: Transfer,
) => void;

export function meter(report: Report, stage: string) {
  let last = -Infinity,
    previousUnit: Transfer["unit"] | undefined;
  const samples = [{ time: performance.now(), done: 0 }];
  return (
    done: number,
    total: number,
    source: string,
    unit: Transfer["unit"] = "bytes",
    force = false,
  ) => {
    const time = performance.now();
    if (previousUnit && previousUnit !== unit)
      samples.splice(0, samples.length, { time, done });
    previousUnit = unit;
    if (!force && time - last < 160) return;
    last = time;
    while (samples.length > 1 && time - samples[1].time > 8000) samples.shift();
    const first = samples[0],
      elapsed = time - first.time;
    const rate =
      elapsed >= 400 ? Math.max(0, (1000 * (done - first.done)) / elapsed) : 0;
    samples.push({ time, done });
    const seconds =
      total > 0 && done >= total
        ? 0
        : total > 0 && rate
          ? Math.ceil((total - done) / rate)
          : null;
    report(
      stage,
      total > 0 ? Math.min(100, Math.floor((done * 100) / total)) : 0,
      { done, total, source, unit, seconds },
    );
  };
}

interface Leaf {
  name: string;
  parent?: object;
  from?: string;
  total: number;
  progress: number;
  param?: {
    download?: { size: number };
    downloads?: { client?: { size: number } };
  };
}
interface Observer {
  onStart(t: Leaf): void;
  onUpdate(t: Leaf): void;
  onSucceed(t: Leaf): void;
}
export async function track<T>(
  task: { startAndWait(context: Observer): Promise<T> },
  stage: string,
  report: Report,
  log: (message: string) => void,
) {
  // XMCL reports parent progress too. Count only individual downloads.
  let group: Leaf | undefined,
    send = meter(report, stage),
    last = -Infinity;
  const files = new Map<
    Leaf,
    { size: number; done: number; complete: boolean }
  >();
  const hosts = new Set<string>();
  let source = "",
    finished = 0;
  function update(t: Leaf, complete = false) {
    const entry = files.get(t);
    if (!entry) return;
    entry.size = entry.size || Math.max(0, t.total || 0);
    if (complete && !entry.complete) finished++;
    entry.complete = complete;
    entry.done = complete ? entry.size : Math.max(0, t.progress || 0);
    if (t.from && /^https?:\/\//.test(t.from))
      source = new URL(t.from).hostname;
    if (source && !hosts.has(source)) {
      hosts.add(source);
      log("↳ " + source);
    }
    const now = performance.now();
    if (now - last < 170 && !complete) return;
    if (now - last < 170 && files.size > 1 && finished < files.size) return;
    last = now;
    let total = 0,
      done = 0,
      count = 0,
      unknown = false;
    for (const f of files.values()) {
      if (!f.size) unknown = true;
      total += f.size;
      done += Math.min(f.done, f.size);
      if (f.complete) count++;
    }
    if (unknown && files.size > 1)
      send(count, files.size, source, "files", true);
    else send(unknown ? entry.done : done, total, source, "bytes", true);
  }
  return task.startAndWait({
    onStart(t) {
      if (t.name === "postProcessing") {
        report("processing", 0);
        return;
      }
      if (!t.from || !/^https?:\/\//.test(t.from)) return;
      if (!group || group.name !== t.name || group.parent !== t.parent) {
        group = t;
        files.clear();
        finished = 0;
        last = -Infinity;
        send = meter(
          report,
          t.name === "asset" ? "assets" : t.name === "library" ? "libs" : stage,
        );
      }
      files.set(t, {
        size:
          t.param?.download?.size ||
          t.param?.downloads?.client?.size ||
          Math.max(0, t.total || 0),
        done: 0,
        complete: false,
      });
    },
    onUpdate(t) {
      update(t);
    },
    onSucceed(t) {
      update(t, true);
    },
  });
}
