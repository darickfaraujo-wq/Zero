/**
 * Dados estáticos do sistema Zero (sem dependência do Foundry).
 * A árvore de perícias segue fichas-sistema.html: marcações V/I/Y/T/c/n e especializações.
 */
export const ZERO_ID = "zero";
export const SYSTEM_VERSION = "0.9.18";

export const ATTRIBUTES = [
  ["forca", "Força"], ["destreza", "Destreza"], ["constituicao", "Constituição"],
  ["vontade", "Vontade"], ["inteligencia", "Inteligência"], ["sabedoria", "Sabedoria"], ["carisma", "Carisma"]
];
export const ATTRIBUTE_ABBR = { forca: "For", destreza: "Des", constituicao: "Con", vontade: "Von", inteligencia: "Int", sabedoria: "Sab", carisma: "Car" };

/** Aspectos numéricos (Sangue e Sombra seguem em porcentagem) e o máximo padrão de cada um em todas as raças. */
export const ASPECT_MAX_KEYS = ["veneno", "radiante", "morte", "quentura", "congelamento"];
export const DEFAULT_ASPECT_MAX = 10;
export const defaultAspectMax = () => Object.fromEntries(ASPECT_MAX_KEYS.map(key => [key, DEFAULT_ASPECT_MAX]));

export const ORIGIN_CATALOG = {
  races: [
    { id: "arctive", name: "Arctive", value: 4, aspectMax: defaultAspectMax(), description: "Humanoides pequenos e astutos, com memória excepcional e visão no escuro." },
    { id: "amaldicoado", name: "Amaldiçoado", value: 6, aspectMax: defaultAspectMax(), description: "Humanoides marcados por maldições, com variações físicas e mentais." },
    { id: "ayaa", name: "Ayaa", value: 7, aspectMax: defaultAspectMax(), description: "Humanoides com traços animais e sentidos bestiais." },
    { id: "constructo", name: "Constructo", value: 15, aspectMax: defaultAspectMax(), description: "Seres conscientes de pedra ou metal, resistentes e naturalmente lentos." },
    { id: "draconato", name: "Draconato", value: 13, aspectMax: defaultAspectMax(), description: "Humanoides de pele escamosa, com origens dracônicas incertas." },
    { id: "humano", name: "Humano", value: 5, aspectMax: defaultAspectMax(), description: "Humano." }
  ],
  classes: [
    { id: "marcial", name: "Marcial", description: "Combate físico e domínio de armas." },
    { id: "mistico", name: "Místico", description: "Magia, suporte e controle de campo." },
    { id: "manipulador", name: "Manipulador", description: "Manipulação de magia, organismos e pactos." }
  ],
  subclasses: [
    { id: "assassino", name: "Assassino", classId: "marcial", value: 1.3, description: "Armas leves, furtividade em combate, agilidade e economia de ações." },
    { id: "tribal", name: "Tribal", classId: "marcial", value: 1.3, description: "Combate corpo a corpo, resistência na linha de frente e golpes pesados." },
    { id: "asceta", name: "Asceta", classId: "marcial", value: 1.3, description: "Combate sem equipamentos, usando a própria energia interna." },
    { id: "merki", name: "Merki", classId: "mistico", value: 1, description: "Marcas que causam dano ou efeitos e também auxiliam o grupo." },
    { id: "vigario", name: "Vigário", classId: "mistico", value: 1, description: "Suporte baseado na fé, cura, vida extra e proteção de aliados." },
    { id: "supressor", name: "Supressor", classId: "mistico", value: 1, description: "Ataques à distância, furtividade e controle de campo." },
    { id: "arcanista", name: "Arcanista", classId: "manipulador", value: 0.7, description: "Magia pura, eficiência de essência, contadores elementais e potencialização." },
    { id: "biomante", name: "Biomante", classId: "manipulador", value: 0.7, description: "Organismos vivos, venenos, furtividade natural e integração ao ambiente." },
    { id: "pactualista", name: "Pactualista", classId: "manipulador", value: 0.7, description: "Pactos com seres ou conceitos, poderes graduais e companheiros." }
  ]
};

/** Multiplicador de vida/stamina: agora pertence à SUBCLASSE (cada subclasse herda o valor da sua classe). */
export const CLASS_VALUE_FALLBACK = { marcial: 1.3, mistico: 1, manipulador: 0.7 };

