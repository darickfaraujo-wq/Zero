/**
 * Condições e sentidos (condicoes.html). Os efeitos que o sistema aplica sozinho estão em `fx`;
 * o texto completo de cada condição fica em `lines` para consulta.
 *  fx.move: "zero" | "crawl" | "none"      fx.noActions / fx.noMoveSpeak / fx.noSpeak
 *  fx.attack / fx.attacked: vantagens (+) ou desvantagens (−) ao atacar / ao ser atacado
 *  fx.tests: { todos|atributo: n }          fx.autoFail: ["forca", …, "visao", "audicao", "voz"]        fx.concentration: n | "impossible"
 *  fx.attackedNear: vantagem para quem ataca a até 5 ft (ataque corpo a corpo)     fx.autoHitMelee: corpo a corpo acerta sozinho
 *  fx.critMelee / fx.critAll: acerto corpo a corpo / qualquer acerto contra ele é crítico
 */
export const CONDITIONS = [
  { id: "impedido", name: "Impedido ou Imobilizado", icon: "fa-link", lines: ["Deslocamento 0.", "Ser atacado: +1 vantagem.", "Atacar: +1 desvantagem.", "Testes de Destreza: +2 desvantagens."], fx: { move: "zero", attacked: 1, attack: -1, tests: { destreza: -2 } } },
  { id: "tontura", name: "Tontura", icon: "fa-dizzy", lines: ["Concentração: +1 desvantagem."], fx: { concentration: -1 } },
  { id: "incapacitado", name: "Incapacitado", icon: "fa-hand", lines: ["Não pode usar ações ou reações."], fx: { noActions: true } },
  { id: "agarrado", name: "Agarrado", icon: "fa-hand-fist", lines: ["Deslocamento 0.", "Não se beneficia de condições de movimento."], fx: { move: "zero" } },
  { id: "amedrontado", name: "Amedrontado", icon: "fa-ghost", lines: ["Testes e ataques com desvantagem enquanto puder ver o motivo.", "Não pode se mover voluntariamente em direção ao motivo."], fx: { attack: -1, tests: { todos: -1 } } },
  { id: "atordoado", name: "Atordoado", icon: "fa-star", lines: ["Não pode realizar ações ou reações.", "Falha automaticamente em testes de Destreza e Força.", "Ataques contra ele: +1 vantagem.", "Possui os efeitos de tontura."], fx: { noActions: true, autoFail: ["destreza", "forca"], attacked: 1, concentration: -1 } },
  { id: "cego", name: "Cego", icon: "fa-eye-slash", lines: ["Não pode enxergar.", "Falha automaticamente em testes que precisem da visão.", "Ataques: +2 desvantagens.", "Ataques contra ele: +1 vantagem."], fx: { attack: -2, attacked: 1, autoFail: ["visao"] } },
  { id: "caido", name: "Caído", icon: "fa-person-falling", lines: ["Precisa gastar uma ação para se levantar.", "Anda rastejando.", "Ataques: +2 desvantagens.", "Atacante a até 5 ft ataca com vantagem.", "Se ainda não agiu, sua iniciativa passa a ser a última."], fx: { move: "crawl", attack: -2, attackedNear: 1 } },
  { id: "contido", name: "Contido", icon: "fa-lock", lines: ["Deslocamento 0."], fx: { move: "zero" } },
  { id: "confuso", name: "Confuso", icon: "fa-question", lines: ["Não pode se concentrar."], fx: { concentration: "impossible" } },
  { id: "enfeiticado", name: "Enfeitiçado", icon: "fa-heart", lines: ["Não pode atacar quem o enfeitiçou.", "Não pode escolhê-lo como alvo de habilidades ou efeitos nocivos.", "Quem o enfeitiçou tem +2 vantagens em interações sociais com ele."], fx: {} },
  { id: "inconsciente", name: "Inconsciente", icon: "fa-bed", lines: ["Não pode realizar ações ou reações, mover-se nem falar.", "Sem percepção; evasão anulada; larga tudo.", "Falha automaticamente em testes de Força e Destreza.", "Fica Caído.", "Ataques contra ele têm vantagem; corpo a corpo acerta automaticamente e todo acerto é crítico."], fx: { noActions: true, noMoveSpeak: true, move: "zero", autoFail: ["forca", "destreza"], attacked: 1, evasionDisabled: true, autoHitMelee: true, critAll: true } },
  { id: "invisivel", name: "Invisível", icon: "fa-ghost", lines: ["Não pode ser visto sem magia ou sentidos especiais.", "Atacar: +1 vantagem.", "Ser atacado: +2 desvantagens (+1 se o inimigo tiver algum meio de detectá-lo)."], fx: { attack: 1, attacked: -2 } },
  { id: "paralisado", name: "Paralisado", icon: "fa-bolt", lines: ["Não pode usar ações ou reações.", "Falha automaticamente em testes de Força e Destreza.", "Ataques contra ele: +1 vantagem; corpo a corpo acertado é crítico."], fx: { noActions: true, move: "zero", autoFail: ["forca", "destreza"], attacked: 1, critMelee: true } },
  { id: "petrificado", name: "Petrificado", icon: "fa-gem", lines: ["Não envelhece e fica 10 vezes mais pesado.", "Não pode usar ações ou reações.", "Ataques contra ele: +1 vantagem.", "Falha automaticamente em testes de Força e Destreza.", "Resistência a todos os tipos de dano.", "Imune aos elementos e aos contadores de Veneno e Sangue."], fx: { noActions: true, move: "zero", autoFail: ["forca", "destreza"], attacked: 1, resistAll: true, immuneCounters: ["veneno", "sangue"] } },
  { id: "surdo", name: "Surdo", icon: "fa-ear-deaf", lines: ["Incapaz de ouvir.", "Falha automaticamente em testes de audição."], fx: { autoFail: ["audicao"] } },
  { id: "mudo", name: "Mudo", icon: "fa-comment-slash", lines: ["Incapaz de falar.", "Não conjura magias verbais.", "Falha automaticamente em testes de voz."], fx: { noSpeak: true, autoFail: ["voz"] } }
];

