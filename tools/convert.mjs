/**
 * Convert FFd20 Content (ffd20 system, PF1 v11 based) compendium sources into
 * PF1-system compendium sources for the ffd20-pf1 module.
 *
 * Usage:
 *   node tools/convert.mjs <extracted-content-json-dir> <ffd20-system-dir> <pf1-system-public-dir> <out-dir>
 *
 * <extracted-content-json-dir> is the output of `fvtt package unpack` (one folder per pack, JSON files).
 * Writes converted JSON to <out-dir>/packs/<pack>/ and copies needed FFd20 system icons
 * into <out-dir>/assets/ffd20-icons/. Prints a report.
 */
import fs from "node:fs";
import path from "node:path";

const [srcDir, ffd20SysDir, pf1PublicDir, outDir] = process.argv.slice(2);
if (!outDir) {
  console.error("usage: node convert.mjs <content-json> <ffd20-system> <pf1-public> <out>");
  process.exit(1);
}

const MODULE_ID = "ffd20-pf1";
const OLD_MODULE_ID = "ffd20-content";
const FLAG = MODULE_ID;

const report = {
  docs: 0,
  iconsCopied: new Set(),
  iconsToPf1: new Set(),
  iconsMissing: new Set(),
  iconsRepaired: new Set(),
  movedFields: {},
  damageTypes: {},
  skillRenames: 0,
};
const bump = (obj, key) => (obj[key] = (obj[key] ?? 0) + 1);

// FFd20-only skills, renamed to PF1 v12 style identifiers that pass through PF1's legacy ID mapping untouched.
export const SKILL_MAP = {
  dri: "drive",
  kte: "knowledge.technology",
  nav: "navigate",
  pil: "pilot",
  rep: "repair",
};

// FFd20 system pack renames to PF1 system packs (same document IDs).
const SYSTEM_PACK_MAP = {
  racialhd: "racial-hd",
};

// Normalise the free-typed damage type strings in FFd20 content to registry IDs.
const DAMAGE_MAP = {
  ice: "ice",
  cold: "ice",
  holy: "light",
  "holy damage": "light",
  light: "light",
  "positive energy": "light",
  shadow: "dark",
  dark: "dark",
  "non-elemental": "nonelemental",
  nonelemental: "nonelemental",
  "non elemental": "nonelemental",
  lightning: "lightning",
  thunder: "lightning",
  electricity: "lightning",
  water: "water",
  wind: "wind",
  earth: "earth",
  stone: "earth",
  fire: "fire",
  mp: "manapoint",
  manapoint: "manapoint",
  "mp drain": "manapoint",
  piercing: "piercing",
  slashing: "slashing",
  bludgeoning: "bludgeoning",
  untyped: "untyped",
  bleed: "bleed",
  precision: "precision",
};

