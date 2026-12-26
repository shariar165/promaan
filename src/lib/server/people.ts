/** The people a visitor can act as. They come from the read-only seed. */
import seed from "../seed/seed.json";
import type { Profile } from "../schema";
export const PEOPLE = seed.profiles as Profile[];
