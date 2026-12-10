# Design system
`/dev/ui` shows shared components and links to current page layouts in development builds.

## Direction
"Navy" started with `design/reference.webp`. The current palette uses near-black neutral surfaces and a blue accent. Reserve primary styling for the main action in a view.
- Gamified but professional: medals, tier colors, WR badges, count-ups and small motions. No mascots, confetti, slogans or sales copy.
- Manrope for interface text and Geist Mono for monospace. The SourceJump wordmark keeps Play.
- Header-named pages don't repeat their name: they keep a hidden `<h1 className="sr-only">` for screen readers and search engines (lead, 2026-11-09).
- Use `rounded-sm` (4px) for badges, `rounded-md` (6px) for controls and rows, `rounded-lg` (8px) for padded cards and dialogs, and `rounded-xl` (12px) for larger sections and server cards.

## Tokens
`web/src/ui/tokens.css` holds every color, type size, radius, shadow and easing as Tailwind theme variables. Tailwind's own palette, radii, type scale and shadows are cleared: `bg-red-500` won't compile. Spacing keeps Tailwind's 4px grid.
- Surfaces, darkest to lightest: `bg`, `surface`, `surface-raised`, `surface-overlay`. Borders: `border`, `border-strong`.
- Text: `text`, `text-muted`, `text-subtle`. Accent: `accent`, `accent-hover`, `accent-soft`, `on-accent`.
- Status: `success`, `warning`, `danger`, each with a `-soft` tint. Medals: `gold`, `silver`, `bronze`, `on-medal`.
- Tiers: four ramp stops, `tier-1` (easiest) to `tier-4` (hardest). The tier count is staff data (`domain.md`), so `TierBadge` colors a tier by its position on the ramp, over a faint tint.
- Series: `series-1`–`8`, then `series-other`: a chart's named parts (styles) by fixed place, never size; checked for color-blind separation.

**Rule:** outside `web/src/ui/`, no raw colors and no arbitrary Tailwind values (`w-[13px]`, `bg-[#fff]`, `[color:red]`). ESLint enforces it (`web/eslint.config.mjs`, tested). For what tokens can't express, add or extend a primitive in `src/ui/`.

## Primitives (`web/src/ui/`)
| Component | Use |
|---|---|
| `Page` | Every page's content area; `width` is `wide`, `narrow` (reading) or `fill` (inside a section layout that sets its own width, such as the staff area). Runs the page fade |
| `Link` | Every internal link; never prefetches. Lint blocks importing `next/link` elsewhere |
| `Button`, `ButtonLink`, `ButtonAnchor` | `primary`, `secondary` (default), `soft`, and `ghost`. Sizes are `xs`, `sm`, and `md`. A pressed or expanded ghost button shows the accent. Use `ButtonAnchor` for full page loads such as sign-in |
| `Card`, `Label` | Bordered surface with 20px default padding; `padding="compact"` uses 16px, and `interactive` adds the hover lift. `Label` is the small uppercase heading |
| `StatCard` | Headline number with label and icon, counting up, and an optional short detail beside the number (never under it, so cards in a row stay one height). `null` shows a dash |
| `Badge` | Short status: `neutral`, `accent` (WR), `success`, `warning`, `danger` |
| `Medal` | Placement; medals for 1–3, a plain number after |
| `TierBadge` | `tier` and `tierCount` from the API |
| `Avatar` | Steam avatar or initials, `sm`–`xl` |
| `Flag` | Country flag from an ISO code, grey without one; `hint` replaces its tooltip |
| `Table` + `TableHead`/`TableBody`/`TableRow`/`TableHeaderCell`/`TableCell` | Leaderboards and staff lists; `numeric` cells right-align, `wrap` cells wrap long names, `separated` rows start a group. Lists drop or stack columns to fit a phone; anything wider scrolls sideways |
| `Tabs` | Panels on one page; `underline` or `segmented` |
| `LinkTabs` | Looks like `Tabs`, but each tab is a link: a view the server renders, such as the Maps page's sort |
| `Segmented` | Looks like segmented `Tabs`, for a choice that changes the view in place (a server's activity range, a post's kind). The chosen option is in the accent |
| `ChoiceMenu` | One choice from a list of radio items, with the label and current value in the trigger. Style and sort choices show an icon and current value, with the label available to assistive technology. A choice changes the view in place or follows its `href`. Quiet options are dimmed and disabled options stay visible |
| `ChoiceBar` | The row those menus sit in, with any tabs beside them. Every page uses it, so the spacing between choices stays the same everywhere |
| `Pager`, `ListFooter` | Prefer numbered pagination for long lists. Hide the pager when all entries fit on one page. Cursor-backed lists show reachable page numbers and omit a direct jump when the API cannot seek to an arbitrary page |
| `DividedList`, `DividedSection` | Rows with lines between them, and a part set off by a line above, inside a `Card` or `Dialog`. The lines run to the surface's edges |
| `StepChart` | A value that changes in steps over time (WR history). Hover snaps a crosshair to the nearest point; points take focus and open their link |
| `LineChart` | Displays a count over time. Hover, tap or arrow keys pick a point. The server activity variant draws in on load and reads peak players per bucket when supplied, with average counts for older API responses. An optional second series shares the first series’ scale |

