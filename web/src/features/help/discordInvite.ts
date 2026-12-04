// Validate the public Discord invite fields shown on Help.
export function parseDiscordInvite(value: unknown) {
  if (typeof value !== "object" || value === null || !("guild" in value))
    return;
  const { guild } = value;
  if (
    typeof guild !== "object" ||
    guild === null ||
    !("id" in guild) ||
    !("name" in guild)
  )
    return;
  const { id, name } = guild;
  if (
    typeof id !== "string" ||
    !/^\d+$/.test(id) ||
    typeof name !== "string" ||
    !name.trim()
  )
    return;

  return {
    name,
    icon: discordImage("icons", id, "icon" in guild ? guild.icon : null, 128),
    banner: discordImage(
      "banners",
      id,
      "banner" in guild ? guild.banner : null,
      512,
    ),
    members: count(
      "approximate_member_count" in value
        ? value.approximate_member_count
        : null,
    ),
    online: count(
      "approximate_presence_count" in value
        ? value.approximate_presence_count
        : null,
    ),
  };
}

function discordImage(
  kind: "icons" | "banners",
  id: string,
  hash: unknown,
  size: number,
) {
  if (typeof hash !== "string" || !/^(?:a_)?[a-f0-9]{32}$/.test(hash)) return;
  return `https://cdn.discordapp.com/${kind}/${id}/${hash}.webp?size=${size}`;
}

function count(value: unknown) {
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0)
    return value;
}
