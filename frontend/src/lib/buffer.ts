// The Midnight libraries use Node's `Buffer`, for example to read the addresses Lace gives. Browsers have none.
// midnight.ts imports this file before them.
import { Buffer } from "buffer";

(globalThis as { Buffer?: unknown }).Buffer ??= Buffer;
