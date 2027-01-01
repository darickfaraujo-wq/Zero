/**
 * Itens oficiais do sistema: o que o grimório não informa (tamanho/slots, peso por uso, consumíveis, recargas, contêineres,
 * marcas) é acrescentado aqui, por nome, para os itens já virem com as funções funcionando. Lógica pura.
 */
import { n, slug } from "../util.mjs";
import { newActivity, newDamagePart, newEffect } from "../data/activities.mjs";
import { damageTypeId } from "../data/damage-types.mjs";
import { parseDamage } from "../rules/items.mjs";
import { applyOfficialAnimation } from "./official-animations.mjs";

const text = value => typeof value === "string" ? value.trim() : value == null ? "" : String(value).trim();
const pack = (...list) => Object.fromEntries(list.map((activity, index) => [activity.id, { ...activity, sort: index }]));

/* ------------------------------------------------------------------ */
/* Equipamentos: tamanho (slots) conforme a tabela oficial             */
/* ------------------------------------------------------------------ */

export const OFFICIAL_SIZES = {
  "arma-curta": "P", "arma-media": "G", "arma-grande": "GG", "arma-de-arremesso": "M", "disparo-manual": "GG", "disparo-mecanico": "G",
  "arma-de-fogo-curta": "P", "arma-de-fogo-media": "M", "arma-de-fogo-de-precisao": "G", "armadura-leve": "G", "armadura-media": "GG", "armadura-pesada": "E",
  "escudo-pequeno": "P", "escudo-medio": "M", "escudo-grande": "G", "catalizador": "M", "municao-45": "P", "municao-9mm": "P", "municao-50": "P", "municao-308": "P",
  "flechas-virotes": "M", "bandagens": "P", "ervas-medicinais": "P", "equipamento-medico": "M", "kit-cirurgico": "M", "kit-antiveneno": "P", "galho-energizado": "P",
  "pedra-energizada": "P", "emaranhado-de-fios": "P", "carvao": "P", "frascos-de-veneno": "P", "material-vegetal": "P", "instrumento-de-marcacao": "P",
  "kit-de-carpintaria": "M", "kit-de-costura": "P", "kit-de-ferraria": "G", "kit-de-eletronica": "M", "kit-de-mecanica": "M", "kit-de-herbalismo": "M",
  "kit-de-disfarce": "M", "kit-de-sobrevivencia": "M"
};

/** Itens vendidos em lotes: quantas unidades/usos o lote tem (o peso do grimório é o do lote inteiro). */
export const OFFICIAL_USES = {
  "arma-de-arremesso": 15, "municao-45": 30, "municao-9mm": 30, "municao-50": 20, "municao-308": 20, "flechas-virotes": 15, "bandagens": 10, "ervas-medicinais": 5,
  "kit-antiveneno": 3, "galho-energizado": 10, "pedra-energizada": 10, "emaranhado-de-fios": 10, "carvao": 20, "frascos-de-veneno": 10, "material-vegetal": 10,
  "instrumento-de-marcacao": 10
};

/** Especialização de Acerto Armado de cada arma (o ataque soma só o nível dela). */
export const WEAPON_SPECS = {
  "arma-curta": "Arma Curta", "arma-media": "Arma Média", "arma-grande": "Arma Grande", "arma-de-arremesso": "Arma de Arremesso",
  "disparo-manual": "Disparo Manual", "disparo-mecanico": "Disparo Mecânico", "arma-de-fogo-curta": "Arma de Fogo Curta",
  "arma-de-fogo-media": "Arma de Fogo Média", "arma-de-fogo-de-precisao": "Arma de Fogo de Precisão", "catalizador": "Catalizador"
};

/** Itens ligados a uma dura-mater: usar o item pergunta se também faz o teste dela, e o teste pergunta se usa o item. */
export const LINKED_DURAS = {
  "kit-de-carpintaria": "carpintaria", "kit-de-costura": "costura", "kit-de-disfarce": "disfarce", "kit-de-eletronica": "eletronica", "kit-de-ferraria": "ferraria",
  "kit-de-herbalismo": "herbalismo", "kit-de-mecanica": "mecanica", "kit-de-sobrevivencia": "sobrevivencia", "kit-cirurgico": "cirurgia",
  "equipamento-medico": "primeiros_socorros", "bandagens": "primeiros_socorros", "ervas-medicinais": "primeiros_socorros"
};

/** Armaduras: redução fixa de dano, teto de Destreza na CA e durabilidade. */
export const OFFICIAL_ARMOR = {
  "armadura-leve": { reduction: 1, dexMax: 0, durability: 10 },
  "armadura-media": { reduction: 2, dexMax: 3, durability: 30 },
  "armadura-pesada": { reduction: 3, dexMax: 0, durability: 100 }
};

/** Escudos: reação que reduz o próximo dano (acumulável com o talento Defesa). */
export const OFFICIAL_SHIELDS = { "escudo-pequeno": 1, "escudo-medio": 2, "escudo-grande": 3 };

