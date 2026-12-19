# FFd20 for Pathfinder 1e

Final Fantasy d20 content running on the **Pathfinder 1e system (v12)** for **Foundry VTT v14**, instead of the separate FFd20 system.

Content comes from [FFd20 Content](https://github.com/Ritsuna/FFd20_content) (v12.4.3) by Ritsu Voices and contributors. Rules vocabulary comes from the [FFd20 system](https://github.com/Ritsuna/Foundry_FFD20) (v12.11.11.0). Both are GPL-3.0; this module is too.

## What's in it

- 69 compendiums: 37 classes with archetypes and features, races, 1,433 spells, feats, traits, buffs, gear, materia, alchemy, bestiary, roll tables, macros.
- FFd20 spell schools (Chronomancy, Dark, Elemental, Enfeebling, Enhancing, Healing, Light, Non-Elemental, Summoning, multi-school) added next to PF1's.
- FFd20 elements as damage types: Ice, Wind, Earth, Lightning, Water, Light/Holy, Dark/Shadow, Non-Elemental, MP. PF1's own types stay.
- 26 FFd20 conditions (Berserk, Doom-likes, Frog, Mini, Stop, Zombie, Imperil, Static, ...) with their icons and mechanics.
- Skills: a **FFd20** skill preset (PF1 core skills plus Drive, Knowledge (technology), Navigate, Pilot, Repair). Pick it in PF1's campaign setup.
- Item sub-types: Materia equipment, Chef and Power weapons, alchemical consumables (contact/ingested/inhaled), oils; FFd20 race types, languages, creature subtypes.
- Change targets `mmp` (max MP) and `mprec` (MP recovery) so FFd20 changes are kept.

## Not yet done

- **MP pool**: FFd20's shared MP (class MP tables, bonus MP from casting stat, MP recovery on rest, temp MP, MP damage) is not automated yet. Class MP settings are kept on each class in `flags.ffd20-pf1.mp` for that. `pf1.config.ffd20` has the MP tables.
- FFd20's 4th spellbook, multi-school spell labels (kept in `flags.ffd20-pf1.multischool`), and materia slotting UI.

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
