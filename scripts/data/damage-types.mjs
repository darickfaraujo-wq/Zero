/** Tipos de dano padrão (os do D&D). O compêndio "Zero | Tipos de dano" é preenchido a partir desta lista. */
export const DEFAULT_DAMAGE_TYPES = [
  { id: "acido", name: "Ácido", physical: false, icon: "icons/magic/acid/projectile-smoke-glowing.webp" },
  { id: "contundente", name: "Contundente", physical: true, icon: "icons/skills/melee/unarmed-punch-fist.webp" },
  { id: "cortante", name: "Cortante", physical: true, icon: "icons/skills/melee/blade-tip-chipped-blood-red.webp" },
  { id: "eletrico", name: "Elétrico", physical: false, icon: "icons/magic/lightning/bolt-blue.webp" },
  { id: "energetico", name: "Energético", physical: false, icon: "icons/magic/light/beam-rays-magenta.webp" },
  { id: "fogo", name: "Fogo", physical: false, icon: "icons/magic/fire/flame-burning-hand-orange.webp" },
  { id: "frio", name: "Frio", physical: false, icon: "icons/magic/water/snowflake-ice-blue.webp" },
  { id: "necrotico", name: "Necrótico", physical: false, icon: "icons/magic/death/skull-horned-worn-fire-blue.webp" },
  { id: "perfurante", name: "Perfurante", physical: true, icon: "icons/skills/ranged/arrow-flying-broadhead-metal.webp" },
  { id: "psiquico", name: "Psíquico", physical: false, icon: "icons/magic/control/hypnosis-mesmerism-eye.webp" },
  { id: "radiante", name: "Radiante", physical: false, icon: "icons/magic/holy/projectiles-blades-salvo-yellow.webp" },
  { id: "trovejante", name: "Trovejante", physical: false, icon: "icons/magic/sonic/explosion-shock-wave-teal.webp" },
  { id: "venenoso", name: "Venenoso", physical: false, icon: "icons/magic/unholy/strike-body-explode-disintegrate.webp" }
];

/** Texto livre antigo ("fisico", "Cortante"…) → identificador. Vazio = sem tipo. */
export function damageTypeId(text) {
  const key = String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  if (!key || key === "fisico") return "";
  const alias = { relampago: "eletrico", forca: "energetico", gelo: "frio", veneno: "venenoso", trovao: "trovejante" };
  return alias[key] ?? key;
}