/** Contêineres oficiais: tamanho, peso vazio (kg), capacidade (kg), slots e custo em pontos. */
export const OFFICIAL_CONTAINERS = [
  ["Bolsa de Cinto", "P", 0.3, 4, 3, 3], ["Bolsa Transversal", "M", 0.8, 10, 6, 6], ["Mochila Pequena", "M", 1.0, 15, 8, 8],
  ["Mochila Média", "G", 1.8, 25, 12, 12], ["Mochila Grande", "GG", 2.8, 40, 18, 18], ["Maleta de Ferramentas", "M", 3.0, 15, 6, 10],
  ["Saco de Carga", "G", 0.8, 30, 10, 5], ["Alforje", "G", 4.0, 35, 16, 15], ["Baú de Viagem", "GG", 15.0, 60, 24, 25],
  ["Aljava", "M", 0.5, 2, 4, 4], ["Bandoleira de Munição", "M", 0.6, 4, 6, 5]
];

const SIZE_NAMES = { P: "Pequeno", M: "Médio", G: "Grande", GG: "Muito grande", E: "Enorme" };
const SIZE_BY_SLOTS = { 1: "P", 2: "M", 3: "G", 4: "GG", 5: "E" };
const SIZE_BY_NAME = { pequeno: "P", medio: "M", grande: "G", "muito grande": "GG", enorme: "E" };
const plain = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Restrições e tempo de saque de cada contêiner (a descrição do grimório é a fonte; aqui só o que o sistema automatiza). */
export const CONTAINER_RULES = {
  "aljava": { accepts: "Flechas/Virotes" },
  "bandoleira-de-municao": { accepts: ".45, 9mm, .50, .308" }
};

/** "Os itens podem ser sacados como ação livre" / "ação rápida" / "exige uma ação". */
export function retrievalOf(description) {
  const textValue = plain(description);
  if (/acao livre/.test(textValue)) return "free";
  if (/acao rapida/.test(textValue)) return "bonus";
  if (/exige uma acao/.test(textValue)) return "action";
  return "";
}

/* ------------------------------------------------------------------ */
/* Armas de fogo (pré-definições) e à distância                        */
/* ------------------------------------------------------------------ */

const FIREARMS = {
  // [dano, pente, tiros por ação, munição (etiqueta), recarga por balas]
  // `loose`: aceita recarga por 3 balas / 1 bala além do pente (só a Curta, conforme a descrição)
  "arma-de-fogo-curta": { variants: [["1d6", 10, 3, ".45"], ["1d8", 6, 2, ".45"], ["1d12", 4, 1, ".50"]], name: "Arma de Fogo Curta", loose: true },
  "arma-de-fogo-media": { variants: [["1d6", 30, 6, ".45"], ["1d8", 50, 6, "9mm"]], name: "Arma de Fogo Média", loose: false },
  "arma-de-fogo-de-precisao": { variants: [["2d8", 20, 1, ".308"]], name: "Arma de Fogo de Precisão", loose: false }
};

const piercing = (formula, note = "") => ({ applies: "both", parts: { p0: newDamagePart(formula, damageTypeId("perfurante"), note) } });

function firearmActivities(spec, loose = false, acerto = "") {
  const [damage, clip, shots, ammo] = spec;
  const list = [
    newActivity("attack", { id: "disparo", name: "Disparo", activation: "action", damage: piercing(damage), attack: { skill: "acerto_armado", spec: acerto, attribute: "destreza", bonus: 0, melee: false }, consumable: { enabled: true, value: clip, max: clip, amount: 1, prompt: false, reloadItem: "" } })
  ];
  if (shots > 1) list.push(newActivity("multiattack", { id: "rajada", name: `Rajada (${shots} tiros)`, activation: "action", multi: { first: "disparo", firstCount: shots, second: "", secondCount: 1 } }));
  list.push(newActivity("reload", { id: "recarregar-pente", name: "Recarregar pente", activation: "action", reload: { itemId: "", activityId: "disparo", amount: clip, full: true, sourceItem: ammo } }));
  if (loose && clip > 3) {
    list.push(newActivity("reload", { id: "recarregar-3", name: "Recarregar 3 balas", activation: "action", reload: { itemId: "", activityId: "disparo", amount: 3, full: false, sourceItem: ammo } }));
    list.push(newActivity("reload", { id: "recarregar-1", name: "Recarregar 1 bala", activation: "bonus", reload: { itemId: "", activityId: "disparo", amount: 1, full: false, sourceItem: ammo } }));
  }
  return pack(...list);
}

/* ------------------------------------------------------------------ */
/* Aplicação nos registros normalizados                                */
/* ------------------------------------------------------------------ */

const usarActivity = (name, value, extra = {}) => newActivity("utility", {
  id: "usar", name, activation: "", target: { type: "self", count: 1 }, consumable: { enabled: true, value, max: value, amount: 1, prompt: false, reloadItem: "" }, ...extra
});

