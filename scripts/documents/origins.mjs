/**
 * Raças, classes e subclasses: catálogo embutido + compêndios do mundo editáveis pelo mestre.
 */
import { ZERO_ID, ORIGIN_CATALOG, ASPECT_MAX_KEYS, DEFAULT_ASPECT_MAX } from "../data/zero-data.mjs";
import { RACE_DETAILS } from "../data/races.mjs";
import { clone, n, slug } from "../util.mjs";
import { CompendiumClass, ItemBase } from "../compat.mjs";

let originCatalog = clone(ORIGIN_CATALOG);
export const ORIGIN_PACK_NAMES = { races: "zero-races", classes: "zero-classes", subclasses: "zero-subclasses" };
const LABELS = { races: "Raças", classes: "Classes", subclasses: "Subclasses" };
const OWNERSHIP = { PLAYER: "OBSERVER", TRUSTED: "OBSERVER", ASSISTANT: "OBSERVER", GAMEMASTER: "OWNER" };

export function findOriginPack(kind) {
  const name = ORIGIN_PACK_NAMES[kind];
  if (!name) return null;
  return game.packs.get(`world.${name}`) ?? [...game.packs].find(pack => pack.collection.endsWith(`.${name}`)) ?? null;
}

export async function getOriginOptions(kind) {
  const pack = findOriginPack(kind);
  if (pack) {
    const documents = await pack.getDocuments();
    const options = documents.map(item => {
      const builtIn = ORIGIN_CATALOG[kind]?.find(entry => entry.id === item.system.originId);
      // Subclasses de mundos antigos não têm valor gravado: usa o do catálogo embutido.
      const value = kind === "subclasses" && !(n(item.system.value) > 0) ? n(builtIn?.value) : n(item.system.value);
      const option = { id: item.system.originId, name: item.name, value, classId: item.system.classId ?? "", description: item.system.description ?? "" };
      if (kind === "races") option.aspectMax = Object.fromEntries(ASPECT_MAX_KEYS.map(key => [key, n(item.system.aspectMax?.[key], DEFAULT_ASPECT_MAX)]));
      return option;
    }).filter(item => item.id);
    if (options.length) originCatalog[kind] = options;
    return options;
  }
  return clone(originCatalog[kind] ?? []);
}

export const originList = kind => originCatalog[kind] ?? [];
export const catalogOrigin = (kind, id) => originCatalog[kind]?.find(entry => entry.id === id) ?? originCatalog[kind]?.[0];

export function normalizeOriginId(kind, value) {
  const match = (originCatalog[kind] ?? []).find(entry => slug(entry.id) === slug(value) || slug(entry.name) === slug(value));
  return match?.id ?? originCatalog[kind]?.[0]?.id ?? "";
}

function originItemData(kind, entry) {
  const description = kind === "races" ? (RACE_DETAILS[entry.id]?.html ?? `<p>${entry.description}</p>`) : `<p>${entry.description}</p>`;
  return {
    name: entry.name, type: kind === "races" ? "race" : kind === "classes" ? "class" : "subclass", img: "icons/svg/book.svg",
    system: {
      originId: entry.id, ...(entry.value === undefined ? {} : { value: entry.value }), ...(kind === "races" && entry.aspectMax ? { aspectMax: clone(entry.aspectMax) } : {}),
      ...(entry.classId ? { classId: entry.classId } : {}), description
    }
  };
}

export async function ensureWorldPack({ name, label, type = "Item" }) {
  let pack = game.packs.get(`world.${name}`) ?? [...game.packs].find(entry => entry.collection.endsWith(`.${name}`));
  if (!pack) pack = await CompendiumClass().createCompendium({ label, name, type });
  if (pack.documentName !== type) throw new Error(`O compêndio ${pack.collection} existe, mas não é de ${type}.`);
  return pack;
}

export async function ensureOriginCompendia() {
  if (!game.user?.isGM) return;
  for (const kind of Object.keys(ORIGIN_PACK_NAMES)) {
    const pack = await ensureWorldPack({ name: ORIGIN_PACK_NAMES[kind], label: `Zero | ${LABELS[kind]}` });
    try { await pack.configure({ ownership: OWNERSHIP }); } catch (error) { console.warn("Zero | Não foi possível ajustar as permissões do compêndio.", error); }
    const documents = await pack.getDocuments();
    const present = new Set(documents.map(entry => entry.system?.originId).filter(Boolean));
    const missing = (ORIGIN_CATALOG[kind] ?? []).filter(entry => !present.has(entry.id)).map(entry => originItemData(kind, entry));
    if (missing.length) await ItemBase().createDocuments(missing, { pack: pack.collection });
    if (kind === "subclasses") {
      for (const doc of documents) {
        const builtIn = ORIGIN_CATALOG.subclasses.find(entry => entry.id === doc.system?.originId);
        if (builtIn && !(n(doc.system.value) > 0)) await doc.update({ "system.value": builtIn.value });
      }
    }
    await getOriginOptions(kind);
  }
}
