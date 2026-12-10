// Opening and closing the badge dialog: a `?badge=` parameter on the current page's address (with `holder=`
// when opened from a profile), changed without a page load, like the run dialog: it opens at once, can be
// shared, and Back closes it.

/** Whether this tab's history has the entry `openBadge` added, so closing can step back over it. */
let openedHere = false;

export const BADGE_PARAM = "badge";
/** The player whose profile it was opened from: the dialog shows how they earned it. */
export const HOLDER_PARAM = "holder";

/** The address that opens badge `id`'s dialog over `path`, for links and new tabs. */
export function badgeHref(id: number, path = "/badges", holder?: string) {
  const params = new URLSearchParams({ [BADGE_PARAM]: String(id) });
  if (holder) params.set(HOLDER_PARAM, holder);
  return `${path}?${params}`;
}

export function openBadge(id: number, holder?: string) {
  const url = new URL(window.location.href);
  url.searchParams.set(BADGE_PARAM, String(id));
  if (holder) url.searchParams.set(HOLDER_PARAM, holder);
  else url.searchParams.delete(HOLDER_PARAM);
  // Next.js syncs pushState into useSearchParams without navigating (docs: linking and navigating).
  window.history.pushState(null, "", url);
  openedHere = true;
}

export function closeBadge() {
  if (openedHere) {
    openedHere = false;
    window.history.back();
    return;
  }
  // Opened from a shared link: there's no entry to step back to, so drop the parameters instead.
  const url = new URL(window.location.href);
  url.searchParams.delete(BADGE_PARAM);
  url.searchParams.delete(HOLDER_PARAM);
  window.history.replaceState(null, "", url);
}
