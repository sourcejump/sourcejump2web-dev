// Whether the side panel is collapsed: kept in this browser, and set on `<html data-rail>` by RAIL_SCRIPT before
// the page paints, so the panel never flashes open. Styles read it through the `rail-collapsed:` variant.
export const RAIL_KEY = "sj-rail";

export const RAIL_SCRIPT = `try{if(localStorage.getItem("${RAIL_KEY}")==="collapsed")document.documentElement.dataset.rail="collapsed"}catch(e){}`;
