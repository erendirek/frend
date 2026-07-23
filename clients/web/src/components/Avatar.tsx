import clsx from "clsx";

import { userAvatarDataUri } from "../lib/avatarIcons";

interface AvatarProps {
  seed: string;
  size?: number;
  className?: string;
}

// Decorative, locally-generated (DiceBear "initials") avatar. Every call site
// already renders the person's name as visible text next to it, so the image
// itself carries no information and is aria-hidden.
export default function Avatar({ seed, size = 24, className }: AvatarProps) {
  return (
    <img
      aria-hidden
      alt=""
      src={userAvatarDataUri(seed)}
      width={size}
      height={size}
      className={clsx("rounded-full", className)}
    />
  );
}
