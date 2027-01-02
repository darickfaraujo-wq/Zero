/**
 * Animação e cor de cada magia e equipamento oficial (pelo nome). Cada entrada: { preset, color, effect? }.
 * `preset`/`color` valem para as atividades de ataque, dano e salvaguarda; `effect` é a animação das atividades de efeito encadeadas
 * (padrão: pulso, na mesma cor); `activities` troca a animação de uma atividade pelo id. Itens que só têm marca/efeito usam o próprio `preset`. Lógica pura.
 */
// mesma chave das tabelas de official-items.mjs: "Orbe de Fogo" → "orbe-de-fogo"
const key = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const HEAL = "#5be08a", ICE = "#7fd4ff", FIRE = "#ff7a1a", SPARK = "#fff04d", NECRO = "#9b59d0", ACID = "#6bdc3b", STEEL = "#dfe6ee", GUN = "#ffe6a8";

export const OFFICIAL_ANIMATIONS = {
  // Magias (damage/save/attack)
  "choque": { preset: "beam", color: SPARK },
  "conducao": { preset: "beam", color: "#8be9ff" },
  "corrosao": { preset: "bolt", color: ACID },
  "impacto": { preset: "burst", color: "#b8c7ff", effect: "pulse" },
  "orbe-de-fogo": { preset: "bolt", color: FIRE },
  "raio-de-gelo": { preset: "beam", color: ICE },
  "resfriamento": { preset: "burst", color: "#a8e6ff" },
  "projetil-necrosado": { preset: "bolt", color: NECRO, activities: { necrose: "pulse" } }, // a necrose é por rodada: pulso no alvo
  "torre-de-fogo": { preset: "burst", color: "#ff5a1a" },
  "area-congelada": { preset: "burst", color: ICE },
  "breu": { preset: "burst", color: "#6a3f9a" },
  "imobilizar": { preset: "pulse", color: "#b08cff" },
  "selar-magia": { preset: "nova", color: "#7aa7ff" },
  "silencio": { preset: "nova", color: "#9aa5c8" },
  // Desenhos (marcas): efeito no alvo ou onda para as de área
  "agilidade": { preset: "pulse", color: "#7be0c3" }, "anjo-da-guarda": { preset: "pulse", color: "#ffe9a8" }, "cura-hipotetica": { preset: "pulse", color: "#5be08a" },
  "direcionamento": { preset: "pulse", color: "#8fb8ff" }, "duplicata": { preset: "pulse", color: "#c9a0ff" }, "falsa-coragem": { preset: "pulse", color: "#ff9a5a" },
  "falso-acerto": { preset: "pulse", color: "#ffd27a" }, "falso-impulso": { preset: "pulse", color: "#7fe0ff" }, "falso-vigor": { preset: "pulse", color: "#ff7a7a" },
  "fortificacao": { preset: "pulse", color: "#cfc6bb" }, "furacao": { preset: "nova", color: "#bfe6ff" }, "impulso": { preset: "pulse", color: "#ffd24d" },
  "inevitabilidade": { preset: "pulse", color: "#b04bd0" }, "localizacao-espacial": { preset: "pulse", color: "#6bb6ff" }, "municao-explosiva": { preset: "pulse", color: FIRE, activities: { explosiva: "burst" } },
  "relampago": { preset: "pulse", color: SPARK, activities: { raio: "beam" } }, "segundo-acerto": { preset: "pulse", color: "#ffcf5a" }, "superaquecimento": { preset: "pulse", color: "#ff4a1a", activities: { calor: "burst" } },
  "um-quarto": { preset: "pulse", color: "#e6e6e6" }, "vantagem-fisica": { preset: "pulse", color: "#ffa86b" }, "velocidade": { preset: "pulse", color: "#6fe3ff" },
  "voo-parcial": { preset: "pulse", color: "#bfe9ff" }, "area-de-protecao": { preset: "nova", color: "#7fb6ff" },
  // Equipamentos
  "arma-curta": { preset: "slash", color: "#e8eef5" }, "arma-media": { preset: "slash", color: STEEL }, "arma-grande": { preset: "slash", color: "#b8c4d2" },
  "catalizador": { preset: "slash", color: "#b88cff" }, "arma-de-arremesso": { preset: "projectile", color: "#e0d4b8" },
  "disparo-manual": { preset: "arrow", color: "#e0c89a" }, "disparo-mecanico": { preset: "arrow", color: "#cfd8e0" },
  "arma-de-fogo-curta": { preset: "tracer", color: GUN }, "arma-de-fogo-media": { preset: "tracer", color: "#ffd27a" }, "arma-de-fogo-de-precisao": { preset: "tracer", color: "#e8f4ff" },
  "escudo-pequeno": { preset: "nova", color: "#9fc3ff" }, "escudo-medio": { preset: "nova", color: "#9fc3ff" }, "escudo-grande": { preset: "nova", color: "#9fc3ff" }
};

