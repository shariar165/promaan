/** Read-only seed, written by scripts/build-seed.ts. */
import type { DB } from "../schema";
import checksum from "./checksum.json";
import raw from "./seed.json";
export const SEED = raw as unknown as DB;
export const SEED_CHECKSUM = checksum.sha256;