function ammoKeyOf(record) {
  const tags = (Array.isArray(record.tags) ? record.tags : []).map(text);
  return tags.find(tag => /^\.?\d/.test(tag)) ?? "";
}

/** Acrescenta ao item normalizado do grimório (equipamento) tudo o que o sistema automatiza. */
export function enhanceEquipment(record, item) {
  const id = slugName(record.nome);
  const system = item.system;
  // tamanho: os slots do grimório (campo `slots_ocupados`) mandam; o texto "tamanho" do grimório às vezes está desatualizado
  const extra = record.campos_extras ?? {};
  const sizeCode = SIZE_BY_SLOTS[n(extra.slots_ocupados)] ?? OFFICIAL_SIZES[id] ?? extra.__size ?? SIZE_BY_NAME[plain(record.tamanho)];
  if (sizeCode) { system.sizeCode = sizeCode; system.size = SIZE_NAMES[sizeCode]; }
  if (Number.isFinite(Number(extra.valor_medio)) && Number(extra.valor_medio) > 0) system.price = `R$ ${Number(extra.valor_medio).toLocaleString("pt-BR")}`;
  const weight = Number(record.campos_extras?.peso);
  if (Number.isFinite(weight) && weight >= 0) system.weight = weight;
  if (extra.peso_maximo !== undefined || extra.slots_itens !== undefined || (record.tags ?? []).some(tag => slug(tag) === "conteiner")) {
    const rule = CONTAINER_RULES[id] ?? {};
    system.container = { enabled: true, capacityKg: n(extra.peso_maximo), slots: n(extra.slots_itens), accepts: rule.accepts ?? "", retrieval: retrievalOf(record.descricao) };
  }

  const uses = OFFICIAL_USES[id];
  const activities = { ...system.activities };
  if (uses) {
    system.boxed = false;
    system.weightActivity = id === "arma-de-arremesso" ? "arremessar" : "usar";
    if (id === "arma-de-arremesso") {
      const throwAttack = newActivity("attack", {
        id: "arremessar", name: "Arremessar", activation: "action", attack: { skill: "acerto_armado", spec: "", attribute: "destreza", bonus: 0, melee: false },
        damage: activities.ataque?.damage ?? { applies: "both", parts: {} }, consumable: { enabled: true, value: uses, max: uses, amount: 1, prompt: false, reloadItem: "" }
      });
      delete activities.ataque;
      activities.arremessar = throwAttack;
    } else if (system.category === "Munição" || slugName(system.category) === "municao" || (record.tags ?? []).some(tag => slug(tag) === "municao")) {
      activities.usar = usarActivity("Usar munição", uses);
      system.tags = [...new Set([...(system.tags ?? []), ammoKeyOf(record)].filter(Boolean))];
    } else if (id === "instrumento-de-marcacao") {
      activities.usar = usarActivity("Marcar", uses);
    } else {
      activities.usar = usarActivity("Usar", uses);
    }
  }

  if (id === "dinheiro") {
    // cada compra equivale a R$ 100; gastar pergunta quanto
    system.weightActivity = "gastar"; system.boxed = false;
    activities.gastar = newActivity("utility", { id: "gastar", name: "Gastar", activation: "", target: { type: "self", count: 1 }, consumable: { enabled: true, value: 100, max: 100, amount: 1, prompt: true, reloadItem: "" } });
  }

  if (LINKED_DURAS[id]) {
    system.linkedDura = LINKED_DURAS[id];
    if (!Object.keys(activities).length) activities.usar = newActivity("utility", { id: "usar", name: "Usar", activation: "", target: { type: "self", count: 1 } }); // ferramenta reutilizável
  }

  const armor = OFFICIAL_ARMOR[id];
  if (armor) Object.assign(system, { damageReduction: armor.reduction, armorDexMax: armor.dexMax, durability: armor.durability, durabilityMax: armor.durability });
  if (OFFICIAL_SHIELDS[id]) {
    const reduction = OFFICIAL_SHIELDS[id];
    activities.aparar = newActivity("effect", {
      id: "aparar", name: "Aparar com o escudo", activation: "reaction", target: { type: "self", count: 1 },
      effects: { e0: { ...newEffect("guard"), amount: String(reduction), mode: "increase" } }
    });
  }

  // armas corpo a corpo: o campo "Corpo a corpo" liga as condições (Paralisado, Inconsciente, Caído)
  if (activities.ataque && /corpo/i.test(text(record.alcance))) activities.ataque = { ...activities.ataque, attack: { ...activities.ataque.attack, melee: true } };
  if (item.type === "weapon" && ["disparo-manual", "disparo-mecanico"].includes(id)) {
    const damage = parseDamage(record.dano);
    const hit = activities.ataque ?? { damage: { applies: "both", parts: damage.formula ? { p0: newDamagePart(damage.formula, damageTypeId(damage.type), "") } : {} }, attack: { skill: "acerto_armado", attribute: "destreza", bonus: 0 } };
    delete activities.ataque;
    activities.disparo = newActivity("attack", { ...hit, id: "disparo", name: "Disparo", activation: id === "disparo-manual" ? "action" : "action", consumable: { enabled: true, value: 1, max: 1, amount: 1, prompt: false, reloadItem: "" } });
    activities.recarregar = newActivity("reload", { id: "recarregar", name: "Recarregar", activation: id === "disparo-manual" ? "bonus" : "action", reload: { itemId: "", activityId: "disparo", amount: 1, full: true, sourceItem: "Flechas/Virotes" } });
  }
  if (FIREARMS[id]) {
    const first = FIREARMS[id].variants[0];
    Object.assign(activities, firearmActivities(first, FIREARMS[id].loose, WEAPON_SPECS[id]));
    delete activities.ataque;
    system.ammo = first[3]; system.magazine = true; // armas de fogo aceitam pentes
  }
  const weaponSpec = WEAPON_SPECS[id];
  if (weaponSpec) for (const [key, activity] of Object.entries(activities)) if (activity.type === "attack" && !activity.attack?.spec) activities[key] = { ...activity, attack: { ...activity.attack, spec: weaponSpec } };
  system.activities = activities;
  if (isRecordLike(system.extra)) system.extra = Object.fromEntries(Object.entries(system.extra).filter(([key]) => !["__variant", "__size", "__loose", "__spec", "slots_ocupados", "peso_maximo", "slots_itens", "valor_medio"].includes(key))); // campos internos não aparecem na ficha (cópia: o registro original continua intacto)
  return item;
}