/** Entrada do item pelo nome (variantes como «Arma De Fogo Curta (pré-definição 2)» usam a da arma-base). */
export function animationEntry(name) {
  const id = key(name);
  if (OFFICIAL_ANIMATIONS[id]) return OFFICIAL_ANIMATIONS[id];
  const base = Object.keys(OFFICIAL_ANIMATIONS).filter(entry => id.startsWith(`${entry}-`)).sort((a, b) => b.length - a.length)[0];
  return base ? OFFICIAL_ANIMATIONS[base] : null;
}

// Talentos de cura e vida (cor verde/dourada), por nome
Object.assign(OFFICIAL_ANIMATIONS, {
  "acrescimo": { preset: "pulse", color: "#ffe9a8" }, "cicatrizacao-leve": { preset: "pulse", color: HEAL }, "cirurgia-relampago": { preset: "pulse", color: HEAL },
  "curativo-reforcado": { preset: "pulse", color: "#8be9b0" }, "reanimar": { preset: "pulse", color: "#ffe9a8" }, "remendar": { preset: "pulse", color: HEAL },
  "repouso-cuidado": { preset: "pulse", color: "#8be9b0" }, "sutura": { preset: "pulse", color: HEAL }, "dano-furtivo": { preset: "slash", color: "#c9a0ff" },
  "inspiracao": { preset: "pulse", color: "#ffe9a8" }, "caminho-arcano": { preset: "pulse", color: "#b88cff" }, "arma-de-ocasiao": { preset: "pulse", color: "#cfc6bb" },
  "armadilha-improvisada": { preset: "burst", color: "#d8b46a", effect: "pulse" }
});

/** Animações de fantasia por item (trocam só a animação; a cor continua a da tabela acima). */
const PRESET_OVERRIDES = {
  "choque": "lightning", "conducao": "lightning", "corrosao": "acid", "impacto": "shockwave", "orbe-de-fogo": "fireball", "raio-de-gelo": "frostray", "resfriamento": "iceburst",
  "projetil-necrosado": "missiles", "torre-de-fogo": "firepillar", "area-congelada": "iceburst", "breu": "tar", "imobilizar": "chains", "selar-magia": "seal", "silencio": "silence",
  "cura-hipotetica": "heal", "falso-vigor": "heal", "anjo-da-guarda": "bless", "agilidade": "haste", "velocidade": "haste", "impulso": "haste", "falso-impulso": "haste", "vantagem-fisica": "haste",
  "fortificacao": "barrier", "area-de-protecao": "barrier", "furacao": "wind", "voo-parcial": "wind", "falsa-coragem": "arcane", "falso-acerto": "arcane", "segundo-acerto": "arcane",
  "direcionamento": "arcane", "duplicata": "arcane", "localizacao-espacial": "arcane", "um-quarto": "arcane", "inevitabilidade": "necro",
  "escudo-pequeno": "barrier", "escudo-medio": "barrier", "escudo-grande": "barrier",
  "acrescimo": "bless", "inspiracao": "bless", "caminho-arcano": "arcane", "armadilha-improvisada": "trap",
  "cicatrizacao-leve": "heal", "cirurgia-relampago": "heal", "curativo-reforcado": "heal", "reanimar": "heal", "remendar": "heal", "repouso-cuidado": "heal", "sutura": "heal"
};
for (const [id, preset] of Object.entries(PRESET_OVERRIDES)) if (OFFICIAL_ANIMATIONS[id]) OFFICIAL_ANIMATIONS[id] = { ...OFFICIAL_ANIMATIONS[id], preset };
OFFICIAL_ANIMATIONS["relampago"] = { ...OFFICIAL_ANIMATIONS["relampago"], activities: { raio: "lightning" } };
OFFICIAL_ANIMATIONS["projetil-necrosado"] = { ...OFFICIAL_ANIMATIONS["projetil-necrosado"], activities: { necrose: "necro" } };

