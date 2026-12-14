/**
 * Peso, tamanho (slots) e contêineres. Pura (sem Foundry): o ator e a ficha só montam os dados.
 *
 * - Peso em kg. `weight` é o peso TOTAL do item (todas as unidades/usos dele); `quantity` multiplica.
 * - Se o item tem uma atividade consumível ligada (`weightActivity`), o peso cai na proporção do que sobrou (valor/máximo).
 * - Tamanho P/M/G/GG/E vale 1 a 5 slots. Contêineres têm capacidade em slots e em kg; o que está guardado ocupa os slots do
 *   tamanho do item (× quantidade) e o próprio contêiner também tem tamanho (ocupa slots se estiver dentro de outro).
 * - Capacidade de carga do personagem = Força efetiva × CARRY_PER_STRENGTH + bônus manual.
 */
import { n, slug } from "../util.mjs";

export const CARRY_PER_STRENGTH = 7;
export const WEIGHT_UNIT = "kg";

/** Tamanhos: código → rótulo, referência e slots. */
export const SIZES = {
  P: { label: "Pequeno (P)", reference: "Cabe na palma ou no bolso (até cerca de 35 cm)", slots: 1 },
  M: { label: "Médio (M)", reference: "Até cerca de 80 cm, ou do tamanho de uma caixa de sapatos", slots: 2 },
  G: { label: "Grande (G)", reference: "Até cerca de 1,2 m, ou do tamanho de uma mochila pequena", slots: 3 },
  GG: { label: "Muito grande (GG)", reference: "Mais de 1,2 m ou muito volumoso", slots: 4 },
  E: { label: "Enorme (E)", reference: "Ocupa o volume de um corpo, como uma armadura de placas", slots: 5 }
};

const round2 = value => Math.round(value * 100) / 100;
const round3 = value => Math.round(value * 1000) / 1000;

/** Slots de UMA unidade do item (0 se o tamanho não foi definido). */
export const slotCost = system => SIZES[String(system?.sizeCode ?? "")]?.slots ?? 0;

export const isContainer = system => Boolean(system?.container?.enabled);

/** Quanto sobrou da atividade consumível que dá peso ao item (1 = cheio; sem ligação = sempre 1). */
export function usageFraction(system) {
  const activity = system?.weightActivity ? system?.activities?.[system.weightActivity] : null;
  const store = activity?.consumable;
  if (!store?.enabled || !(n(store.max) > 0)) return 1;
  return Math.min(1, Math.max(0, n(store.value) / n(store.max)));
}

/** O item some quando o consumo ligado ao peso zera (a menos que esteja "em caixa"). */
export function exhaustsItem(system, activityId) {
  if (!system?.weightActivity || system.weightActivity !== activityId || system.boxed) return false;
  const store = system.activities?.[activityId]?.consumable;
  return Boolean(store?.enabled) && n(store.value) <= 0;
}

/** Peso de um item: peso total × quantidade × o que sobrou do uso. Itens sem peso (magias, talentos…) pesam 0. */
export function itemWeight(system) {
  const total = Math.max(0, n(system?.weight));
  return round3(total * Math.max(0, n(system?.quantity, 1)) * usageFraction(system));
}

/** Soma o peso de todos os itens carregados (equipados, guardados ou não). */
export const carriedWeight = items => round2([...items].reduce((sum, item) => sum + itemWeight(item.system), 0));

/** Quanto o personagem consegue carregar. */
export const carryCapacity = (strength, bonus = 0) => Math.max(0, round2(Math.max(0, n(strength)) * CARRY_PER_STRENGTH + n(bonus)));

/** Estado da carga: barra em porcentagem da capacidade (cheia acima dela) e quanto passou. */
export function carryView(weight, capacity) {
  const carried = Math.max(0, n(weight)), max = Math.max(0, n(capacity));
  const over = carried > max;
  return {
    weight: round2(carried), capacity: round2(max), free: round2(Math.max(0, max - carried)), excess: round2(Math.max(0, carried - max)), over,
    pct: max > 0 ? Math.round(Math.min(100, carried / max * 100) * 10) / 10 : (carried > 0 ? 100 : 0)
  };
}

/** Itens (de uma lista de documentos) guardados diretamente em um contêiner. */
const storedIn = (items, containerId) => [...items].filter(item => item.system?.containerId === containerId);

/** Slots e kg ocupados dentro de um contêiner (o conteúdo de contêineres aninhados pesa, mas só o tamanho deles ocupa slot). */
export function containerLoad(items, container, seen = new Set()) {
  if (!container || seen.has(container.id)) return { slots: 0, weight: 0 };
  seen.add(container.id);
  let slots = 0, weight = 0;
  for (const item of storedIn(items, container.id)) {
    slots += slotCost(item.system) * Math.max(0, n(item.system.quantity, 1));
    weight += itemWeight(item.system);
    if (isContainer(item.system)) weight += containerLoad(items, item, seen).weight;
  }
  return { slots, weight: round3(weight) };
}

/** Resumo de cada contêiner: ocupação e se passou de algum limite. */
export function containerSummaries(items) {
  const list = [...items];
  return list.filter(item => isContainer(item.system)).map(container => {
    const load = containerLoad(list, container), slotsMax = Math.max(0, n(container.system.container.slots)), kgMax = Math.max(0, n(container.system.container.capacityKg));
    return {
      id: container.id, name: container.name, slotsUsed: load.slots, slotsMax, kgUsed: round2(load.weight), kgMax, retrieval: String(container.system.container.retrieval ?? ""),
      over: (slotsMax > 0 && load.slots > slotsMax) || (kgMax > 0 && load.weight > kgMax),
      items: storedIn(list, container.id).map(item => item.id)
    };
  });
}

