# FFd20 for Pathfinder 1e

Final Fantasy d20 content running on the **Pathfinder 1e system (v12)** for **Foundry VTT v14**, instead of the separate FFd20 system.

Content comes from [FFd20 Content](https://github.com/Ritsuna/FFd20_content) (v12.4.3) by Ritsu Voices and contributors. Rules vocabulary comes from the [FFd20 system](https://github.com/Ritsuna/Foundry_FFD20) (v12.11.11.0). Both are GPL-3.0; this module is too.

## Optional: FFd20 Rules

Recommended, not required: [FFd20 Rules for Pathfinder 1e](https://github.com/ScrapPlus/ffd20-pf1-rules) (`ffd20-pf1-rules`). It adds FFd20's spell schools, elements, conditions, skills (Drive, Knowledge (technology), Navigate, Pilot, Repair), item sub-types and MP change targets to PF1. This module is only the content. Without the rules module the content still loads; FFd20 schools and elements show as plain text, and the FFd20 skill set and conditions are missing.

## What's in it

- 68 compendiums: 37 classes with archetypes and features, races, 1,433 spells, feats, traits, buffs, gear, materia, alchemy, bestiary, roll tables, macros.
- Class MP settings are kept on each class in `flags.ffd20-pf1.mp`, multi-school spells in `flags.ffd20-pf1.multischool`, materia rarity/slotting in `flags.ffd20-pf1`, for the rules module's MP automation.

## Using single classes in plain PF1

You don't need the rules module to use a few classes. Drag the class onto a character:

- **Casters** (Red Mage, Summoner, Necromancer, Astrologian, Blue Mage, ...) get a PF1 spellbook that uses **spell points as MP**. Its max MP formula follows FFd20's class MP table plus bonus MP from the casting stat; rest restores caster level + casting modifier. Spells cost MP equal to their level. Each class has its own MP pool (FFd20 shares one pool across classes; the rules module does that).
- For a spellbook created before this version, run `game.modules.get("ffd20-pf1").api.setupMP(actor)` once.
- Class features are linked at their levels. Where upstream had only a few links, they're filled in from the class table (e.g. Samurai, Dominant, Dancer).
- Mentions of FFd20-only rules (elements, Limit Breaks, FFd20 conditions) are text to rule by hand.

## How the conversion works

`tools/convert.mjs` reads the unpacked FFd20 Content packs and writes PF1-shaped JSON to `packs-src/`:

- System id `ffd20` to `pf1`; data is marked as PF1 v11 data so PF1 v12 migrates it.
- FFd20-only item fields PF1 v12 would drop (class MP settings, class sub-type, parent class, materia rarity/slotting, multi-school, SR notes) move to `flags.ffd20-pf1`. Spell `shortDescription` becomes the PF1 v12 summary.
- Skill ids `dri/kte/nav/pil/rep` become `drive`, `knowledge.technology`, `navigate`, `pilot`, `repair` everywhere (class skills, changes, notes, formulas).
- Free-typed damage types are normalised (`Ice`, `cold` -> `ice`, `Holy` -> `light`, `Shadow` -> `dark`, `MP` -> `manapoint`, ...); anything else stays as custom text.
- Links to the FFd20 system packs point at the matching PF1 packs (same ids); links to `ffd20-content` point at this module; `pf-content-for-ffd20` links point at PF Content.
- FFd20 system icons the content uses are copied into `assets/ffd20-system/` (identical PF1 icons are used from PF1 instead). 18 broken upstream icon paths are repaired.

Rebuild:

```
npm install
node tools/convert.mjs <unpacked FFd20_content packs> <Foundry_FFD20 checkout> <pf1 public dir> .
npm run build
```

## After installing

Module packs ship as PF1 v11-shaped data. PF1 v12 migrates documents as they are imported. To migrate the packs themselves once, as GM run in the console:

```js
for (const pack of game.packs.filter(p => p.metadata.packageName === "ffd20-pf1"))
  await pf1.migrations.pack.migrate(pack, { unlock: true });
```
