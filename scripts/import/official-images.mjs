/**
 * Imagens dos itens oficiais: usa os ícones que já vêm no Foundry (pasta icons/). Cada item tem uma lista de candidatos, do que
 * mais combina ao menos; vale o primeiro que existir nesta instalação. Item sem candidato que combine fica com a imagem padrão.
 * Itens que já trazem imagem_url no grimório não são mexidos.
 */
const key = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const SWORD = ["icons/weapons/swords/sword-broad-steel.webp", "icons/weapons/swords/sword-guard-steel-green.webp"];
const GUN = ["icons/weapons/guns/gun-pistol-flintlock-white.webp", "icons/weapons/guns/gun-pistol-flintlock-metal.webp", "icons/weapons/guns/gun-pistol-black.webp"];
const RIFLE = ["icons/weapons/guns/gun-musket-brown.webp", "icons/weapons/guns/gun-rifle-brown.webp", "icons/weapons/guns/rifle-brown.webp"];
const BULLET = ["icons/weapons/ammunition/bullets-cartridge-shell-gray.webp", "icons/weapons/ammunition/shot-round-black.webp", "icons/weapons/ammunition/bullet-gray.webp"];
const BAG = ["icons/containers/bags/pack-leather-white-tan.webp", "icons/containers/bags/pack-simple-leather-brown.webp", "icons/containers/bags/pack-engraved-leather-tan.webp"];
const POUCH = ["icons/containers/bags/pouch-simple-leather-brown.webp", "icons/containers/bags/pouch-leather-brown.webp", "icons/containers/bags/sack-simple-leather-brown.webp"];
const HEAL = ["icons/magic/life/cross-yellow-green.webp", "icons/magic/life/heart-cross-green.webp", "icons/magic/life/cross-embers-glow-yellow-purple.webp"];

