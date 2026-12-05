// 0.73: the field worker's code (bundled to a string by build.ts; see src/fieldsPool.ts). Builds each job's route
// fields with the very code the Sim uses (src/fields.ts) and sends the arrays back without copying them.
import { computeFields, FIELD_OUT_KEYS } from "./fields";

self.onmessage = (e: MessageEvent) => {
  const out = computeFields(e.data.inp);
  (self as unknown as Worker).postMessage({ seq: e.data.seq, out }, FIELD_OUT_KEYS.map(k => out[k].buffer as ArrayBuffer));
};