export const EXHAUSTION_LINES = [
  "+2 desvantagens em testes e ataques.",
  "Deslocamento pela metade (se for 5 ft, ou se tornar 5, cai para 0).",
  "Ataques e testes com +2 desvantagens e vantagens anuladas.",
  "Vida máxima reduzida pela metade.",
  "Coma, com as condições de Inconsciente."
];

export const SENSES = [
  { id: "visao_escuro", name: "Visão no Escuro", icon: "fa-eye", hint: "Enxerga no escuro: como se o ambiente estivesse claro ou em penumbra.", distance: true },
  { id: "percepcao_cegas", name: "Percepção às Cegas", icon: "fa-radar", hint: "Sabe o que está ao redor sem precisar enxergar.", distance: true },
  { id: "sismico", name: "Sentido Sísmico", icon: "fa-wave-square", hint: "Percebe o que acontece por vibrações.", distance: true },
  { id: "visao_verdadeira", name: "Visão Verdadeira", icon: "fa-eye", hint: "Vê através de qualquer ilusão.", distance: true },
  { id: "audicao", name: "Audição Aguçada", icon: "fa-ear-listen", hint: "Ouve a longas distâncias.", distance: true },
  { id: "olfato", name: "Olfato Aguçado", icon: "fa-nose", hint: "Sente cheiros a longas distâncias.", distance: true }
];

const ATTRIBUTE_KEYS = ["forca", "destreza", "constituicao", "vontade", "inteligencia", "sabedoria", "carisma"];

/**
 * Soma os efeitos das condições ativas e da exaustão.
 * Retorna vantagens líquidas (positivo = vantagens, negativo = desvantagens).
 */
export function conditionEffects(activeIds = [], exhaustion = 0, { unconscious = false } = {}) {
  const ids = new Set(activeIds);
  if (unconscious || exhaustion >= 5) ids.add("inconsciente");
  if (ids.has("inconsciente")) ids.add("caido"); // Inconsciente também fica Caído
  const out = { move: "none", noActions: false, noMoveSpeak: false, noSpeak: false, attack: 0, attacked: 0, attackedNear: 0, autoHitMelee: false, critMelee: false, critAll: false, prone: false, tests: { todos: 0 }, autoFail: new Set(), concentration: 0, concentrationImpossible: false, halveMove: false, halveLife: false, annulAdvantages: false, evasionDisabled: false, resistAll: false, immuneCounters: new Set(), names: [] };
  for (const key of ATTRIBUTE_KEYS) out.tests[key] = 0;
  for (const condition of CONDITIONS) {
    if (!ids.has(condition.id)) continue;
    const fx = condition.fx ?? {};
    out.names.push(condition.name);
    if (fx.move === "zero") out.move = "zero"; else if (fx.move === "crawl" && out.move !== "zero") out.move = "crawl";
    out.noActions ||= Boolean(fx.noActions); out.noMoveSpeak ||= Boolean(fx.noMoveSpeak); out.noSpeak ||= Boolean(fx.noSpeak);
    out.evasionDisabled ||= Boolean(fx.evasionDisabled);
    out.resistAll ||= Boolean(fx.resistAll);
    for (const key of fx.immuneCounters ?? []) out.immuneCounters.add(key);
    out.attack += fx.attack ?? 0; out.attacked += fx.attacked ?? 0; out.attackedNear += fx.attackedNear ?? 0;
    out.autoHitMelee ||= Boolean(fx.autoHitMelee); out.critMelee ||= Boolean(fx.critMelee); out.critAll ||= Boolean(fx.critAll);
    if (condition.id === "caido") out.prone = true;
    for (const [key, value] of Object.entries(fx.tests ?? {})) out.tests[key] = (out.tests[key] ?? 0) + value;
    for (const key of fx.autoFail ?? []) out.autoFail.add(key);
    if (fx.concentration === "impossible") out.concentrationImpossible = true; else out.concentration += fx.concentration ?? 0;
  }
  const level = Math.max(0, Math.min(5, Math.floor(Number(exhaustion) || 0)));
  if (level >= 1) { out.tests.todos -= 2; out.attack -= 2; }
  if (level >= 2) out.halveMove = true;
  if (level >= 3) { out.tests.todos -= 2; out.attack -= 2; out.annulAdvantages = true; }
  if (level >= 4) out.halveLife = true;
  return out;
}

/** Testes que dependem de um sentido: a falha automática vem de Cego, Surdo e Mudo. */
export const SENSE_TESTS = [["visao", "Visão"], ["audicao", "Audição"], ["voz", "Voz"]];

/** Vantagens líquidas de um teste de atributo, somando o geral ("todos") e o específico. */
export function testAdvantage(effects, attribute) {
  return (effects.tests.todos ?? 0) + (attribute ? effects.tests[attribute] ?? 0 : 0);
}