| `Tooltip`, `data-tooltip` | Rounded hints shown on hover and keyboard focus. Use `data-tooltip` for plain text or `Tooltip` for rich content. Keep native `title` for iframe labels |
| `Menu`, `MenuItem`, `MenuLink`, `MenuSeparator` | Menu button (account, mobile sections) |
| `Dialog` | Controlled modal (`open`, `onClose`). A field marked `data-autofocus` takes focus on each opening. Closes itself, without calling `onClose`, when its page is hidden for Back |
| `Input`, `Textarea`, `Select` | Text and search fields, multiline fields, and native form dropdowns |
| `CountUp` | Animated number |
| `ProgressBar` | `done` of `total`, named by `label`; fills in as it appears |
| `Prose` | Long-form HTML (a post's body) in the site's type. Only for HTML the API made safe |
| `Backdrop` | A picture behind text (a profile background), placed by `x`, `y`, `zoom` (`dragPlacement` follows a drag), shaded for readable text |

The run dialog opens in place: `RunLink` adds `?run=<id>` with `history.pushState`, and `RunDialogHost` (root layout) opens at once and loads the run. Back or Escape closes it; the address can be shared. So do badges (`BadgeLink`, `?badge=`). A run link's `href` is `/runs/{id}`, its own page, for new tabs. A map page's style and track work the same way, with `replaceState`.

A primitive's `className` is for placement (margin, width, grid), not restyling. Domain components (`RunRow`, `RunDialog`, …) live in `src/features/<feature>/` and are built from these.

Build new fields and dropdowns with the shared controls so they use the Leaderboards background and subdued hover. Selected dropdown rows use a stronger neutral highlight than hover, with a light checkmark when present. The sidepanel search field has its own treatment.

Dialog uses `<dialog>`. Menu and Tooltip use the native popover and CSS anchor positioning. The menu adds keyboard movement.

## Page patterns
- Online server cards scale and brighten their map image on hover. The frame clips the image at the border radius. Join and the home guide use the same blue hover fill. Offline cards use grayscale.
- Staff log actors are bold red. Key replacement highlights the prefix inline. Management cards align in desktop rows.
- The community editor switches between Markdown and YouTube. Error pages center the message and recovery action.

## Motion (`web/src/ui/motion.css`)
Named utilities, so pages never write their own transitions:
- `motion-enter`: fade and rise; stagger with `--motion-delay`.
- `motion-lift`: hover lift for clickable cards.
- `motion-rank-change`: a row that moved; re-key it to replay.
- `motion-wr-highlight`: accent ring that pulses on a new WR.
- `motion-draw`: an SVG line drawing itself in (a run's route); the shape needs `pathLength="1"`.
- `motion-reveal`: a section rising in as it scrolls into view (scroll-driven; else shown at once).
- `motion-settle`: a large picture easing out of a slight zoom as the page opens (the home header).
- `motion-ripple`: a ring spreading and fading from where something landed; re-key it to replay.
- `motion-shine`, `motion-shift`: a rare badge's light band, a holographic one's colours.
- `motion-fill`: a bar filling to `--fill` (0–1) as it appears (`ProgressBar`).
- `motion-pop`: a popover menu fading in with a slight drop and grow, out as it closes (`Menu`).
- `CountUp`: counts up when scrolled into view, and from the old value when it changes. Numbers in view at load stay put.
- `page-fade`: between pages (see Navigation).

All respect `prefers-reduced-motion`, showing the end state at once.

## Navigation
`Page` fades route changes with React's `ViewTransition`. The header retains its own transition name. Use `PageView` to animate a view change such as Map to Manage while sharing its route layout.

Internal links load on click and use client navigation. The progress bar covers the wait.

## Layout shell (`web/src/features/site/`)
Desktop uses a collapsible rail. Press `/` for search, arrows to select, and Escape to dismiss. Player results are blue and maps lavender. Phones and tablets use a sticky header. The status bar shows live counts.

## Screenshot tests
`npm run test:ui` (part of `just check`) screenshots `/dev/ui` wide, on a phone, with the menu open and with the dialog open, and fails on any pixel change. After an intended visual change:
```
cd web && npx playwright test --update-snapshots=all
```
Review the new PNGs in `web/e2e/style-guide.e2e.ts-snapshots/` and commit them. Playwright uses the system Chrome and reuses a running dev server. Baselines are Linux renders; other platforms need their own.
