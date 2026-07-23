import { describe, expect, it } from "vitest";

import { guildIconDataUri, userAvatarDataUri } from "./avatarIcons";

describe("userAvatarDataUri", () => {
  it("returns a stable data URI for the same seed", () => {
    expect(userAvatarDataUri("alice")).toBe(userAvatarDataUri("alice"));
  });

  it("returns different data URIs for different seeds", () => {
    expect(userAvatarDataUri("alice")).not.toBe(userAvatarDataUri("bob"));
  });

  it("returns an svg data URI", () => {
    expect(userAvatarDataUri("alice")).toMatch(/^data:image\/svg\+xml/);
  });
});

describe("guildIconDataUri", () => {
  it("returns a stable data URI for the same seed", () => {
    expect(guildIconDataUri("my-guild")).toBe(guildIconDataUri("my-guild"));
  });

  it("returns different data URIs for different seeds", () => {
    expect(guildIconDataUri("guild-a")).not.toBe(guildIconDataUri("guild-b"));
  });

  it("returns an svg data URI", () => {
    expect(guildIconDataUri("my-guild")).toMatch(/^data:image\/svg\+xml/);
  });

  it("uses a different visual style than user avatars for the same seed", () => {
    expect(guildIconDataUri("shared-seed")).not.toBe(userAvatarDataUri("shared-seed"));
  });
});