// ---------- icon handling ----------
let basenameIndex = null;
function findByBasename(rel) {
  if (!basenameIndex) {
    basenameIndex = new Map();
    const walk = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) walk(full);
        else {
          const key = e.name.toLowerCase();
          const list = basenameIndex.get(key) ?? [];
          list.push(path.relative(ffd20SysDir, full).split(path.sep).join("/"));
          basenameIndex.set(key, list);
        }
      }
    };
    walk(path.join(ffd20SysDir, "icons"));
  }
  const name = rel.split("/").pop().toLowerCase();
  const hits = basenameIndex.get(name) ?? [];
  if (hits.length === 1) return hits[0];
  // Prefer a hit that shares the job folder (e.g. 04_WHM)
  const job = rel.split("/").find((p) => /^\d\d_[A-Z]{3}$/.test(p));
  const pvp = /pvp/i.test(rel);
  const scored = hits.filter((h) => (!job || h.includes(job)) && /pvp/i.test(h) === pvp);
  return scored.length === 1 ? scored[0] : null;
}
function mapIconPath(p) {
  if (typeof p !== "string") return p;
  let s = p.replaceAll(`modules/${OLD_MODULE_ID}/`, `modules/${MODULE_ID}/`);
  s = s.replace(/systems\/ffd20\/([^"'<>]+?\.(?:png|jpg|jpeg|webp|svg|gif))/gi, (m, rel) => {
    rel = rel.replaceAll(" ", "%20");
    let decoded = rel;
    try {
      decoded = decodeURIComponent(rel);
    }
    catch {}
    // Same file in PF1? Use PF1's copy.
    const pf1Path = path.join(pf1PublicDir, decoded);
    const ffPath = path.join(ffd20SysDir, decoded);
    if (fs.existsSync(pf1Path) && fs.existsSync(ffPath) && fs.readFileSync(pf1Path).equals(fs.readFileSync(ffPath))) {
      report.iconsToPf1.add(decoded);
      return `systems/pf1/${rel}`;
    }
    let src = path.join(ffd20SysDir, decoded);
    if (!fs.existsSync(src)) {
      // Upstream has some broken folder names; repair by unique file name match.
      const alt = findByBasename(decoded);
      if (alt) {
        report.iconsRepaired.add(`${decoded} -> ${alt}`);
        decoded = alt;
        rel = alt.split("/").map(encodeURIComponent).join("/");
        src = path.join(ffd20SysDir, decoded);
      }
    }
    if (fs.existsSync(src)) {
      report.iconsCopied.add(decoded);
      return `modules/${MODULE_ID}/assets/ffd20-system/${rel}`;
    }
    report.iconsMissing.add(decoded);
    return `modules/${MODULE_ID}/assets/ffd20-system/${rel}`;
  });
  return s;
}

// ---------- reference handling ----------
function mapUuids(s) {
  if (typeof s !== "string") return s;
  s = s.replaceAll(`Compendium.${OLD_MODULE_ID}.`, `Compendium.${MODULE_ID}.`);
  s = s.replace(/Compendium\.ffd20\.([a-z0-9-]+)\.(?:(Item|Actor|JournalEntry|RollTable|Macro)\.)?([A-Za-z0-9]{16})/g, (m, pack, type, id) => {
    const p = SYSTEM_PACK_MAP[pack] ?? pack;
    return `Compendium.pf1.${p}.${type ?? "Item"}.${id}`;
  });
  s = s.replaceAll("@UUID[Compendium.ffd20.", "@UUID[Compendium.pf1.");
  // Old-style @Compendium[pack.id] links and rendered data-pack attributes
  s = s.replace(/@Compendium\[ffd20-content\./g, `@Compendium[${MODULE_ID}.`);
  s = s.replace(/@Compendium\[ffd20\.([a-z0-9-]+)\./g, (m, pack) => `@Compendium[pf1.${SYSTEM_PACK_MAP[pack] ?? pack}.`);
  s = s.replace(/data-pack=\\?"ffd20-content\./g, (m) => m.replace("ffd20-content.", `${MODULE_ID}.`));
  s = s.replace(/data-pack=(\\?")ffd20\.([a-z0-9-]+)/g, (m, q, pack) => `data-pack=${q}pf1.${SYSTEM_PACK_MAP[pack] ?? pack}`);
  // PF Content's FFd20 fork shares IDs with the original PF Content module
  s = s.replaceAll("Compendium.pf-content-for-ffd20.", "Compendium.pf-content.");
  s = s.replaceAll("@Compendium[pf-content-for-ffd20.", "@Compendium[pf-content.");
  // Skill roll data references
  s = s.replace(/@skills\.(dri|kte|nav|pil|rep)\b/g, (m, k) => {
    report.skillRenames++;
    return `@skills.${SKILL_MAP[k]}`;
  });
  return s;
}

function deepStrings(obj, fn) {
  if (Array.isArray(obj)) return obj.map((v) => deepStrings(v, fn));
  if (obj && typeof obj === "object") {
    for (const k of Object.keys(obj)) obj[k] = deepStrings(obj[k], fn);
    return obj;
  }
  if (typeof obj === "string") return fn(obj);
  return obj;
}

function mapSkillTarget(t) {
  if (typeof t !== "string") return t;
  const m = t.match(/^skill\.(dri|kte|nav|pil|rep)(\..*)?$/);
  if (m) {
    report.skillRenames++;
    return `skill.${SKILL_MAP[m[1]]}${m[2] ?? ""}`;
  }
  return t;
}

function moveField(sys, key, flags, flagKey = key) {
  if (sys && key in sys) {
    const v = sys[key];
    delete sys[key];
    if (v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length)) {
      flags[flagKey] = v;
      bump(report.movedFields, key);
    }
  }
}

function convertDamageParts(parts) {
  for (const p of parts ?? []) {
    let t = p.types ?? p.type;
    if (!t) continue;
    if (!Array.isArray(t)) {
      if (typeof t === "object") t = [...(t.values ?? []), ...(t.custom ? t.custom.split(";") : [])];
      else t = [t];
    }
    const out = [];
    for (const raw of t) {
      const key = String(raw).trim();
      const mapped = DAMAGE_MAP[key.toLowerCase()];
      if (mapped) out.push(mapped);
      else out.push(key); // keep as custom text
      bump(report.damageTypes, mapped ?? `custom:${key}`);
    }
    if ("types" in p || Array.isArray(p.type)) {
      p.types = [...new Set(out)];
      if (Array.isArray(p.type)) delete p.type;
    }
    else p.type = { values: out.filter((x) => DAMAGE_MAP[x.toLowerCase()]), custom: out.filter((x) => !DAMAGE_MAP[x.toLowerCase()]).join(";") };
  }
}

function convertItem(item) {
  const sys = item.system ?? {};
  const flags = (item.flags ??= {});
  const ff = {};

  // FFd20 legacy flags namespace
  if (flags.ffd20) {
    Object.assign(ff, { legacy: flags.ffd20 });
    delete flags.ffd20;
  }

  switch (item.type) {
    case "class": {
      const mp = {};
      for (const [k, fk] of [
        ["classBaseMPTypes", "progression"],
        ["classBaseMPauto", "auto"],
        ["classCastingStat", "castingStat"],
        ["mp", "manual"],
      ]) moveField(sys, k, mp, fk);
      if (Object.keys(mp).length) ff.mp = mp;
      // Class tag (PF1 derives it from the name when empty; set it so formulas can rely on it)
      if (!sys.tag) {
        const words = item.name.normalize("NFD").replace(/[^a-zA-Z0-9\s]/g, "").trim().split(/\s+/);
        sys.tag = words.map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join("");
      }
      // FFd20 casters cast spontaneously from MP. Give PF1 a matching casting setup so adding
      // the class creates a spellbook; the module script turns on MP (spell points) for it.
      if (mp.progression && mp.progression !== "noncaster") {
        const scale = { fullCaster: "high", advFullCaster: "high", dimFullCaster: "high", pacman: "med", dimPacman: "med", halfCaster: "low" }[mp.progression] ?? "high";
        const ability = { int: "int", wis: "wis", cha: "cha", intAndWis: "int" }[mp.castingStat] ?? "int";
        const divine = /white mage|cleric|astrologian|holy knight|scholar|medic/i.test(item.name);
        sys.casting = { type: "spontaneous", progression: scale, ability, spells: divine ? "divine" : "arcane", cantrips: true, ...(sys.casting ?? {}) };
        // Upstream sometimes set only the type; fill the rest from the FFd20 MP settings
        sys.casting.progression ||= scale;
        sys.casting.ability ||= ability;
        sys.casting.spells ||= divine ? "divine" : "arcane";
        bump(report.movedFields, "casting added");
      }
      moveField(sys, "classSubType", ff, "classType");
      moveField(sys, "parentClass", ff, "parentClass");
      break;
    }
    case "equipment":
      moveField(sys, "materiaRarity", ff, "materiaRarity");
      moveField(sys, "slotted", ff, "materiaSlotted");
      if (sys.subType === "materia") {
        ff.materia = true;
        // keep the materia type (ability/spell/summon/...) and slot
        if (sys.equipmentSubtype) ff.materiaType = sys.equipmentSubtype;
        if (sys.slot) ff.materiaSlot = sys.slot;
      }
      break;
    case "spell":
      if (Array.isArray(sys.multischool)) moveField(sys, "multischool", ff, "multischool");
      else if (sys.multischool?.value) {
        ff.multischool = sys.multischool.value;
        delete sys.multischool;
      }
      else delete sys.multischool;
      // FFd20 used shortDescription as a summary; PF1 v12 would overwrite description.value with it.
      if (typeof sys.shortDescription === "string") {
        if (sys.shortDescription.trim()) {
          sys.description ??= {};
          sys.description.summary = sys.shortDescription;
          bump(report.movedFields, "shortDescription->summary");
        }
        delete sys.shortDescription;
      }
      moveField(sys, "srinfo", ff, "srInfo");
      // FFd20 spells cost MP equal to their spell level (PF1 defaults to 1 + level)
      sys.spellPoints ??= {};
      if (!sys.spellPoints.cost) sys.spellPoints.cost = "@sl";
      break;
  }

  // PF1 v12 replaced class associations with supplements. Its data model only parks
  // the old list until a full migration runs, so the sheet shows no links. Convert here.
  if (Array.isArray(sys.links?.classAssociations) && sys.links.classAssociations.length) {
    const supplements = sys.links.supplements ?? [];
    for (const link of sys.links.classAssociations) {
      const entry = { uuid: link.uuid ?? (link.id ? `Compendium.${link.id}` : undefined), level: link.level };
      if (link.name) entry.name = link.name;
      if (entry.uuid) supplements.push(entry);
    }
    supplements.sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
    sys.links.supplements = supplements;
    delete sys.links.classAssociations;
    bump(report.movedFields, "classAssociations->supplements");
  }

  // Class skills (any item type; v11 stored them as { key: true })
  if (Array.isArray(sys.classSkills)) {
    sys.classSkills = sys.classSkills.map((k) => (SKILL_MAP[k] ? (report.skillRenames++, SKILL_MAP[k]) : k));
  }
  else if (sys.classSkills && typeof sys.classSkills === "object") {
    for (const [old, neu] of Object.entries(SKILL_MAP)) {
      if (old in sys.classSkills) {
        sys.classSkills[neu] = sys.classSkills[old];
        delete sys.classSkills[old];
        report.skillRenames++;
      }
    }
  }

  // Changes
  for (const c of sys.changes ?? []) {
    if (Array.isArray(c)) continue;
    if (c.subTarget) c.subTarget = mapSkillTarget(c.subTarget);
    if (c.target) c.target = mapSkillTarget(c.target);
  }
  // Context notes
  for (const n of Object.values(sys.contextNotes ?? {})) {
    if (n?.subTarget) n.subTarget = mapSkillTarget(n.subTarget);
    if (n?.target) n.target = mapSkillTarget(n.target);
  }
  // Actions: damage types
  for (const a of sys.actions ?? []) {
    convertDamageParts(a.damage?.parts);
    convertDamageParts(a.damage?.critParts);
    convertDamageParts(a.damage?.nonCritParts);
    for (const ea of a.extraAttacks?.attacks ?? []) convertDamageParts(ea.damage?.parts);
  }

  if (Object.keys(ff).length) flags[FLAG] = { ...(flags[FLAG] ?? {}), ...ff };
  delete item._stats?.systemId;
  return item;
}

function convertActor(actor) {
  const sys = actor.system ?? {};
  const flags = (actor.flags ??= {});
  const ff = {};
  if (flags.ffd20) {
    ff.legacy = flags.ffd20;
    delete flags.ffd20;
  }
  if (sys.attributes?.mp) {
    ff.mp = sys.attributes.mp;
    delete sys.attributes.mp;
  }
  if (sys.skills) {
    for (const [old, neu] of Object.entries(SKILL_MAP)) {
      if (!(old in sys.skills)) continue;
      const data = sys.skills[old];
      delete sys.skills[old];
      // Knowledge (technology) becomes a subskill-like entry; others are plain custom skills.
      const key = neu.includes(".") ? neu.split(".").pop() : neu;
      sys.skills[key] = { ...data, custom: true };
      report.skillRenames++;
    }
  }
  for (const it of actor.items ?? []) convertItem(it);
  if (Object.keys(ff).length) flags[FLAG] = { ...(flags[FLAG] ?? {}), ...ff };
  return actor;
}

function convertMacro(m) {
  if (typeof m.command === "string") m.command = m.command.replace(/\bffd20\./g, "pf1.").replace(/game\.ffd20\b/g, "game.pf1");
  return m;
}

function convertDoc(doc, docType) {
  if (doc._key?.startsWith("!folders!")) return doc;
  report.docs++;
  if (docType === "Actor") convertActor(doc);
  else if (docType === "Item") convertItem(doc);
  else if (docType === "Macro") convertMacro(doc);
  deepStrings(doc, (s) => mapUuids(mapIconPath(s)));
  if (doc._stats) {
    doc._stats.systemId = "pf1";
    // Mark as coming from PF1 v11 data so PF1 v12 migration treats it as legacy
    doc._stats.systemVersion = "11.11";
  }
  return doc;
}

// ---------- main ----------
const moduleJson = JSON.parse(fs.readFileSync(path.join(srcDir, "..", "module.json"), "utf8"));
const packTypes = Object.fromEntries(moduleJson.packs.map((p) => [p.name, p.type]));

fs.mkdirSync(path.join(outDir, "packs-src"), { recursive: true });
for (const pack of fs.readdirSync(srcDir)) {
  const docType = packTypes[pack];
  if (!docType) {
    console.warn("skip (not in module.json):", pack);
    continue;
  }
  const out = path.join(outDir, "packs-src", pack);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(path.join(srcDir, pack))) {
    const doc = JSON.parse(fs.readFileSync(path.join(srcDir, pack, f), "utf8"));
    convertDoc(doc, docType);
    fs.writeFileSync(path.join(out, f), JSON.stringify(doc, null, 2) + "\n");
  }
}

// ---------- pass 2: fill missing class feature links from the class table ----------
const norm = (t) => String(t ?? "").replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ").replace(/\(.*?\)/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
function tableFeatures(html) {
  // Returns [{level, names[]}] from the class progression table (first table with a "Special" column)
  const tables = html.match(/<table[\s\S]*?<\/table>/gi) ?? [];
  for (const table of tables) {
    const rows = table.match(/<tr[\s\S]*?<\/tr>/gi) ?? [];
    let specialIdx = -1;
    const out = [];
    for (const row of rows) {
      const cells = (row.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/gi) ?? []).map((c) => c.replace(/<\/?t[dh][^>]*>/gi, ""));
      if (specialIdx < 0) {
        specialIdx = cells.findIndex((c) => /special/i.test(c.replace(/<[^>]+>/g, "")));
        continue;
      }
      const level = parseInt(cells[0]?.replace(/<[^>]+>/g, ""), 10);
      if (!level || !cells[specialIdx]) continue;
      const names = cells[specialIdx].replace(/<[^>]+>/g, "").split(/,|;/).map((x) => x.trim()).filter(Boolean);
      out.push({ level, names });
    }
    if (specialIdx >= 0 && out.length) return out;
  }
  return [];
}
const autoLinked = {};
for (const pack of fs.readdirSync(path.join(outDir, "packs-src"))) {
  if (!pack.includes("class-pack")) continue;
  const dir = path.join(outDir, "packs-src", pack);
  const docs = fs.readdirSync(dir).map((f) => ({ f, d: JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) }));
  const features = new Map();
  for (const { d } of docs) {
    if (d.type && d.type !== "class" && !d._key?.startsWith("!folders!")) features.set(norm(d.name), d);
  }
  for (const { f, d } of docs) {
    if (d.type !== "class") continue;
    const sys = d.system;
    sys.links ??= {};
    const supplements = (sys.links.supplements ??= []);
    const linked = new Set(supplements.map((x) => x.uuid?.split(".").pop()));
    const linkedNames = new Set(supplements.map((x) => norm(x.name)));
    let added = 0;
    for (const { level, names } of tableFeatures(sys.description?.value ?? "")) {
      for (const name of names) {
        const feat = features.get(norm(name));
        if (!feat || linked.has(feat._id) || linkedNames.has(norm(feat.name))) continue;
        supplements.push({ uuid: `Compendium.${MODULE_ID}.${pack}.Item.${feat._id}`, level, name: feat.name });
        linked.add(feat._id);
        linkedNames.add(norm(feat.name));
        added++;
      }
    }
    if (added) {
      supplements.sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
      autoLinked[d.name] = added;
      fs.writeFileSync(path.join(dir, f), JSON.stringify(d, null, 2) + "\n");
    }
  }
}
console.log("auto-linked class features:", JSON.stringify(autoLinked));

// Copy FFd20 system icons that PF1 lacks
for (const rel of report.iconsCopied) {
  const dst = path.join(outDir, "assets", "ffd20-system", rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(path.join(ffd20SysDir, rel), dst);
}

console.log(
  JSON.stringify(
    {
      docs: report.docs,
      iconsCopied: report.iconsCopied.size,
      iconsToPf1: report.iconsToPf1.size,
      iconsMissing: [...report.iconsMissing],
      iconsRepaired: report.iconsRepaired.size,
      movedFields: report.movedFields,
      skillRenames: report.skillRenames,
      damageTypes: report.damageTypes,
    },
    null,
    1,
  ),
);