const isRecordLike = value => value !== null && typeof value === "object" && !Array.isArray(value);

const slugName = value => {
  // "Arma De Fogo De Precisão" → "arma-de-fogo-de-precisao" (mesma chave das tabelas acima)
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
};

/** Registros extras (variantes das armas de fogo) no formato do grimório. */
export function firearmVariantRecords(baseRecords) {
  const out = [];
  for (const record of baseRecords) {
    const id = slugName(record.nome), spec = FIREARMS[id];
    if (!spec) continue;
    spec.variants.slice(1).forEach((variant, index) => {
      const [damage, clip, shots, ammo] = variant;
      out.push({ ...record, id: `${record.id}-def${index + 2}`, nome: `${spec.name} (pré-definição ${index + 2})`, dano: damage, municao: ammo, campos_extras: { ...record.campos_extras, __variant: variant, __loose: spec.loose, __size: OFFICIAL_SIZES[id], __spec: WEAPON_SPECS[id] },
        descricao: `${record.descricao}\n\nPré-definição ${index + 2}: ${damage}, pente de ${clip}, ${shots} tiro(s) por ação, munição ${ammo}.` });
    });
  }
  return out;
}

/** Aplica a pré-definição escolhida (variantes) sobre o item já ajustado. */
export function applyFirearmVariant(record, item) {
  const variant = record.campos_extras?.__variant;
  if (!variant) return item;
  item.system.activities = firearmActivities(variant, Boolean(record.campos_extras?.__loose), record.campos_extras?.__spec ?? "");
  item.system.ammo = variant[3]; item.system.magazine = true;
  return item;
}

/* ------------------------------------------------------------------ */
/* Magias                                                              */
/* ------------------------------------------------------------------ */

const ACTIVATION = { "ação": "action", "acao": "action", "ação rápida": "bonus", "acao rapida": "bonus", "reação": "reaction", "reacao": "reaction" };
export const activationOf = value => ACTIVATION[text(value).toLowerCase()] ?? "";

const castAttr = { skill: "precisao_magica", spec: "", attribute: "item", bonus: 0, melee: false };
const spellDamage = (formula, note = "") => ({ applies: "both", parts: formula ? { p0: newDamagePart(formula, "", note) } : {} });
const aspectEffect = (aspect, amount = "1") => ({ e0: { ...newEffect("aspect"), aspect, mode: "increase", amount: String(amount) } });
const conditionEffect = (condition, rounds = 0) => ({ e0: { ...newEffect("condition"), kind: "condition", condition, mode: "apply", rounds: Number(rounds) || 0 } });
/** Marca no corpo com duração em rodadas (some sozinha ao fim da contagem do combate). */
const markEffect = (name, note, rounds = 0) => ({ e0: { ...newEffect("mark"), kind: "mark", markName: name, note, rounds: Number(rounds) || 0 } });
const chained = (id, name, description, effects) => newActivity("effect", { id, name, description, activation: "", effects });

/**
 * Atividades de cada magia (as marcas vêm de `markActivity`). `save`: o conjurador rola a CD e a aplicação pergunta se o alvo
 * passou; `half`: no sucesso causa metade. `calls`: efeito encadeado (botão no cartão).
 */
