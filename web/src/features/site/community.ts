// SourceJump's own pages on other sites. The Discord invite is the one the plugin spec links to.
import {
  DiscordIcon,
  InstagramIcon,
  SteamIcon,
  TikTokIcon,
  YouTubeIcon,
} from "@/ui/BrandIcons";

export const DISCORD_URL = "https://discord.gg/RYP5G4tuwX";

// The glyphs fill their boxes differently (YouTube's is wide and short, Instagram's is a full square), so each
// gets its own size to look the same weight.
export const communityLinks = [
  { label: "Discord", href: DISCORD_URL, Icon: DiscordIcon, size: "size-4.5" },
  {
    label: "YouTube",
    href: "https://www.youtube.com/@SourceJump",
    Icon: YouTubeIcon,
    size: "size-5",
  },
  {
    label: "Steam group",
    href: "https://steamcommunity.com/groups/SourceJump",
    Icon: SteamIcon,
    size: "size-4",
  },
  {
    label: "TikTok",
    href: "https://www.tiktok.com/@sourcejump.net",
    Icon: TikTokIcon,
    size: "size-4",
  },
  {
    label: "Instagram",
    href: "https://www.instagram.com/sourcejump_official",
    Icon: InstagramIcon,
    size: "size-3.75",
  },
];