/** Som de cada item (ids de vfx/sounds.mjs); o que não está aqui usa o som da própria animação. */
export const OFFICIAL_SOUNDS = {
  // Magias
  "choque": "thunder", "conducao": "electro", "corrosao": "acid", "impacto": "force", "orbe-de-fogo": "fireball", "raio-de-gelo": "frostray", "resfriamento": "ice",
  "projetil-necrosado": "necro", "torre-de-fogo": "fire", "area-congelada": "ice", "breu": "tar", "imobilizar": "bind", "selar-magia": "seal", "silencio": "hush",
  // Desenhos (marcas)
  "agilidade": "haste", "velocidade": "haste", "impulso": "haste", "falso-impulso": "haste", "cura-hipotetica": "heal", "falso-vigor": "heal", "anjo-da-guarda": "holy",
  "fortificacao": "shield", "area-de-protecao": "shield", "furacao": "wind", "voo-parcial": "wind", "relampago": "thunder", "superaquecimento": "fire", "municao-explosiva": "boom",
  "falsa-coragem": "arcane", "falso-acerto": "arcane", "segundo-acerto": "arcane", "direcionamento": "arcane", "duplicata": "arcane", "inevitabilidade": "necro",
  "localizacao-espacial": "arcane", "um-quarto": "arcane", "vantagem-fisica": "haste",
  // Equipamentos e talentos
  "escudo-pequeno": "shield", "escudo-medio": "shield", "escudo-grande": "shield",
  "acrescimo": "heal", "cicatrizacao-leve": "heal", "cirurgia-relampago": "heal", "curativo-reforcado": "heal", "reanimar": "heal", "remendar": "heal", "repouso-cuidado": "heal", "sutura": "heal",
  "armadilha-improvisada": "trap", "inspiracao": "holy", "caminho-arcano": "arcane"
};
const soundEntry = name => { const id = key(name); return OFFICIAL_SOUNDS[id] ?? Object.entries(OFFICIAL_SOUNDS).filter(([entry]) => id.startsWith(`${entry}-`)).sort((a, b) => b[0].length - a[0].length)[0]?.[1] ?? ""; };

const ANIMATABLE = ["attack", "damage", "save", "heal", "effect"]; // utilidades (só rolam) não animam

/** Grava a animação e a cor nas atividades do item oficial (sem sobrescrever uma animação já escolhida). */
export function applyOfficialAnimation(name, item) {
  const entry = animationEntry(name), activities = item?.system?.activities;
  if (!entry || !activities) return item;
  const hasMain = Object.values(activities).some(activity => ["attack", "damage", "save"].includes(activity?.type));
  for (const activity of Object.values(activities)) {
    if (!ANIMATABLE.includes(activity?.type) || activity.animation?.preset) continue;
    const preset = entry.activities?.[activity.id] ?? (activity.type === "effect" || activity.type === "heal" ? (hasMain ? entry.effect ?? "pulse" : entry.preset) : entry.preset);
    const chained = (activity.type === "effect" || activity.type === "heal") && hasMain; // efeito encadeado a um ataque/dano: sem som próprio (o som é o do ataque)
    activity.animation = { preset, sound: chained ? "none" : soundEntry(name), customColor: true, color: entry.color };
  }
  return item;
}

/** O que a importação grava numa atividade oficial: serve para saber se o mestre trocou a animação, a cor ou o som. */
export function officialDefault(name, activity) {
  const entry = animationEntry(name);
  if (!entry) return null;
  const chained = activity?.type === "effect" || activity?.type === "heal";
  return { presets: [entry.activities?.[activity?.id] ?? entry.preset, chained ? entry.effect ?? "pulse" : entry.preset], color: entry.color, sounds: ["none", soundEntry(name)] };
}