export const COUNTER_DEFINITIONS = {
  veneno: { label: "Veneno", inverse: false, max: 100, stages: ["Normal", "Envenenado", "Tóxico", "Contagiado"] },
  radiante: { label: "Radiante/Luz", inverse: false, max: 100, stages: ["Normal", "Iluminado", "Êxtase Devocional", "Lunático pelo Sol"] },
  morte: { label: "Morte", inverse: false, max: 100, stages: ["Normal", "Necrose", "Morrendo", "Morto"] },
  quentura: { label: "Quentura", inverse: false, max: 150, stageMax: 100, stages: ["Normal", "Quente", "Superaquecendo", "Pegando Fogo"] },
  congelamento: { label: "Congelamento", inverse: false, max: 150, stageMax: 100, stages: ["Normal", "Resfriado", "Congelando", "Fora do Tempo"] },
  sangue: { label: "Sangue", inverse: true, max: 100, stages: ["Normal", "Vertigem Hemática", "Hemorragia", "Hipovolêmico", "Sem sangue"] },
  sombra: { label: "Sombra", inverse: true, max: 100, stages: ["Normal", "Despersonalização", "Esquecimento", "Mente Perdida", "Inexistente"] }
};

export const BLOOD_REGEN = { humano: 1, arctive: 1.25, ayaa: 1.2, amaldicoado: 0.8, draconato: 1.1 };
export const LIMB_FACTORS = {
  humano: { ombro: .012, braco: .020, antebraco: .017, mao: .011, pe: .017, perna: .050, coxa: .075, quadril: .031 },
  arctive: { ombro: .011, braco: .018, antebraco: .016, mao: .013, pe: .020, perna: .058, coxa: .070, quadril: .031 },
  ayaa: { ombro: .011, braco: .018, antebraco: .016, mao: .010, pe: .018, perna: .049, coxa: .070, quadril: .031 },
  amaldicoado: { ombro: .012, braco: .020, antebraco: .017, mao: .011, pe: .017, perna: .050, coxa: .075, quadril: .031 },
  draconato: { ombro: .013, braco: .022, antebraco: .018, mao: .012, pe: .020, perna: .053, coxa: .075, quadril: .033 }
};

/** Magias nível 1–9: sobrecarga e limiar de exaustão. O custo de essência é próprio de cada magia. */
export const SPELL_COSTS = {
  1: { essence: 10, overload: 1, threshold: 40 }, 2: { essence: 20, overload: 2, threshold: 39 },
  3: { essence: 30, overload: 3, threshold: 38 }, 4: { essence: 40, overload: 4, threshold: 37 },
  5: { essence: 50, overload: 6, threshold: 35 }, 6: { essence: 60, overload: 9, threshold: 32 },
  7: { essence: 70, overload: 13, threshold: 28 }, 8: { essence: 80, overload: 18, threshold: 23 },
  9: { essence: 90, overload: 24, threshold: 17 }
};

/** Legenda das marcações da ficha original. */
export const MARK_LEGEND = {
  V: { key: "learn", label: "Aprender", hint: "Precisa ser aprendida: ganha +1 nível ao aprender (0 → 1). Sem aprender, não pode ser usada." },
  I: { key: "practice", label: "Praticar", hint: "Precisa ser praticada: evolui por treino ou estudo, não por uso." },
  Y: { key: "extra", label: "Extra", hint: "Habilidade extra: oferece bônus em determinadas situações." },
  T: { key: "table", label: "Tabela T", hint: "Usa a tabela T: nível 1 = 10%, nível 2 = 18%, nível 3 = 25%, depois +5% por nível." },
  c: { key: "custom", label: "Livre", hint: "Aceita especializações personalizadas." },
  n: { key: "passive", label: "Passiva", hint: "Sem rolagem própria: soma bônus a outros testes ou valores." }
};

/** Texto das habilidades passivas, vindo da ficha original. */
export const PASSIVE_HINTS = {
  condicionamento: "Aumenta a stamina: +5 por nível.",
  constituicao: "Redução de dano pela tabela T (Física e Interna). Passiva.",
  defesa: "Ao defender, reduz o dano físico pela tabela T.",
  evasao: "Soma ao nível da CA para formar a Evasão. Passiva.",
  resistencia_magica: "Reduz dano de um elemento (uma especialização por elemento).",
  eficiencia_magica: "Reduz o custo de essência das magias (tabela T).",
  recuperacao_magica: "Regenera essência no descanso (tabela T).",
  recuperacao_sobrecarregada: "Regenera sobrecarga no descanso (tabela T).",
  essencia: "+10% da essência inicial por nível.",
  acerto_armado: "Bônus somado ao acerto com armas do tipo escolhido.",
  precisao_magica: "Bônus somado ao acerto das magias.",
  artilharia: "Bônus somado ao acerto de armas de veículo.",
  aprendizado: "Bônus somado aos testes de treino (perícias marcadas com I)."
};