const SPELL_SPECS = {
  "leve-protecao": spell => [newActivity("effect", { id: "protecao", name: "Leve proteção", description: "<p>Aumenta a CA do alvo em 1. Só vale para uma pessoa por vez: ao usar em outra, a anterior perde o efeito.</p>", activation: spell.activation, target: { type: "creature", count: 1 }, effects: markEffect("Leve proteção", "+1 de CA.", spell.rounds) })],
  "breu": spell => [save(spell, { id: "teste", calls: { cegueira: true } }), chained("cegueira", "Parcialmente cego", "<p>Quem falha na salvaguarda fica parcialmente cego e tem desvantagem em ataques de precisão.</p>", markEffect("Parcialmente cego", "Desvantagem em ataques de precisão.", spell.rounds))],
  "choque": spell => [newActivity("attack", { id: "ataque", name: "Raios", activation: spell.activation, target: { type: "creature", count: 2 }, attack: castAttr, damage: spellDamage("1d4", "por alvo") })],
  "conducao": spell => [newActivity("attack", { id: "ataque", name: "Raio energético", activation: spell.activation, attack: castAttr, damage: spellDamage("1d8", "metade nos alvos próximos (5ft)") })],
  "corrosao": spell => [newActivity("attack", { id: "ataque", name: "Veneno arremessado", activation: spell.activation, attack: castAttr, damage: spellDamage("1d4", "reduz a CA do alvo em 1 por uma rodada") })],
  "impacto": spell => [save(spell, { id: "impacto", name: "Impacto", dura: "forca_magica", damage: "1d4", onSuccess: "none", calls: { cair: true } }), newActivity("effect", { id: "cair", name: "Cair", activation: "", effects: conditionEffect("caido") })],
  "orbe-de-fogo": spell => [save(spell, { id: "orbe", name: "Orbe de fogo", damage: "1d4", onSuccess: "half", calls: { quentura: true } }), newActivity("effect", { id: "quentura", name: "Quentura +1 (se falhar)", activation: "", effects: aspectEffect("quentura") })],
  "raio-de-gelo": spell => [save(spell, { id: "raio", name: "Raio de gelo", damage: "1d8", onSuccess: "half", calls: { gelo: true } }), newActivity("effect", { id: "gelo", name: "Congelamento +1", activation: "", effects: aspectEffect("congelamento") })],
  "resfriamento": spell => [save(spell, { id: "resfriar", name: "Resfriar", damage: "1d4", onSuccess: "half", calls: { gelo: true } }), newActivity("effect", { id: "gelo", name: "Congelamento +1 (se falhar)", activation: "", effects: aspectEffect("congelamento") })],
  "projetil-necrosado": spell => [newActivity("attack", { id: "projetil", name: "Projétil", activation: spell.activation, attack: castAttr, damage: spellDamage("1d4"), calls: { necrose: true } }), save(spell, { id: "necrose", name: "Necrose (por rodada, até 4)", activation: "", damage: "1d4", onSuccess: "none", calls: { "necrose-marca": true } }), chained("necrose-marca", "Marca de necrose", "<p>Quem falha continua sofrendo 1d4 de dano a cada rodada, por até 4 rodadas.</p>", markEffect("Necrose", "1d4 de dano a cada rodada.", 4))],
  "torre-de-fogo": spell => [newActivity("damage", { id: "torre", name: "Pilar de chamas", activation: spell.activation, target: { type: "area", count: 1 }, zone: { shape: "rect", width: 2, height: 2, duration: 0, unit: "rounds", style: "fire", perRound: false, upkeep: 0, extended: { upgrade: spell.upgradeIndex("dura"), duration: 4, unit: "rounds", perRound: true, upkeep: 5 } }, damage: spellDamage("1d8", "em área"), calls: { quentura: true } }),
    newActivity("effect", { id: "quentura", name: "Quentura +1 (por dano)", activation: "", effects: aspectEffect("quentura") })],
  "area-congelada": spell => [newActivity("damage", { id: "area", name: "Área congelada", activation: spell.activation, target: { type: "area", count: 1 }, zone: { shape: "emanation", directions: "all", follow: false, width: 1, height: 0, duration: 4, unit: "rounds", style: "ice", perRound: true, upkeep: 0 }, damage: spellDamage("1d6", "por alvo na área"), calls: { gelo: true } }), newActivity("effect", { id: "gelo", name: "Congelamento +1 (a cada dano)", activation: "", effects: aspectEffect("congelamento") })],
  "imobilizar": spell => [save(spell, { id: "teste", calls: { contido: true } }), chained("contido", "Contido", "<p>Quem falha na salvaguarda tem o movimento reduzido a 0 por um turno.</p>", conditionEffect("contido", spell.rounds))],
  "selar-magia": spell => [save(spell, { id: "teste", calls: { selado: true } }), chained("selado", "Magia selada", "<p>Quem falha na salvaguarda não pode usar magias fundamentais por uma rodada.</p>", markEffect("Magia selada", "Não pode usar magias fundamentais.", spell.rounds))],
  "silencio": spell => [save(spell, { id: "silencio", name: "Silêncio", calls: { mudo: true } }), newActivity("effect", { id: "mudo", name: "Mudo (2 rodadas)", activation: "", effects: conditionEffect("mudo", spell.rounds) })]
};