/** nome (sem acento, com hífens) → candidatos de imagem. */
export const OFFICIAL_IMAGES = {
  // Equipamentos
  "arma-curta": ["icons/weapons/daggers/dagger-straight-green.webp", "icons/weapons/daggers/dagger-simple-brown.webp", "icons/weapons/daggers/dagger-curved-purple.webp"],
  "arma-media": SWORD, "arma-grande": ["icons/weapons/swords/greatsword-crossguard-steel.webp", "icons/weapons/swords/greatsword-guard-steel.webp", "icons/weapons/swords/greatsword-crossguard-flamberge.webp"],
  "arma-de-arremesso": ["icons/weapons/thrown/dagger-ringed-teal.webp", "icons/weapons/thrown/dagger-ringed-red.webp", "icons/weapons/polearms/spear-simple-brown.webp"],
  "arma-de-fogo-curta": GUN, "arma-de-fogo-media": RIFLE, "arma-de-fogo-de-precisao": ["icons/weapons/guns/gun-rifle-scoped.webp", ...RIFLE],
  "catalizador": ["icons/weapons/staves/staff-orb-red.webp", "icons/weapons/staves/staff-orb-purple.webp", "icons/weapons/wands/wand-gem-violet.webp"],
  "disparo-manual": ["icons/weapons/bows/shortbow-recurve.webp", "icons/weapons/bows/longbow-leather-green.webp"],
  "disparo-mecanico": ["icons/weapons/crossbows/crossbow-simple-brown.webp", "icons/weapons/crossbows/crossbow-simple-black.webp"],
  "flechas-virotes": ["icons/weapons/ammunition/arrows-flight-white.webp", "icons/weapons/ammunition/arrows-flight-groupd-blue.webp", "icons/weapons/ammunition/arrow-broadhead-glowing-orange.webp"],
  "aljava": ["icons/weapons/ammunition/arrows-flight-quiver-brown.webp", "icons/containers/ammunition/arrows-quiver-brown.webp", "icons/weapons/ammunition/quiver-brown.webp"],
  "municao-308": BULLET, "municao-45": BULLET, "municao-50": BULLET, "municao-9mm": BULLET, "bandoleira-de-municao": ["icons/containers/ammunition/bandolier-leather-brown.webp", ...BULLET],
  "armadura-leve": ["icons/equipment/chest/breastplate-leather-brown.webp", "icons/equipment/chest/shirt-simple-leather-brown.webp", "icons/equipment/chest/vest-leather-brown.webp"],
  "armadura-media": ["icons/equipment/chest/breastplate-scale-leather.webp", "icons/equipment/chest/breastplate-banded-steel-gold.webp", "icons/equipment/chest/breastplate-layered-leather-brown.webp"],
  "armadura-pesada": ["icons/equipment/chest/breastplate-cuirass-steel-grey.webp", "icons/equipment/chest/breastplate-layered-steel.webp", "icons/equipment/chest/breastplate-metal-scaled-grey.webp"],
  "escudo-pequeno": ["icons/equipment/shield/buckler-wooden-boss-brown.webp", "icons/equipment/shield/buckler-wooden-boss-green.webp", "icons/equipment/shield/buckler-iron-boss-brown.webp"],
  "escudo-medio": ["icons/equipment/shield/heater-steel-boss-green.webp", "icons/equipment/shield/heater-steel-boss-brown.webp", "icons/equipment/shield/round-wooden-boss-brown.webp"],
  "escudo-grande": ["icons/equipment/shield/kite-wooden-oak-glow.webp", "icons/equipment/shield/kite-steel-brown.webp", "icons/equipment/shield/tower-steel-grey.webp"],
  "mochila-pequena": BAG, "mochila-media": BAG, "mochila-grande": BAG, "alforje": POUCH, "bolsa-de-cinto": POUCH, "bolsa-transversal": POUCH, "saco-de-carga": ["icons/containers/bags/sack-simple-leather-brown.webp", ...POUCH],
  "bau-de-viagem": ["icons/containers/chest/chest-simple-brown.webp", "icons/containers/chest/chest-wooden-brown.webp"],
  "dinheiro": ["icons/commodities/currency/coins-assorted-mix-copper-silver-gold.webp", "icons/commodities/currency/coins-plain-stack-gold-yellow.webp"],
  "bandagens": ["icons/sundries/misc/bandage-roll-white.webp", "icons/commodities/cloth/bandage-white.webp", "icons/sundries/misc/bandage-wrap-white.webp"],
  "equipamento-medico": ["icons/containers/kits/first-aid-kit-white-red.webp", "icons/tools/laboratory/bag-medical-red.webp", ...HEAL],
  "kit-cirurgico": ["icons/tools/hand/scalpel-steel.webp", "icons/containers/kits/toolkit-leather-brown.webp"],
  "ervas-medicinais": ["icons/consumables/plants/herb-bundle-green.webp", "icons/commodities/flowers/herb-bundle-green.webp", "icons/consumables/plants/leaf-green.webp"],
  "kit-de-herbalismo": ["icons/consumables/plants/herb-bundle-green.webp", "icons/tools/hand/mortar-pestle-stone.webp", "icons/containers/kits/herbalism-kit.webp"],
  "kit-de-ferraria": ["icons/tools/smithing/anvil.webp", "icons/tools/smithing/hammer-sledge-steel-grey.webp"],
  "kit-de-carpintaria": ["icons/tools/hand/saw-steel-grey.webp", "icons/tools/hand/hammer-wooden-brown.webp"],
  "kit-de-costura": ["icons/tools/sewing/needle-thread-steel.webp", "icons/tools/fabric/spool-thread-red.webp"],
  "maleta-de-ferramentas": ["icons/containers/kits/toolkit-leather-brown.webp", "icons/containers/chest/chest-simple-brown.webp"],
  "carvao": ["icons/commodities/stone/ore-chunk-black.webp", "icons/commodities/stone/rock-chunk-black.webp"],
  "pedra-energizada": ["icons/commodities/gems/gem-rough-cushion-blue.webp", "icons/commodities/gems/gem-faceted-radiant-blue.webp"],
  "galho-energizado": ["icons/magic/nature/root-vine-entwined-thorns.webp", "icons/weapons/staves/staff-simple-wood.webp"],
  // Talentos
  "remendar": HEAL, "sutura": HEAL, "cirurgia-relampago": HEAL, "cicatrizacao-leve": HEAL, "reanimar": HEAL, "curativo-reforcado": HEAL, "estancar-sangramento": HEAL, "cura-devota": HEAL, "alivio-de-sintomas": HEAL,
  "dano-furtivo": ["icons/skills/melee/strike-dagger-blood-red.webp", "icons/weapons/daggers/dagger-straight-green.webp"],
  "furtividade-assassina": ["icons/magic/perception/shadow-stealth-eyes-purple.webp", "icons/magic/perception/silhouette-stealth-shadow.webp"], "sombra-fugidia": ["icons/magic/perception/shadow-stealth-eyes-purple.webp", "icons/magic/perception/silhouette-stealth-shadow.webp"],
  "esquiva": ["icons/skills/movement/feet-winged-boots-brown.webp", "icons/skills/movement/arrow-upward-yellow.webp"], "manobra-evasiva": ["icons/skills/movement/feet-winged-boots-brown.webp"], "danca-de-evasao": ["icons/skills/movement/feet-winged-boots-brown.webp"],
  "armadilha-improvisada": ["icons/environment/traps/bear-trap-steel.webp", "icons/tools/hand/trap-steel.webp"],
  "arremesso": ["icons/weapons/thrown/dagger-ringed-teal.webp", "icons/weapons/thrown/bolas-grey.webp"],
  "proteger-aliado": ["icons/equipment/shield/heater-steel-boss-green.webp"],
  "recarga-rapida": [...BULLET], "segunda-bala": [...BULLET], "ajuste-de-mira": ["icons/weapons/guns/gun-rifle-scoped.webp", "icons/skills/targeting/crosshair-pointed-orange.webp"],
  "mira-magica": ["icons/skills/targeting/crosshair-pointed-orange.webp", "icons/magic/symbols/rune-sigil-black-pink.webp"],
  "investida-montada": ["icons/environment/creatures/horse-brown.webp", "icons/environment/people/cavalry-mounted.webp"],
  "calma-animal": ["icons/environment/creatures/horse-brown.webp", "icons/magic/nature/wolf-paw-glow-green.webp"], "veterinaria-de-campo": HEAL,
  "palavra-sagrada": ["icons/magic/holy/prayer-hands-glowing-yellow.webp", "icons/magic/holy/yin-yang-balance-symbol.webp"], "aura-de-fe": ["icons/magic/holy/prayer-hands-glowing-yellow.webp"],
  "mestre-arcano": ["icons/magic/symbols/rune-sigil-black-pink.webp", "icons/sundries/books/book-embossed-bound-red.webp"], "fluxo-arcano": ["icons/magic/symbols/rune-sigil-black-pink.webp"],
  "caminho-arcano": ["icons/magic/symbols/rune-sigil-black-pink.webp"], "fundamentos-da-magia": ["icons/sundries/books/book-embossed-bound-red.webp", "icons/sundries/books/book-clasp-brown.webp"]
};