const d = (id, name, attribute, marks = "", specs = []) => {
  const flags = Object.fromEntries(Object.values(MARK_LEGEND).map(entry => [entry.key, false]));
  for (const letter of marks) if (MARK_LEGEND[letter]) flags[MARK_LEGEND[letter].key] = true;
  const passive = flags.passive || !attribute;
  flags.passive = passive;
  return {
    id, name, attribute: attribute ?? null, marks, ...flags, specs,
    description: PASSIVE_HINTS[id] ?? ""
  };
};
const a = (id, name, duras) => ({ id, name, duras });
const p = (id, name, aracnoids) => ({ id, name, aracnoids });

export const SKILL_TREE = [
  p("sabio", "Caminho do Sábio", [
    a("deslocamento", "Deslocamento", [d("equitacao", "Equitação", "destreza", "V", []), d("navegacao", "Navegação", "sabedoria", "I", []), d("pilotagem", "Pilotagem", "destreza", "Vc", []), d("rota", "Rota", "inteligencia", "V", [])]),
    a("perceptivo", "Perceptivo", [d("criptografia", "Criptografia", "inteligencia", "V", []), d("investigacao", "Investigação", "inteligencia", "", []), d("memoria", "Memória", "inteligencia", "Y", []), d("percepcao", "Percepção", "sabedoria", "", ["Visual","Auditiva","Tato","Intuitiva"]), d("rastrear", "Rastrear", "sabedoria", "VI", [])]),
    a("sobrevivencia", "Sobrevivência", [d("caca", "Caça", "sabedoria", "V", []), d("herbalismo", "Herbalismo", "sabedoria", "V", []), d("sobrevivencia", "Sobrevivência", "sabedoria", "V", ["Abrigo","Procura","Orientação","Preparação de Emergência"]), d("tratar_animais", "Tratar animais", "sabedoria", "V", [])])
  ]),
  p("visionario", "Caminho do Visionário", [
    a("conhecimento_1", "Conhecimento I", [d("aprendizado", "Aprendizado", "inteligencia", "Yn", []), d("ciencia", "Ciência", "inteligencia", "V", []), d("historia", "História", "inteligencia", "I", []), d("natureza", "Natureza", "sabedoria", "", []), d("religiao", "Religião", "inteligencia", "VI", ["Própria","Divina","Clero"])]),
    a("conhecimento_2", "Conhecimento II", [d("arcano", "Arcano", "inteligencia", "I", []), d("engenharia", "Engenharia", "inteligencia", "VIc", []), d("linguistica", "Linguística", "inteligencia", "I", []), d("tecnologia", "Tecnologia", "inteligencia", "Vc", [])]),
    a("profissao", "Profissão", [d("carpintaria", "Carpintaria", "inteligencia", "VIc", []), d("costura", "Costura", "destreza", "Vc", []), d("eletronica", "Eletrônica", "inteligencia", "Vc", []), d("ferraria", "Ferraria", "forca", "V", []), d("mecanica", "Mecânica", "inteligencia", "Vc", []), d("profissao_livre", "Profissão", "inteligencia", "VIc", [])])
  ]),
  p("filosofia", "Caminho da Filosofia", [
    a("capacidades_fisicas", "Capacidades físicas", [d("acrobacia", "Acrobacia", "destreza", "", []), d("atletismo", "Atletismo", "forca", "", ["Agilidade","Arremesso/Lançamento","Corrida","Escalada","Natação","Salto"]), d("furtividade", "Furtividade", "destreza", "", []), d("iniciativa", "Iniciativa", "sabedoria", "", []), d("prestidigitacao", "Prestidigitação", "destreza", "", ["Precisão","Agilidade","Ocultação"]), d("reflexo", "Reflexo", "destreza", "", [])]),
    a("social_1", "Social I", [d("diplomacia", "Diplomacia", "carisma", "V", []), d("etiqueta", "Etiqueta", "carisma", "V", []), d("intimidacao", "Intimidação", "carisma", "", []), d("persuasao", "Persuasão", "carisma", "", [])]),
    a("social_2", "Social II", [d("atuacao", "Atuação", "carisma", "", []), d("autocontrole", "Autocontrole", "vontade", "", []), d("blefe", "Blefe", "carisma", "", []), d("disfarce", "Disfarce", "carisma", "", []), d("dissimulacao", "Dissimulação", "carisma", "", [])])
  ]),
  p("guerra", "Caminho da Guerra", [
    a("combatente", "Combatente", [d("acerto_armado", "Acerto Armado", "destreza", "cn", ["Arma Curta","Arma Média","Arma Grande","Arma de Arremesso","Disparo Manual","Disparo Mecânico","Arma de Fogo Curta","Arma de Fogo Média","Arma de Fogo de Precisão","Catalizador"]), d("desarmado", "Desarmado", "destreza", "c", ["Grappling","Peso"]), d("desarme", "Desarme", "destreza", "", []), d("fintas", "Fintas", "destreza", "", []), d("improvisado", "Improvisado", "destreza", "", [])]),
    a("resistencia", "Resistência", [d("condicionamento", "Condicionamento", null, "n", []), d("constituicao", "Constituição", "constituicao", "Tn", ["Física","Interna"]), d("defesa", "Defesa", "forca", "Tn", []), d("evasao", "Evasão", "destreza", "n", []), d("resistencia_magica", "Resistência mágica", "constituicao", "Tcn", [])])
  ]),
  p("genio", "Caminho do Gênio", [
    a("estrategista_1", "Estrategista I", [d("duelo", "Duelo", "destreza", "Y", []), d("emboscada", "Emboscada", "destreza", "Y", []), d("leitura", "Leitura", "sabedoria", "", ["Fraqueza","Estratégia","Condicionamento","Antecipação"])]),
    a("estrategista_2", "Estrategista II", [d("artilharia", "Artilharia", "destreza", "Vn", []), d("cerco", "Cerco", "inteligencia", "VIY", []), d("flanqueamento", "Flanqueamento", "sabedoria", "Y", []), d("montaria", "Montaria", "destreza", "V", [])]),
    a("medico", "Médico", [d("analise_medica", "Análise médica", "sabedoria", "V", []), d("cirurgia", "Cirurgia", "destreza", "V", []), d("epidemiologia", "Epidemiologia", "sabedoria", "VI", []), d("primeiros_socorros", "Primeiros socorros", "sabedoria", "VI", [])])
  ]),
  p("eterio", "Caminho Etéreo", [
    a("magia", "Magia", [d("concentracao_magica", "Concentração mágica", "vontade", "", []), d("eficiencia_magica", "Eficiência mágica", "inteligencia", "Tn", []), d("essencia", "Essência", null, "n", []), d("forca_magica", "Força mágica", "vontade", "", []), d("precisao_magica", "Precisão mágica", "destreza", "n", []), d("recuperacao_magica", "Recuperação mágica", "constituicao", "Tn", []), d("recuperacao_sobrecarregada", "Recuperação Sobrecarregada", "constituicao", "Tn", [])])
  ])
];

