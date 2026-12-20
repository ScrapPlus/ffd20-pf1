/**
 * FFd20 for Pathfinder 1e (content)
 *
 * The FFd20 rules (schools, elements, conditions, skills, item types) come from
 * the required ffd20-pf1-rules module. This script only adds Statblock Converter support.
 */
const MODULE_ID = "ffd20-pf1";

Hooks.once("ready", () => {
  if (!game.modules.get("ffd20-pf1-rules")?.active) {
    ui.notifications.warn("FFd20 for Pathfinder 1e needs the FFd20 Rules for Pathfinder 1e module (ffd20-pf1-rules) to be enabled.");
  }
  if (!game.modules.get("pf1-statblock-converter")?.active) return;
  Hooks.on("sbc.loadCustomCompendiums", (packs) => {
    for (const pack of game.packs) {
      if (pack.metadata.packageName === MODULE_ID) packs.push(pack.collection);
    }
  });
});
