// The ranked styles' display names and order, from the current ruleset.
import { currentRuleset } from "./currentRuleset";
import { displayStyleOrder } from "./styleOrder";

export interface Styles {
  /** Style keys in display order. */
  keys: string[];
  /** The style's name, or its key for a style the current ruleset no longer ranks. */
  name: (key: string) => string;
}

/** Without a ruleset, or while the API can't be reached, keys stand in for names. */
export async function currentStyles(): Promise<Styles> {
  const ruleset = await currentRuleset().catch(() => null);
  const styles = [...(ruleset?.styles ?? [])];
  const autosync = styles.findIndex((style) => style.key === "autosync");
  if (autosync > 1) styles.splice(1, 0, ...styles.splice(autosync, 1));
  const names = new Map(styles.map((style) => [style.key, style.name]));
  return {
    keys: displayStyleOrder(styles.map((style) => style.key)),
    name: (key) => names.get(key) ?? key,
  };
}
