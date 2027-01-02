/**
 * Atividades de itens (modelo parecido com o do D&D): cada item pode ter várias atividades — ataque, apenas dano,
 * salvaguarda, cura, efeito (aspectos, stamina, vida, condições) ou utilidade — configuradas por formulário.
 */
export const ACTIVITY_TYPES = { attack: "Ataque", multiattack: "Multi-ataque", damage: "Dano", save: "Salvaguarda", heal: "Cura", effect: "Efeito", reload: "Recarga", light: "Iluminar", summon: "Invocar", utility: "Utilidade" };
export const ACTIVITY_ICONS = { attack: "fa-burst", multiattack: "fa-burst", reload: "fa-rotate", light: "fa-lightbulb", summon: "fa-hat-wizard", damage: "fa-droplet", save: "fa-shield-halved", heal: "fa-heart-pulse", effect: "fa-wand-sparkles", utility: "fa-circle-info" };
export const ACTIVATIONS = [["", "Nenhuma"], ["action", "Ação"], ["bonus", "Ação rápida"], ["movement", "Movimento"], ["reaction", "Reação"], ["free", "Livre"]];
export const TARGET_TYPES = [["creature", "Criatura(s)"], ["self", "Pessoal"], ["area", "Área"], ["none", "Sem alvo"]];
export const ATTACK_SKILLS = [["acerto_armado", "Acerto Armado (armas)"], ["precisao_magica", "Precisão mágica (magias)"], ["artilharia", "Artilharia (armas de veículo)"]];
export const ATTACK_ATTRIBUTES = [["item", "Do item"], ["forca", "Força"], ["destreza", "Destreza"], ["acuidade", "Acuidade (maior entre Força e Destreza)"], ["conjuracao", "Atributo de conjuração"], ["constituicao", "Constituição"], ["vontade", "Vontade"], ["inteligencia", "Inteligência"], ["sabedoria", "Sabedoria"], ["carisma", "Carisma"]];
export const DAMAGE_APPLIES = [["both", "Stamina e Vida"], ["stamina", "Somente Stamina"], ["life", "Somente Vida"]];
export const SAVE_SUCCESS = [["none", "Não sofre dano"], ["half", "Metade do dano"]];
export const EFFECT_KINDS = [["aspect", "Aspecto"], ["stamina", "Stamina"], ["life", "Vida"], ["temp", "Vida temporária"], ["guard", "Guarda (reduz o próximo dano)"], ["condition", "Condição"], ["mark", "Marca no corpo"]];
/** Animações de luz padrão do Foundry (a lista real vem de CONFIG.Canvas.lightAnimations quando disponível). */
export const LIGHT_ANIMATIONS = [["", "Nenhuma"], ["torch", "Tocha"], ["pulse", "Pulsar"], ["chroma", "Cromática"], ["wave", "Onda"], ["fog", "Névoa"], ["sunburst", "Explosão solar"], ["dome", "Cúpula"], ["emanation", "Emanação"], ["hexa", "Hexágonos"], ["ghost", "Fantasma"], ["energy", "Energia"], ["vortex", "Vórtice"], ["witchwave", "Onda bruxa"], ["rainbowswirl", "Redemoinho arco-íris"], ["radialrainbow", "Arco-íris radial"], ["fairy", "Fada"], ["grid", "Grade"], ["starlight", "Luz estelar"], ["smokepatch", "Fumaça"]];
/** Luz e visão que a atividade «Iluminar» aplica ao token (distâncias na unidade da cena). `vision.enabled` liga a alteração da visão. */
export const newLight = (overrides = {}) => ({
  bright: 3, dim: 6, angle: 360, color: "#ff9d00", alpha: 0.25, luminosity: 0.5, animation: "torch", animationSpeed: 5, animationIntensity: 5,
  ...overrides, vision: { enabled: false, range: 0, mode: "", ...(overrides.vision ?? {}) }
});
export const EFFECT_MODES = [["increase", "Aumenta"], ["decrease", "Diminui"], ["apply", "Aplica"], ["remove", "Remove"]];

/** Dura-mater cuja confirmação de sucesso vale para cada tipo de uso. */
export const CONFIRM_DURA = { weapon: "acerto_armado", spell: "precisao_magica", save: "forca_magica" };