const exists = new Map();
async function srcExists(path) {
  if (exists.has(path)) return exists.get(path);
  let ok = false;
  try {
    if (typeof foundry?.utils?.srcExists === "function") ok = await foundry.utils.srcExists(path);
    else ok = (await fetch(path, { method: "HEAD" })).ok;
  } catch { ok = false; }
  exists.set(path, ok);
  return ok;
}

/** Primeira imagem que existe para o nome (ou null). */
export async function imageFor(name, check = srcExists) {
  const id = key(name);
  // variantes («Arma De Fogo Curta (pré-definição 2)») usam a imagem da arma-base
  const base = OFFICIAL_IMAGES[id] ? id : Object.keys(OFFICIAL_IMAGES).filter(entry => id.startsWith(`${entry}-`)).sort((a, b) => b.length - a.length)[0];
  for (const path of OFFICIAL_IMAGES[base] ?? []) if (await check(path)) return path;
  return null;
}

/** Preenche `imagem_url` dos registros (talentos, magias e equipamentos) que ainda não têm. Retorna quantas imagens aplicou. */
export async function applyOfficialImages(payload, { check = srcExists, kinds = ["equipamentos", "talentos"] } = {}) {
  let applied = 0;
  for (const kind of kinds) for (const record of payload?.[kind] ?? []) {
    if (record.imagem_url) continue;
    const image = await imageFor(record.nome, check);
    if (image) { record.imagem_url = image; applied += 1; }
  }
  return applied;
}
