/**
 * Renderizador Handlebars mínimo (só o subconjunto usado pelos templates do Zero), para validar
 * os templates sem o Foundry: if/else if/unless/each/else, eq, @root, ../, @last/@index, {{{raw}}}.
 */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const partialSource = path => fs.readFileSync(ROOT + path.replace(/^systems\/zero\//, ""), "utf8");
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));

function tokenize(source) {
  const tokens = [];
  const re = /\{\{(!--[\s\S]*?--|![\s\S]*?|\{[\s\S]*?\}|[#/]?[^{}]*?)\}\}/g;
  let last = 0, m;
  while ((m = re.exec(source))) {
    if (m.index > last) tokens.push({ type: "text", value: source.slice(last, m.index) });
    let body = m[1];
    if (body.startsWith("!")) { /* comentário */ }
    else if (body.startsWith("{")) tokens.push({ type: "raw", value: body.slice(1).replace(/\}$/, "").trim() });
    else if (body.startsWith(">")) tokens.push({ type: "partial", value: body.slice(1).trim().replace(/^["']|["']$/g, "") });
    else if (body.startsWith("#")) { const [name, ...rest] = splitArgs(body.slice(1).trim()); tokens.push({ type: "open", name, args: rest }); }
    else if (body.startsWith("/")) tokens.push({ type: "close", name: body.slice(1).trim() });
    else if (/^else\b/.test(body.trim())) { const rest = body.trim().slice(4).trim(); { const parts = rest ? splitArgs(rest) : null; if (parts?.[0] === "if") parts.shift(); tokens.push({ type: "else", args: parts?.length ? parts : null }); } }
    else tokens.push({ type: "var", value: body.trim() });
    last = re.lastIndex; if (source[last] === "}" && m[0].startsWith("{{{")) { last++; re.lastIndex = last; }
  }
  if (last < source.length) tokens.push({ type: "text", value: source.slice(last) });
  return tokens;
}

function splitArgs(text) {
  const out = []; let depth = 0, quote = null, cur = "";
  for (const ch of text) {
    if (quote) { cur += ch; if (ch === quote) quote = null; continue; }
    if (ch === "'" || ch === "\"") { quote = ch; cur += ch; continue; }
    if (ch === "(") depth++; if (ch === ")") depth--;
    if (/\s/.test(ch) && depth === 0) { if (cur) out.push(cur); cur = ""; } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

function parse(tokens) {
  let i = 0;
  const block = closer => {
    const nodes = [];
    while (i < tokens.length) {
      const t = tokens[i];
      if (t.type === "close") { if (closer && t.name !== closer) throw new Error(`Fechamento {{/${t.name}}} inesperado (esperado ${closer})`); return { nodes, closedBy: t }; }
      if (t.type === "else") return { nodes, elseToken: t };
      i++;
      if (t.type === "open") {
        const node = { type: "block", name: t.name, args: t.args, branches: [] };
        let current = { cond: t.args, body: null };
        for (;;) {
          const res = block(t.name);
          current.body = res.nodes; node.branches.push(current);
          if (res.elseToken) { const e = res.elseToken; i++; current = { cond: e.args, body: null, isElse: true }; continue; }
          i++; break;
        }
        nodes.push(node);
      } else nodes.push(t);
    }
    if (closer) throw new Error(`Bloco {{#${closer}}} não fechado`);
    return { nodes };
  };
  return block(null).nodes;
}

const lookup = (scope, expr, report) => {
  if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
  if (/^(['"]).*\1$/.test(expr)) return expr.slice(1, -1);
  if (expr === "true") return true; if (expr === "false") return false;
  if (expr.startsWith("(")) {
    const [fn, ...args] = splitArgs(expr.slice(1, -1));
    const values = args.map(arg => lookup(scope, arg, report));
    if (fn === "eq") return values[0] === values[1];
    throw new Error(`Helper desconhecido: ${fn}`);
  }
  if (expr === "this" || expr === ".") return scope.ctx;
  if (expr === "@last") return scope.last; if (expr === "@first") return scope.index === 0; if (expr === "@index") return scope.index;
  let s = scope, path = expr;
  if (path.startsWith("@root")) { s = scope.root; path = path.slice(5).replace(/^\./, ""); }
  while (path.startsWith("../")) { s = s.parent ?? s; path = path.slice(3); }
  if (!path) return s.ctx;
  let value = s.ctx;
  const parts = path.split(".");
  for (let k = 0; k < parts.length; k++) {
    if (value === undefined || value === null) { report?.(expr); return undefined; }
    if (!(parts[k] in Object(value))) { if (k === 0 || true) report?.(expr); return undefined; }
    value = value[parts[k]];
  }
  return value;
};

const truthy = value => Array.isArray(value) ? value.length > 0 : Boolean(value);

function render(nodes, scope, out, report) {
  for (const node of nodes) {
    if (node.type === "text") out.push(node.value);
    else if (node.type === "var") out.push(esc(lookup(scope, node.value, report)));
    else if (node.type === "raw") out.push(String(lookup(scope, node.value, report) ?? ""));
    else if (node.type === "partial") render(parse(tokenize(partialSource(node.value))), scope, out, report);
    else if (node.type === "block") {
      if (node.name === "if" || node.name === "unless") {
        for (const branch of node.branches) {
          const cond = branch.isElse && !branch.cond ? true : (() => { const v = truthy(lookup(scope, branch.cond.join(" "), report)); return node.name === "unless" && !branch.isElse ? !v : v; })();
          if (cond) { render(branch.body, scope, out, report); break; }
        }
      } else if (node.name === "each") {
        const list = lookup(scope, node.args.join(" "), report);
        const items = Array.isArray(list) ? list : list && typeof list === "object" ? Object.values(list) : [];
        if (!items.length) { const el = node.branches.find(b => b.isElse); if (el) render(el.body, scope, out, report); }
        else items.forEach((item, index) => render(node.branches[0].body, { ctx: item, parent: scope, root: scope.root, index, last: index === items.length - 1 }, out, report));
      } else throw new Error(`Bloco desconhecido: ${node.name}`);
    }
  }
}

export function renderTemplate(source, data) {
  const undefinedPaths = new Map();
  const root = { ctx: data, parent: null, root: null }; root.root = root;
  const out = [];
  render(parse(tokenize(source)), root, out, path => undefinedPaths.set(path, (undefinedPaths.get(path) ?? 0) + 1));
  return { html: out.join(""), undefinedPaths };
}