export const TREE_INDEX = (() => {
  const pias = {}, aracnoids = {}, duras = {};
  for (const pia of SKILL_TREE) {
    pias[pia.id] = pia;
    for (const ara of pia.aracnoids) {
      aracnoids[ara.id] = { ...ara, piaId: pia.id };
      for (const dura of ara.duras) duras[dura.id] = { ...dura, piaId: pia.id, araId: ara.id };
    }
  }
  return { pias, aracnoids, duras };
})();

export function defaultSkillTree() {
  return {
    pias: Object.fromEntries(Object.keys(TREE_INDEX.pias).map(id => [id, { level: 1 }])),
    aracnoids: Object.fromEntries(Object.keys(TREE_INDEX.aracnoids).map(id => [id, { level: 0, successPoints: 0, attempts: 0, webUses: 0, lastWebRecovery: 0 }])),
    duras: Object.fromEntries(Object.keys(TREE_INDEX.duras).map(id => [id, {
      level: 0, successPoints: 0, stress: 0, upgradeInvestment: 0, specs: {}, levelHistory: {}, redoLevels: {}, trainedAt: 0
    }])),
    attempts: 0, greatSuccesses: [], pendingSuccesses: []
  };
}

export function defaultCounters() {
  return Object.fromEntries(Object.entries(COUNTER_DEFINITIONS).map(([key, data]) => [key, {
    value: data.inverse ? 100 : 0, max: data.max, rounds: 0, held: false,
    // Aspectos numéricos: o máximo é calculado (raça e talentos); `maxOverride` é o ajuste manual opcional (0 = sem ajuste).
    ...(ASPECT_MAX_KEYS.includes(key) ? { maxOverride: 0 } : {}),
    ...(key === "morte" ? { testSeconds: 0, treated: false } : {}),
    ...(key === "quentura" ? { constitutionChecks: 0, testDcOverride: 0, organFailureTested: false } : {}),
    ...(key === "congelamento" ? { exhaustionAwarded: 0, actionBlocked: false } : {}),
    ...(key === "sangue" ? { constitutionChecks: 0, testDcOverride: 0, testedAtHypovolemia: false } : {})
  }]));
}
