/**
 * FFd20 for Pathfinder 1e (content)
 *
 * The FFd20 rules (schools, elements, conditions, skills, item types) come from
 * the optional ffd20-pf1-rules module. Without it the content still loads, but FFd20
 * spell schools and elements show as plain text. This script only adds Statblock Converter support.
 */
const MODULE_ID = "ffd20-pf1";

Hooks.once("ready", () => {
  if (!game.modules.get("pf1-statblock-converter")?.active) return;
  Hooks.on("sbc.loadCustomCompendiums", (packs) => {
    for (const pack of game.packs) {
      if (pack.metadata.packageName === MODULE_ID) packs.push(pack.collection);
    }
  });
});
