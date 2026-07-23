import clsx from "clsx";

import { guildIconDataUri } from "../lib/avatarIcons";

interface GuildIconProps {
  seed: string;
  size?: number;
  className?: string;
}

// Decorative, locally-generated (DiceBear "shapes") guild icon. Every call
// site already renders the guild's name as visible text next to it, so the
// image itself carries no information and is aria-hidden.
export default function GuildIcon({ seed, size = 24, className }: GuildIconProps) {
  return (
    <img
      aria-hidden
      alt=""
      src={guildIconDataUri(seed)}
      width={size}
      height={size}
      className={clsx("rounded-full", className)}
    />
  );
}