function save(spell, { id, name = "Salvaguarda", dura = "forca_magica", damage = "", onSuccess = "none", calls = {}, activation } = {}) {
  return newActivity("save", { id, name, activation: activation ?? spell.activation, save: { dura, dc: "10 + @mag + @conj", onSuccess }, damage: spellDamage(damage), calls });
}

/** Duração em usos de uma marca ("3 usos", "5 munições") — 0 se não é contada. */
export function markUses(duration) {
  const match = text(duration).match(/^(\d+)\s*(uso|usos|muni[cç][aã]o|muni[cç][oõ]es)\b/i);
  return match ? Number(match[1]) : 0;
}

/** Atividade de utilidade que só faz um som (ilusões e avisos sem imagem). */
const soundOnly = (id, name, sound, extra = {}) => newActivity("utility", { id, name, activation: "", target: { type: "self", count: 1 }, animation: { preset: "none", sound, customColor: false, color: "#ffffff" }, ...extra });
/** Magias que só erguem uma área em campo (sem dano): Parede Natural, 10x5 ft por 4 rodadas (1 casa = 10 ft). */
const ZONE_ONLY_SPELLS = {
  "duplicata": () => [newActivity("utility", { id: "copia", name: "Criar duplicata", activation: "", target: { type: "none", count: 1 }, zone: { shape: "rect", width: 1, height: 1, duration: 4, unit: "rounds", style: "arcane", perRound: false, upkeep: 5, extended: { upgrade: "", duration: 0, unit: "rounds", perRound: false, upkeep: 0 } }, animation: { preset: "arcane", sound: "", soundFile: "", customColor: true, color: "#c9a0ff" } })],
  "parede-natural": () => [newActivity("utility", { id: "parede", name: "Erguer parede natural", activation: "", target: { type: "none", count: 1 }, zone: { shape: "rect", width: 1, height: 0.5, duration: 4, unit: "rounds", style: "wall", perRound: false, upkeep: 6 }, animation: { preset: "burst", sound: "earth", soundFile: "", customColor: true, color: "#6bdc3b" } })]
};
const SOUND_ONLY_SPELLS = {
  "burburinho": () => [soundOnly("murmurio", "Murmúrio de vozes", "murmur")],
  "envio": () => [soundOnly("mensagem", "Enviar mensagem", "chime")]
};

const typedDamage = (formula, type, note = "") => ({ applies: "both", parts: { p0: newDamagePart(formula, damageTypeId(type), note) } });
const tempLife = amount => ({ e0: { ...newEffect("temp"), amount, mode: "highest" } });
const oneTarget = { type: "creature", count: 1 };

/** Marcas (Desenhos) cujo texto tem rolagem: além de desenhar a marca, uma atividade rola o efeito. */
const MARK_EXTRAS = {
  "cura-hipotetica": () => [newActivity("effect", { id: "vida-temp", name: "Vida temporária (2d4+2)", activation: "", target: oneTarget, effects: tempLife("2d4+2") })],
  "falso-vigor": () => [newActivity("effect", { id: "vida-temp", name: "Vida temporária (1d4)", activation: "", target: oneTarget, effects: tempLife("1d4") })],
  "municao-explosiva": () => [newActivity("damage", { id: "explosiva", name: "Munição explosiva", activation: "", target: oneTarget, damage: typedDamage("1d4", "fogo", "por munição marcada") })],
  "relampago": () => [newActivity("damage", { id: "raio", name: "Dano de raio extra", activation: "", target: oneTarget, damage: typedDamage("1d6", "eletrico", "extra da arma") })],
  "superaquecimento": () => [newActivity("damage", { id: "calor", name: "Dano de fogo extra", activation: "", target: oneTarget, damage: typedDamage("1d6", "fogo", "extra da arma") })]
};

/** Atividade que desenha a marca: gasta 1 uso do Instrumento de Marcação e registra a marca no alvo. */
function markActivity(record) {
  const area = !/^\s*1\s*$/.test(text(record.alvos_area));
  return newActivity("effect", {
    id: "marcar", name: "Desenhar marca", activation: "", target: area ? { type: "self", count: 1 } : { type: "creature", count: 1 },
    cost: { resource: "item", mode: "item", amount: 1, item: "Instrumento De Marcação", ask: true }, // pergunta se usa o instrumento (sim por padrão)
    effects: { e0: { ...newEffect("mark"), markName: text(record.nome), uses: markUses(record.duracao), duration: text(record.duracao), note: area ? text(record.alvos_area) : "" } }
  });
}

