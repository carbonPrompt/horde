// 0.73: the field worker (src/fieldsWorker.ts, bundled into the page by build.ts as window.HORDE_FIELDS_WORKER).
// One worker for the page, jobs answered in order. Results are keyed by the job object itself, so a job that came
// out of a snapshot (a new object) never picks up an answer meant for another, and the Sim builds it itself.
// Headless (bun, the bot, tests) there is no worker source, so every job is built by the Sim on its due tick.
import type { FieldInputs, FieldOutputs } from "./fields";

type Job = { id: number; inp: FieldInputs };
let worker: Worker | null = null, broken = false, seq = 0;
const waiting = new Map<number, Job>();
const done = new WeakMap<Job, FieldOutputs>();
/** Answers received, and jobs the Sim had to build itself because the answer wasn't back (tests, perf probes). */
export const fieldWorkerStats = { answers: 0, late: 0 };

function start(): Worker | null {
  if (worker || broken) return worker;
  const src = (globalThis as { HORDE_FIELDS_WORKER?: string }).HORDE_FIELDS_WORKER;
  if (!src || typeof Worker === "undefined" || typeof Blob === "undefined") return null; // headless: the Sim builds each job
  try {
    worker = new Worker(URL.createObjectURL(new Blob([src], { type: "text/javascript" })));
    worker.onmessage = (e: MessageEvent<{ seq: number; out: FieldOutputs }>) => {
      const job = waiting.get(e.data.seq);
      waiting.delete(e.data.seq);
      if (job) { done.set(job, e.data.out); fieldWorkerStats.answers++; }
    };
    worker.onerror = () => { broken = true; worker?.terminate(); worker = null; waiting.clear(); }; // the Sim builds every job itself from now on
  } catch { broken = true; worker = null; }
  return worker;
}

/** Hand a job to the worker (a copy of its inputs: the job keeps its own for the fallback and for snapshots). */
export function fieldWorkerPost(job: Job) {
  const w = start();
  if (!w) return;
  const s = ++seq;
  waiting.set(s, job);
  w.postMessage({ seq: s, inp: job.inp });
}

/** The worker's fields for this job, if they are back (taken: asked once). */
export function fieldWorkerTake(job: Job): FieldOutputs | null {
  const out = done.get(job);
  if (!out) {
    for (const [s, j] of waiting) if (j === job) { waiting.delete(s); fieldWorkerStats.late++; } // too late: the Sim builds it; drop the answer when it comes
    return null;
  }
  done.delete(job);
  return out;
}
