/** Mini-Foundry para testes: só o suficiente para carregar o sistema e exercitar a classe do ator. */
export const log = { chat: [], warn: [], error: [], info: [], hooks: {}, sheets: [], notes: [] };
export const rollQueue = [];

/** Operador de exclusão do v14 (`foundry.data.operators.ForcedDeletion`). */
export class StubForcedDeletion { static create() { return new StubForcedDeletion(); } }
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value) && !(value instanceof StubForcedDeletion);

/** Aplica um valor como o update do Foundry: objetos são MESCLADOS (chave ausente não apaga); só ForcedDeletion e "-=chave" removem. */
const mergeInto = (target, key, value) => {
  if (key.startsWith("-=")) { delete target[key.slice(2)]; return; }
  if (value instanceof StubForcedDeletion) { delete target[key]; return; }
  if (isObject(value)) {
    if (!isObject(target[key])) target[key] = {};
    for (const [childKey, child] of Object.entries(value)) mergeInto(target[key], childKey, child);
  } else target[key] = JSON.parse(JSON.stringify(value ?? null));
};
const setPath = (object, path, value) => {
  const keys = path.split(".");
  let node = object;
  for (let i = 0; i < keys.length - 1; i++) { node[keys[i]] ??= {}; node = node[keys[i]]; }
  mergeInto(node, keys.at(-1), value);
};

class Field { constructor(a, b) { this.options = b ?? a ?? {}; this.initial = this.options.initial; } }
class SchemaField extends Field { constructor(fields) { super({}); this.fields = fields; } }
class ArrayField extends Field { constructor(element, options) { super(options); this.element = element; } }
class ObjectField extends Field {}
export const defaultsFromSchema = schema => {
  const out = {};
  for (const [key, field] of Object.entries(schema)) {
    if (field instanceof SchemaField) out[key] = defaultsFromSchema(field.fields);
    else if (typeof field.initial === "function") out[key] = field.initial();
    else if (field instanceof ArrayField) out[key] = [];
    else if (field instanceof ObjectField) out[key] = {};
    else out[key] = field.initial ?? (field.constructor.name === "StringField" ? "" : 0);
  }
  return out;
};

class StubRoll {
  constructor(formula, data = {}) { this.formula = formula; this.data = data; }
  async evaluate() {
    const match = String(this.formula).replace(/\s/g, "").match(/^(\d+)d(\d+)$/);
    if (match) {
      const [count, faces] = [Number(match[1]), Number(match[2])];
      const results = Array.from({ length: count }, () => ({ result: rollQueue.length ? rollQueue.shift() : Math.min(faces, 10) }));
      this.dice = [{ results }]; this.total = results.reduce((sum, r) => sum + r.result, 0);
    } else { this.dice = []; this.total = rollQueue.length ? rollQueue.shift() : 5; }
    return this;
  }
}

/** `expandObject` do Foundry: "a.b.c": 1 → { a: { b: { c: 1 } } }. */
export const expandFlat = flat => {
  const out = {};
  for (const [path, value] of Object.entries(flat ?? {})) {
    const keys = path.split(".");
    let node = out;
    for (const key of keys.slice(0, -1)) node = node[key] ??= {};
    node[keys.at(-1)] = value;
  }
  return out;
};