/** Acrescenta a ativação e as atividades de uma magia do grimório. */
export function enhanceSpell(record, item) {
  const system = item.system, id = slugName(record.nome);
  const spell = { activation: activationOf(record.custo_acao), rounds: Number(/(\d+)\s*rodada/i.exec(String(record.duracao ?? ""))?.[1]) || 0, upgradeIndex: part => { const index = (record.upgrades ?? []).findIndex(entry => slug(entry.nome ?? entry.name ?? "").includes(part)); return index < 0 ? "" : String(index); } };
  if (/^especial$/i.test(text(record.nivel))) { system.level = 0; system.levelLabel = "Especial"; system.overload = 0; }
  const tags = (record.tags ?? []).map(slug);
  let list = null;
  if (tags.includes("desenhos")) list = [markActivity(record), ...(MARK_EXTRAS[id]?.() ?? [])];
  else if (SPELL_SPECS[id]) list = SPELL_SPECS[id](spell);
  else if (SOUND_ONLY_SPELLS[id]) list = SOUND_ONLY_SPELLS[id]();
  else if (ZONE_ONLY_SPELLS[id]) list = ZONE_ONLY_SPELLS[id]();
  if (list) system.activities = pack(...list);
  return item;
}

/* ------------------------------------------------------------------ */
/* Talentos: atividades onde o texto deixa claro o uso                  */
/* ------------------------------------------------------------------ */

const heal = (id, name, formula, activation = "action", extra = {}) => newActivity("heal", { id, name, activation, target: oneTarget, heal: { formula }, ...extra });

/** Talentos cujo texto tem rolagem de dados: a atividade faz a rolagem (cura, vida temporária, dano) no alvo. */
const TALENT_SPECS = {
  "acrescimo": () => [newActivity("effect", { id: "vida-extra", name: "Vida extra (2d4)", activation: "", target: oneTarget, effects: tempLife("2d4") })],
  "armadilha-improvisada": () => [
    newActivity("save", { id: "armadilha", name: "Armadilha", activation: "", target: oneTarget, save: { dura: "destreza", dc: "10", onSuccess: "none" }, damage: spellDamage("1d6"), calls: { contido: true } }),
    newActivity("effect", { id: "contido", name: "Contido (1 rodada)", activation: "", effects: conditionEffect("contido") })
  ],
  "cicatrizacao-leve": () => [heal("tratar", "Tratar ferida leve", "1d4")],
  "cirurgia-relampago": () => [heal("sutura-rapida", "Sutura rápida (ação completa)", "2d6")],
  "curativo-reforcado": () => [newActivity("effect", { id: "vida-temp", name: "Vida temporária (Remendar)", activation: "", target: oneTarget, effects: tempLife("1d4") })],
  "dano-furtivo": () => [newActivity("damage", { id: "furtivo", name: "Dano furtivo", activation: "", target: oneTarget, damage: spellDamage("1d6", "adicional ao atacar furtivamente") })],
  "reanimar": () => [heal("reanimar", "Levantar aliado", "1d4")],
  "remendar": () => [heal("remendar", "Remendar ferida leve", "2d6")],
  "repouso-cuidado": () => [heal("repouso", "Cuidar no descanso (até 3 aliados)", "1d4 + @ps", "", { target: { type: "creature", count: 3 } })],
  "sutura": () => [heal("sutura", "Suturar ferida grave", "4d6", "")],
  // Bônus em dado que o jogador soma por conta própria: a atividade só rola e mostra o resultado
  "inspiracao": () => [newActivity("utility", { id: "inspirar", name: "Inspirar (+1d4)", activation: "reaction", target: { type: "self", count: 1 }, roll: { formula: "1d4", note: "Soma em uma salvaguarda sua ou de um aliado à vista." } })],
  "caminho-arcano": () => [newActivity("utility", { id: "condensador", name: "Condensador de Magia (+1d4 por objeto)", activation: "", target: { type: "self", count: 1 }, roll: { formula: "1d4", note: "Dano extra da magia, por objeto flutuante gasto (máx. 2 por magia)." } })],
  "arma-de-ocasiao": () => [newActivity("utility", { id: "improvisada", name: "Dano de objeto improvisado", activation: "", target: { type: "self", count: 1 }, roll: { formula: "1d4 + @mod", note: "Conta como arma curta e não sofre desvantagem para acertar." } })]
};

const REST_PATTERN = /\b(?:uma|1)\s+vez\s+(?:por|a cada)\s+descanso\s+(longo|curto)/i;
const ACTION_PATTERNS = [[/\b(?:usa(?:r|ndo)?|gast(?:a|ar|ando)|como|com|uma)\s+(?:uma\s+|a\s+)?rea[cç][aã]o\b/i, "reaction"], [/a[cç][aã]o r[aá]pida/i, "bonus"], [/\b(?:como|gastando|com|usando)\s+uma\s+a[cç][aã]o\b/i, "action"]];

/**
 * Talento que se usa de forma ativa: "uma vez por descanso longo/curto" vira uma atividade consumível (1/1, reabastece no descanso)
 * e a ativação (ação, ação rápida, reação) sai do texto quando ele diz qual é. Os demais talentos são passivos (só texto).
 */
