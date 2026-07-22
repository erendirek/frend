import { Avatar, Style } from "@dicebear/core";
import initials from "@dicebear/styles/initials.json";
import shapes from "@dicebear/styles/shapes.json";

const initialsStyle = new Style(initials);
const shapesStyle = new Style(shapes);

const userAvatarCache = new Map<string, string>();
const guildIconCache = new Map<string, string>();

function dataUri(style: Style, cache: Map<string, string>, seed: string): string {
  const cached = cache.get(seed);
  if (cached !== undefined) {
    return cached;
  }
  const uri = new Avatar(style, { seed }).toDataUri();
  cache.set(seed, uri);
  return uri;
}

// Deterministic, locally-generated (no network call) avatar for a user,
// keyed by their username so the visible initials match their display name.
export function userAvatarDataUri(seed: string): string {
  return dataUri(initialsStyle, userAvatarCache, seed);
}

// Deterministic, locally-generated guild icon, keyed by guild name.
export function guildIconDataUri(seed: string): string {
  return dataUri(shapesStyle, guildIconCache, seed);
}
