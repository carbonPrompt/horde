// Sim tests take 3-6 s alone and up to 2-3x longer late in a full `bun test` run (process state, not code:
// measured on the 0.71.2 suite). bun's 5 s default then fails tests at random; 30 s does not.
import { setDefaultTimeout } from "bun:test";
setDefaultTimeout(30000);
