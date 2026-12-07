/**
 * Utilitários puros (sem dependência do Foundry), para poderem ser testados no Node.
 */
export const n = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
export const integer = (value, fallback = 0) => Math.floor(n(value, fallback));
export const clamp = (value, min, max) => Math.min(Math.max(n(value), min), max);
export const signed = value => `${n(value) >= 0 ? "+" : ""}${n(value)}`;
export const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));

const HTML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" };
/** Escapa qualquer texto antes de entrar em HTML de chat ou diálogo. */
export const esc = value => String(value ?? "").replace(/[&<>"']/g, char => HTML_ESCAPES[char]);

/** Normaliza texto para comparação: sem acento, minúsculo, só letras e números. */
export const slug = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");

const isPlainObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

/** Mescla `current` sobre `base` (objetos simples); arrays e valores de `current` substituem os de `base`. */
export function mergeDefaults(base, current) {
  const result = clone(base) ?? {};
  if (!isPlainObject(current)) return result;
  for (const [key, value] of Object.entries(current)) {
    if (isPlainObject(value) && isPlainObject(result[key])) result[key] = mergeDefaults(result[key], value);
    else if (value !== undefined) result[key] = clone(value);
  }
  return result;
}

/** Tabela T das perícias: 10%, 18%, 25% e +5% por nível a partir do 4. */
export function tableT(level) {
  const l = Math.max(0, integer(level));
  return l < 1 ? 0 : l === 1 ? 10 : l === 2 ? 18 : l === 3 ? 25 : 25 + 5 * (l - 3);
}

export const modifier = value => Math.floor((n(value, 10) - 10) / 2);

/** Nome de especialização seguro para ser chave de objeto (sem pontos nem prefixos especiais). */
export const specKey = value => String(value ?? "").replace(/[.\u0000]/g, " ").replace(/^[-=]+/, "").replace(/\s+/g, " ").trim().slice(0, 60);

/**
 * Gera um update "plano" do Foundry que transforma `before` em `after`, INCLUINDO as remoções
 * (chaves "-=") que um update recursivo comum não faz. Evita lixo antigo em objetos como levelHistory.
 */
export function objectUpdate(prefix, before, after, out = {}) {
  const old = isPlainObject(before) ? before : {};
  const next = isPlainObject(after) ? after : {};
  for (const key of Object.keys(old)) if (!(key in next)) out[`${prefix}.-=${key}`] = null;
  for (const [key, value] of Object.entries(next)) {
    const path = `${prefix}.${key}`;
    if (isPlainObject(value)) {
      if (isPlainObject(old[key])) objectUpdate(path, old[key], value, out);
      else out[path] = clone(value);
    } else if (JSON.stringify(old[key]) !== JSON.stringify(value)) out[path] = clone(value);
  }
  return out;
}

/**
 * Interpreta um valor digitado: "+10"/"-5" somam ao valor atual (relativo); "30" define o valor (absoluto).
 * Retorna null se o texto não for um número.
 */
export function parseAdjust(text, current = 0) {
  const raw = String(text ?? "").trim().replace(",", ".").replace(/[−–]/g, "-").replace(/\s+/g, "");
  if (!raw) return null;
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  return /^[+-]/.test(raw) ? { relative: true, delta: value, value: n(current) + value } : { relative: false, delta: value - n(current), value };
}