/**
 * Pode guardar o item (com a quantidade dada) no contêiner? { ok } ou { ok: false, reason }.
 * `containerId` vazio sempre pode (tirar do contêiner).
 */
export function canStore(items, itemId, containerId, { quantity = null } = {}) {
  const list = [...items];
  if (!containerId) return { ok: true };
  const item = list.find(entry => entry.id === itemId), container = list.find(entry => entry.id === containerId);
  if (!item) return { ok: false, reason: "O item não existe mais." };
  if (!container || !isContainer(container.system)) return { ok: false, reason: "O destino não é um contêiner." };
  if (item.id === container.id) return { ok: false, reason: "Um contêiner não pode guardar a si mesmo." };
  // um contêiner não pode ser guardado dentro de algo que ele mesmo guarda (direta ou indiretamente)
  for (let cursor = container, guard = 0; cursor && guard < 50; guard++) {
    if (cursor.id === item.id) return { ok: false, reason: "Isso criaria um contêiner dentro de si mesmo." };
    cursor = list.find(entry => entry.id === cursor.system?.containerId);
  }
  const accepted = String(container.system.container.accepts ?? "").split(",").map(slug).filter(Boolean);
  if (accepted.length && !accepted.includes(slug(item.name)) && !(item.system.tags ?? []).some(tag => accepted.includes(slug(tag)))) return { ok: false, reason: `${container.name} só guarda: ${container.system.container.accepts}.` };
  const qty = Math.max(0, n(quantity ?? item.system.quantity, 1));
  const others = list.filter(entry => entry.id !== item.id);
  const load = containerLoad(others.concat([{ id: item.id, system: { ...item.system, containerId: container.id, quantity: qty } }]), container);
  const slotsMax = Math.max(0, n(container.system.container.slots)), kgMax = Math.max(0, n(container.system.container.capacityKg));
  const needSlots = slotCost(item.system) * qty;
  if (slotsMax > 0 && load.slots > slotsMax) return { ok: false, reason: `${container.name}: faltam slots (ficaria com ${load.slots} de ${slotsMax}; o item ocupa ${needSlots}).` };
  const own = isContainer(item.system) ? containerLoad(list, item).weight : 0;
  if (kgMax > 0 && load.weight + own > kgMax) return { ok: false, reason: `${container.name}: passa da capacidade de ${kgMax} kg.` };
  return { ok: true };
}

/**
 * Estoque consumível de outros itens (munição, material, instrumentos): itens cujo nome ou etiqueta é `key` e que têm uma atividade
 * consumível ligada ao peso. Retorna [{ item, activityId, value }] com o que ainda tem.
 */
export function findStock(items, key) {
  const wanted = slug(key);
  if (!wanted) return [];
  return [...items].map(item => {
    const system = item.system ?? {}, activityId = system.weightActivity, store = activityId ? system.activities?.[activityId]?.consumable : null;
    if (!store?.enabled) return null;
    const matches = slug(item.name) === wanted || (system.tags ?? []).some(tag => slug(tag) === wanted);
    const value = Math.max(0, n(store.value));
    return matches && value > 0 ? { item, activityId, value } : null;
  }).filter(Boolean);
}

export const stockAvailable = (items, key) => findStock(items, key).reduce((sum, entry) => sum + entry.value, 0);

/** Distribui um consumo pelos estoques (na ordem). { takes: [{ item, activityId, take, value }], missing } */
export function planStock(items, key, amount) {
  let left = Math.max(0, n(amount));
  const takes = [];
  for (const entry of findStock(items, key)) {
    if (left <= 0) break;
    const take = Math.min(entry.value, left);
    takes.push({ item: entry.item, activityId: entry.activityId, take, value: entry.value });
    left -= take;
  }
  return { takes, missing: Math.max(0, round3(left)) };
}

/**
 * Layout do conteúdo de um contêiner (ficha do contêiner): cada item guardado ocupa blocos de slots (tamanho × quantidade),
 * como a maleta do Resident Evil 4 / os contêineres do D&D. `cells` é a grade de slots, na ordem; células sobrando ficam vazias.
 */
export function containerLayout(items, container) {
  const list = [...items], load = containerLoad(list, container);
  const slotsMax = Math.max(0, n(container.system?.container?.slots)), kgMax = Math.max(0, n(container.system?.container?.capacityKg));
  const entries = list.filter(item => item.system?.containerId === container.id).map((item, index) => ({
    id: item.id, name: item.name, img: item.img ?? "", quantity: Math.max(0, n(item.system.quantity, 1)), slots: slotCost(item.system) * Math.max(0, n(item.system.quantity, 1)),
    kg: itemWeight(item.system), tone: index % 6, isContainer: isContainer(item.system), sizeCode: item.system.sizeCode ?? ""
  }));
  const cells = [];
  for (const entry of entries) for (let i = 0; i < entry.slots; i++) cells.push({ itemId: entry.id, name: entry.name, first: i === 0, tone: entry.tone, filled: true });
  while (cells.length < slotsMax) cells.push({ itemId: "", name: "", first: false, tone: 0, filled: false });
  const used = load.slots;
  return {
    id: container.id, name: container.name, slotsUsed: used, slotsMax, kgUsed: round2(load.weight), kgMax, over: (slotsMax > 0 && used > slotsMax) || (kgMax > 0 && load.weight > kgMax),
    slotsPct: slotsMax > 0 ? Math.min(100, Math.round(used / slotsMax * 100)) : 0, kgPct: kgMax > 0 ? Math.min(100, Math.round(load.weight / kgMax * 100)) : 0,
    accepts: String(container.system?.container?.accepts ?? ""), retrieval: String(container.system?.container?.retrieval ?? ""), entries, cells, columns: Math.min(Math.max(slotsMax, 1), 8)
  };
}