export function newActivity(type, overrides = {}) {
  const id = overrides.id ?? `a${Math.random().toString(36).slice(2, 10)}`;
  const base = {
    id, type, name: ACTIVITY_TYPES[type] ?? "Atividade", sort: 0, activation: type === "utility" ? "" : type === "light" ? "free" : "action",
    target: { type: "creature", count: 1 }, range: "", description: "",
    img: "", // ícone próprio (vazio = o do tipo)
    duration: { value: 0, unit: "rounds" }, // vale para as condições e marcas aplicadas (com área, vale a duração da área)
    cost: { resource: "none", mode: "item", amount: 0, item: "" },
    calls: {}, requiresHit: false, upgrade: "", // upgrade: índice da melhoria que libera esta atividade ("" = sempre disponível)
    // Multi-ataque: até dois ataques (atividades de ataque deste item) usados de uma vez; cada um pode se repetir `count` vezes.
    multi: { first: "", firstCount: 1, second: "", secondCount: 1 },
    // Consumível: a atividade gasta `amount` do próprio valor (`value` de `max`) a cada uso; `prompt` pergunta antes de consumir;
    // `reloadItem` limita qual item (id) pode recarregá-la (vazio = qualquer atividade de recarga que a aponte).
    consumable: { enabled: false, value: 0, max: 0, amount: 1, prompt: false, reloadItem: "", rest: "" },
    // Recarga: devolve `amount` (ou o máximo, com `full`) ao valor de uma atividade consumível do item `itemId` (vazio = este item).
    reload: { itemId: "", activityId: "", amount: 1, full: false, sourceItem: "" },
    attack: { skill: "acerto_armado", spec: "", attribute: "item", bonus: 0, melee: false },
    save: { dura: "forca_magica", dc: "10 + @mag + @conj", onSuccess: "none" },
    damage: { applies: "both", parts: {} },
    heal: { formula: "" },
    light: newLight(),
    // Rolagem de utilidade (talentos de bônus em dado): rola a fórmula e mostra no chat com a observação.
    roll: { formula: "", note: "" },
    // Invocação: criatura (UUID da ficha), quantidade, estilo da aparição, disposição, e o efeito que fica no chão (decalque do estilo ou imagem própria).
    // Área: formato e tamanho em casas da grade ("" = sem área); `duration` = rodadas ou turnos em campo; `style` = aparência contínua ("" = pela animação); `perRound` = a cada rodada o dano da atividade pode ser aplicado a quem estiver na área; `upkeep` = essência gasta por rodada para manter; `extended` = o que a MESMA atividade ganha quando a melhoria `upgrade` (índice) é adquirida (duração, manutenção e dano por rodada).
    zone: { shape: "", angle: 0, directions: "all", follow: false, width: 0, height: 0, duration: 0, unit: "rounds", style: "", perRound: false, upkeep: 0, extended: { upgrade: "", duration: 0, unit: "rounds", perRound: false, upkeep: 0 } },
    summon: { actorUuid: "", count: 1, style: "circle", disposition: "", keepEffect: false, decal: "", decalImage: "", decalScale: 1.3 },
    // Animação do ataque: predefinição ("" = automática pelo tipo; "none" = nenhuma) e cor própria opcional (senão vale a do tipo de dano).
    animation: { preset: "", sound: "", soundFile: "", customColor: false, color: "#ffffff", opacity: 100, count: 0, scale: 100, customColor2: false, color2: "#ffffff", asset: "", assetMode: "" },
    effects: {}
  };
  const merged = { ...base, ...overrides, id };
  for (const key of ["duration", "target", "attack", "save", "damage", "heal", "calls", "multi", "consumable", "reload", "animation", "roll", "summon", "zone"]) merged[key] = { ...base[key], ...(overrides[key] ?? {}) };
  merged.light = newLight(overrides.light ?? {});
  return merged;
}

export const newDamagePart = (formula = "", type = "", note = "") => ({ formula, type, note, sort: 0 });
export const newEffect = (kind = "aspect") => ({ kind, aspect: "veneno", mode: kind === "temp" ? "highest" : "increase", amount: "1", condition: "", stamina: "", markName: "", uses: 0, duration: "", note: "", rounds: 0, unit: "rounds" }); // rounds: duração em rodadas de condições e marcas (0 = até remover); some sozinha ao fim da contagem do combate

/** Partes de dano e efeitos ordenados (os dois são objetos indexados por id, para o formulário). */
export const orderedEntries = (record = {}) => Object.entries(record ?? {}).map(([id, value]) => ({ id, ...value })).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));

/** Atividades antigas (campos soltos e JSON) → novo modelo. */
export function legacyActivities(type, system, slugType = value => value) {
  const out = {};
  const add = activity => { out[activity.id] = activity; };
  const part = (formula, damageType, note) => ({ p0: newDamagePart(formula, slugType(damageType), note) });
  if (type === "weapon" && (system.damage || system.attackSkill)) {
    add(newActivity("attack", { id: "ataque", name: "Ataque", attack: { skill: system.attackSkill || "acerto_armado", attribute: "item", bonus: 0 }, damage: { applies: "both", parts: part(system.damage || "1d4", system.damageType, system.damageNote ?? "") } }));
  } else if (type === "spell" && system.damage) {
    add(newActivity("damage", { id: "dano", name: "Dano", damage: { applies: "both", parts: part(system.damage, system.damageType, system.damageNote ?? "") } }));
  }
  let extra = [];
  try { extra = typeof system.activitiesText === "string" ? JSON.parse(system.activitiesText || "[]") : []; } catch { extra = []; }
  if (Array.isArray(extra)) extra.forEach((entry, index) => {
    if (!entry || typeof entry !== "object") return;
    const id = `legado${index}`;
    if (entry.type === "attack") add(newActivity("attack", { id, name: entry.name || "Ataque", attack: { skill: entry.attackSkill || "acerto_armado", attribute: "item", bonus: 0 }, damage: { applies: "both", parts: part(entry.damage || "1d4", entry.damageType, "") } }));
    else if (entry.type === "aspect") add(newActivity("effect", { id, name: entry.name || "Efeito", effects: { e0: { ...newEffect("aspect"), aspect: entry.aspect || "veneno", mode: Number(entry.amount) < 0 ? "decrease" : "increase", amount: String(Math.abs(Number(entry.amount) || 1)) } } }));
    else if (entry.type === "stamina") add(newActivity("effect", { id, name: entry.name || "Stamina", effects: { e0: { ...newEffect("stamina"), mode: Number(entry.amount) < 0 ? "decrease" : "increase", amount: String(Math.abs(Number(entry.amount) || 1)) } } }));
  });
  return out;
}
