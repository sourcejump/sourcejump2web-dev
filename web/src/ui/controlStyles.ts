export const fieldSurface =
  "border-border bg-bg text-text rounded-md border text-sm";

export const fieldInteraction =
  "placeholder:text-text-subtle hover:border-border-strong focus:border-border-strong transition-colors duration-(--duration-fast) focus:outline-hidden";

export const accentButtonHover = "hover:bg-accent-hover hover:text-bg";

export const dropdownHover =
  "hover:bg-[color-mix(in_srgb,var(--color-bg),var(--color-text)_2%)]";

export const dropdownTrigger = `bg-bg ${dropdownHover} transition-colors duration-(--duration-base)`;

export const dropdownPanel =
  "border-border-strong bg-bg text-text shadow-popover rounded-lg border text-sm";

export const tooltipSurface =
  "border-border-strong bg-surface-raised text-text shadow-popover rounded-lg border px-2.5 py-1.5 text-xs";

export const tooltipDelay = 500;