export class StubDocument {
  get isActive() { return !["talent", "spell"].includes(this.type) || !(Number(this.system?.cost) > 0) || Boolean(this.system?.learned); }
  constructor(data = {}) {
    this.id = data.id ?? Math.random().toString(36).slice(2, 10);
    this.name = data.name ?? "Teste"; this.type = data.type; this.img = data.img ?? "";
    this.system = data.system; this._source = { system: JSON.parse(JSON.stringify(data.system)) };
    this.isOwner = true; this.parent = data.parent ?? null; this.uuid = `${data.kind ?? "Actor"}.${this.id}`;
    this.items = { contents: [], get: id => this.items.contents.find(item => item.id === id), [Symbol.iterator]() { return this.contents[Symbol.iterator](); } };
    this.updates = [];
  }
  getRollData() { return {}; }
  prepareDerivedData() {}
  testUserPermission() { return true; }
  async update(changes) {
    this.updates.push(changes);
    for (const [path, value] of Object.entries(changes)) {
      if (path === "name") this.name = value; else if (path === "img") this.img = value;
      else if (path.startsWith("system.") || path === "system") { setPath(this._source, path, value); setPath(this, path, value); }
    }
    this.system = JSON.parse(JSON.stringify(this._source.system));
    this.prepareDerivedData();
    return this;
  }
  updateSource(changes) { return changes; }
  async _preCreate() { return true; }
  async _preUpdate() { return true; }
  async createEmbeddedDocuments(kind, list) {
    const out = list.map(data => { const item = new StubDocument({ ...data, kind: "Item", system: data.system ?? {}, parent: this }); item.update = StubDocument.prototype.update.bind(item); item.delete = async () => { this.items.contents = this.items.contents.filter(entry => entry !== item); this.prepareDerivedData(); }; return item; });
    this.items.contents.push(...out); this.prepareDerivedData(); return out;
  }
}

export function installFoundry() {
  const g = globalThis;
  const Hooks = { once: (name, fn) => (log.hooks[name] ??= []).push(fn), on: (name, fn) => (log.hooks[name] ??= []).push(fn) };
  class ChatMessageStub { static getSpeaker() { return {}; } static async create(data) { log.chat.push(data); return data; } }
  const fields = {};
  for (const name of ["NumberField", "StringField", "BooleanField", "HTMLField"]) fields[name] = { [name]: class extends Field {} }[name];
  Object.assign(fields, { SchemaField, ArrayField, ObjectField });
  g.foundry = {
    documents: { Actor: StubDocument, Item: StubDocument, ChatMessage: ChatMessageStub, collections: {} },
    abstract: { TypeDataModel: class { static migrateData(source) { return source; } } },
    data: { fields, operators: { ForcedDeletion: StubForcedDeletion } }, dice: { Roll: StubRoll },
    applications: {
      api: { HandlebarsApplicationMixin: Base => class extends Base {}, DialogV2: { wait: async () => null } },
      sheets: {
        ActorSheetV2: class { static DEFAULT_OPTIONS = {}; constructor(options) { this.document = options?.document; } get actor() { return this.document; } get isEditable() { return true; } async _prepareContext() { return {}; } async render() { return this; } _processFormData(event, form, formData) { return expandFlat(formData.object); } },
        ItemSheetV2: class { static DEFAULT_OPTIONS = {}; constructor(options) { this.document = options?.document; } get item() { return this.document; } get isEditable() { return true; } async _prepareContext() { return {}; } }
      },
      apps: { DocumentSheetConfig: { registerSheet: (doc, scope, cls, options) => log.sheets.push({ scope, cls: cls.name, options }) }, FilePicker: { implementation: class {} } },
      ux: { TextEditor: { implementation: { enrichHTML: async html => html } } }, handlebars: { loadTemplates: async () => {} }
    },
    utils: { randomID: () => Math.random().toString(36).slice(2, 12) }
  };
  g.Hooks = Hooks; g.CONFIG = { Actor: {}, Item: {}, Combat: {}, sounds: {} }; g.Roll = StubRoll; g.ChatMessage = ChatMessageStub;
  const user = { id: "gm", isGM: true, targets: new Set() };
  const settings = { stackWeb: false, practiceOnly: true, playersFreeInsert: false, schemaVersion: "0.0.0" };
  g.game = {
    user, users: { activeGM: user, get: () => user, filter: fn => [user].filter(fn), contents: [user] }, time: { worldTime: 0 }, items: [], actors: [], packs: [], combat: null,
    settings: { register() {}, get: (scope, key) => settings[key], set: async (scope, key, value) => { settings[key] = value; } },
    socket: { on() {}, emit() {} }
  };
  g.ui = { notifications: { warn: m => log.warn.push(m), error: m => log.error.push(m), info: m => log.info.push(m) } };
  g.fromUuid = async () => null;
  g.HTMLElement = class {};
  return { user, settings };
}