export function enhanceTalent(record, item) {
  const spec = TALENT_SPECS[slugName(record.nome)];
  if (spec) { item.system.activities = pack(...spec()); return item; }
  const description = text(record.descricao);
  const rest = description.match(REST_PATTERN)?.[1]?.toLowerCase();
  const activation = ACTION_PATTERNS.find(([pattern]) => pattern.test(description))?.[1] ?? "";
  if (!rest && !activation) return item;
  item.system.activities = pack(newActivity("utility", {
    id: "usar", name: "Usar", activation, target: { type: "self", count: 1 },
    ...(rest ? { consumable: { enabled: true, value: 1, max: 1, amount: 1, prompt: false, reloadItem: "", rest: rest === "longo" ? "long" : "short" } } : {})
  }));
  return item;
}

/* ------------------------------------------------------------------ */
/* Ponto de entrada                                                    */
/* ------------------------------------------------------------------ */

/** Títulos de atividade são só o nome; os detalhes vão para a descrição. */
const TITLES = {
  "Vida temporária (2d4+2)": ["Vida temporária", "Concede 2d4+2 de vida temporária ao alvo."], "Vida temporária (1d4)": ["Vida temporária", "Concede 1d4 de vida temporária ao alvo."],
  "Quentura +1 (se falhar)": ["Quentura", "Soma 1 de Quentura em quem falhar na salvaguarda."], "Quentura +1 (por dano)": ["Quentura", "Soma 1 de Quentura a cada dano sofrido."],
  "Necrose (por rodada, até 4)": ["Necrose", "Causa dano a cada rodada, por até 4 rodadas."], "Congelamento +1": ["Congelamento", "Soma 1 de Congelamento ao alvo."],
  "Congelamento +1 (se falhar)": ["Congelamento", "Soma 1 de Congelamento em quem falhar na salvaguarda."], "Congelamento +1 (a cada dano)": ["Congelamento", "Soma 1 de Congelamento a cada dano sofrido."],
  "Mudo (2 rodadas)": ["Mudo", "O alvo fica mudo por 2 rodadas."], "Contido (1 rodada)": ["Contido", "O alvo fica contido por 1 rodada."],
  "Rajada (2 tiros)": ["Rajada", "Dispara 2 tiros de uma vez."], "Rajada (3 tiros)": ["Rajada", "Dispara 3 tiros de uma vez."], "Rajada (6 tiros)": ["Rajada", "Dispara 6 tiros de uma vez."],
  "Vida extra (2d4)": ["Vida extra", "Concede até 2d4 de vida extra em um descanso longo."], "Condensador de Magia (+1d4 por objeto)": ["Condensador de Magia", "Soma 1d4 ao dano da magia por objeto flutuante gasto (máximo 2 por magia)."],
  "Sutura rápida (ação completa)": ["Sutura rápida", "Cura 2d6 de uma ferida e gasta a ação completa."], "Vida temporária (Remendar)": ["Vida temporária", "Concede 1d4 de vida temporária ao usar Remendar."],
  "Inspirar (+1d4)": ["Inspirar", "Rola 1d4 para somar em uma salvaguarda sua ou de um aliado à vista."], "Cuidar no descanso (até 3 aliados)": ["Cuidar no descanso", "Cura 1d4 mais o nível de Primeiros Socorros em até 3 aliados."]
};
function tidyTitles(item) {
  for (const activity of Object.values(item?.system?.activities ?? {})) {
    const known = TITLES[activity.name];
    if (known) { activity.name = known[0]; if (!activity.description) activity.description = `<p>${known[1]}</p>`; continue; }
    const match = /^(.+?)\s*\((.+)\)\s*$/.exec(activity.name ?? ""); // qualquer outro «Título (detalhe)»
    if (match) { activity.name = match[1].trim(); if (!activity.description) activity.description = `<p>${match[2].charAt(0).toUpperCase()}${match[2].slice(1)}.</p>`; }
  }
  return item;
}

export function enhanceOfficial(kind, record, item, ctx = null) {
  if (kind === "equipamentos") {
    enhanceEquipment(record, item); applyFirearmVariant(record, item);
    if (ctx?.shields && OFFICIAL_SHIELDS[slugName(record.nome)]) ctx.shields = ctx.shields.filter(name => name !== record.nome); // o escudo oficial tem a guarda no lugar do bônus de CA
  }
  else if (kind === "magias") enhanceSpell(record, item);
  else if (kind === "talentos") enhanceTalent(record, item);
  if (kind === "magias" || kind === "equipamentos" || kind === "talentos") applyOfficialAnimation(record.nome, item); // animação e cor próprias de cada item
  for (const activity of Object.values(item?.system?.activities ?? {})) activity.official = true; // permite apagar depois as que saírem das definições oficiais
  return tidyTitles(item);
}

/** Todos os registros oficiais (grimório + contêineres + variantes das armas de fogo) prontos para o importador. */
export function officialPayload(seed) {
  const equipment = [...seed.equipamentos];
  return {
    talentos: seed.talentos, magias: seed.magias,
    equipamentos: [...equipment, ...firearmVariantRecords(equipment)]
  };
}
