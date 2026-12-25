/**
 * FFd20 for Pathfinder 1e (content)
 *
 * Works on plain PF1. The optional ffd20-pf1-rules module adds FFd20 schools, elements,
 * conditions, skills and a shared MP pool on top.
 *
 * This script:
 * - turns the spellbook PF1 creates for an FFd20 caster class into an MP (spell point) book
 *   with FFd20's MP table, bonus MP and MP recovery as formulas;
 * - adds Statblock Converter support.
 */
const MODULE_ID = "ffd20-pf1";

/** FFd20 class MP by class level (index 0 = level 1). From the FFd20 system. */
const MP_TABLES = {
  halfCaster: [0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 19, 22, 25, 29, 33],
  dimPacman: [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 21, 25, 29, 33, 38, 43, 48, 53, 58],
  pacman: [2, 3, 4, 5, 6, 8, 10, 13, 16, 20, 24, 29, 34, 39, 45, 51, 57, 64, 71, 79],
  dimFullCaster: [2, 3, 4, 5, 6, 8, 11, 15, 20, 24, 29, 35, 42, 49, 56, 65, 74, 83, 92, 101],
  fullCaster: [3, 4, 5, 6, 8, 11, 15, 20, 26, 32, 39, 47, 56, 65, 75, 86, 98, 110, 122, 135],
  advFullCaster: [4, 6, 8, 9, 14, 17, 25, 30, 41, 47, 60, 68, 84, 93, 111, 124, 143, 155, 167, 180],
};

/** Highest spell level by class level, as formulas of the class level `L`. */
const SPELL_LEVEL = {
  halfCaster: ["min(floor((L - 1) / 3), 4)", 4],
  dimPacman: ["min(floor((L + 2) / 3), 6)", 6],
  pacman: ["min(floor((L + 2) / 3), 6)", 6],
  dimFullCaster: ["min(floor((L + 1) / 2), 9)", 9],
  fullCaster: ["min(floor((L + 1) / 2), 9)", 9],
  advFullCaster: ["min(floor((L + 1) / 2), 9)", 9],
};

const ABILITIES = { int: ["int"], wis: ["wis"], cha: ["cha"], intAndWis: ["int", "wis"] };

/**
 * Build FFd20 MP formulas for a class.
 *
 * @param {Item} cls - Class item with flags.ffd20-pf1.mp
 * @returns {{ max: string, restore: string } | null}
 */
export function mpFormulas(cls) {
  const mp = cls.flags?.[MODULE_ID]?.mp;
  if (!mp?.progression || mp.progression === "noncaster") return null;
  const table = MP_TABLES[mp.progression];
  if (!table) return null;
  const [slFormula, maxSL] = SPELL_LEVEL[mp.progression];
  const L = `@classes.${cls.system.tag}.level`;
  const SL = slFormula.replaceAll("L", L);

  // Class MP
  let base;
  if (mp.auto === "no") base = String(Number(mp.manual) || 0);
  else {
    base = `lookup(${L}, ${table.at(-1)}, ${table.join(", ")})`;
    if (mp.auto === "half") base = `floor(${base} * 0.5)`;
  }

  // Bonus MP from the casting ability: for each spell level k you can cast, ceil(max(mod - (k - 1), 0) / 4) * k
  const bonus = [];
  for (const abl of ABILITIES[mp.castingStat] ?? []) {
    for (let k = 1; k <= maxSL; k++) {
      bonus.push(`gte(${SL}, ${k}) * ceil(max(@abilities.${abl}.mod - ${k - 1}, 0) / 4) * ${k}`);
    }
  }

  // MP recovery per rest: caster levels (half casters count from 4th level) + casting modifier
  const casterLevels = mp.progression === "halfCaster" ? `max(${L} - 3, 0)` : L;
  const restoreMods = (ABILITIES[mp.castingStat] ?? []).map((a) => `@abilities.${a}.mod`);

  return {
    max: [base, ...bonus].join(" + "),
    restore: [casterLevels, ...restoreMods].join(" + "),
  };
}

/**
 * Spell point settings for a spellcasting profile tied to an FFd20 class.
 *
 * @param {Actor} actor
 * @param {string} classTag
 * @returns {object | null} - Update data for the spellcasting item
 */
function mpBookData(actor, classTag) {
  const cls = actor?.itemTypes?.class?.find((c) => c.system.tag === classTag && c.flags?.[MODULE_ID]?.mp);
  if (!cls) return null;
  const f = mpFormulas(cls);
  if (!f) return null;
  return {
    "system.type": "spontaneous",
    "system.slots.auto": false,
    "system.spellPoints.enabled": true,
    "system.spellPoints.maxFormula": f.max,
    "system.spellPoints.restore": f.restore,
  };
}

// PF1 creates the spellbook right after the class is added; convert it to MP before it's saved.
Hooks.on("preCreateItem", (item) => {
  if (item.type !== "spellcasting" || !item.actor) return;
  const data = mpBookData(item.actor, item.system.class);
  if (data) item.updateSource(data);
});

/**
 * Convert an actor's existing spellbooks for FFd20 classes to MP books.
 * Usage (macro): game.modules.get("ffd20-pf1").api.setupMP(actor)
 *
 * @param {Actor} actor
 * @returns {Promise<number>} - Number of spellbooks updated
 */
async function setupMP(actor) {
  const updates = [];
  for (const book of actor.itemTypes.spellcasting ?? []) {
    const data = mpBookData(actor, book.system.class);
    if (data) updates.push({ _id: book.id, ...data });
  }
  if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
  return updates.length;
}

Hooks.once("init", () => {
  game.modules.get(MODULE_ID).api = { mpFormulas, setupMP };
});

Hooks.once("ready", () => {
  if (!game.modules.get("pf1-statblock-converter")?.active || !game.user.can("ACTOR_CREATE")) return;

  // Statblock Converter fires sbc.loadCustomCompendiums without arguments when it's ready for more compendiums,
  // and clears its search data on sbc.reset. Register directly, so its world setting stays as the user left it.
  const registerPacks = (packs) => {
    if (packs) return; // Another module's list
    const ids = game.packs
      .filter((p) => p.metadata.packageName === MODULE_ID && p.documentName === "Item")
      .map((p) => p.collection);
    return globalThis.SBC?.compendiumSearch?.processCompendiums(ids, { bypassLock: true });
  };
  Hooks.on("sbc.loadCustomCompendiums", registerPacks);
  Hooks.on("sbc.reset", () => registerPacks());
});
