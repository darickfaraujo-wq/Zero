/**
 * DataModels do sistema (substituem o template.json). Os campos calculados (vida máxima, CA, essência…)
 * ficam no schema para poderem ser usados como barras de token; o valor é recalculado em prepareDerivedData.
 */
import { ASPECT_MAX_KEYS, DEFAULT_ASPECT_MAX, defaultCounters, defaultSkillTree } from "./zero-data.mjs";
import { migrateItemSource } from "./migrate.mjs";

const fields = () => foundry.data.fields;
const TypeDataModel = () => foundry.abstract.TypeDataModel;

const num = (initial = 0, options = {}) => new (fields().NumberField)({ required: true, nullable: false, initial, ...options });
const int = (initial = 0, options = {}) => num(initial, { integer: true, ...options });
const str = (initial = "", options = {}) => new (fields().StringField)({ required: true, nullable: false, initial, blank: true, ...options });
const bool = (initial = false) => new (fields().BooleanField)({ required: true, initial });
const html = (initial = "") => new (fields().HTMLField)({ required: true, initial });
const obj = (initial = () => ({})) => new (fields().ObjectField)({ required: true, initial });
const list = (element = new (fields().ObjectField)(), initial = () => []) => new (fields().ArrayField)(element, { required: true, initial });
const schema = definition => new (fields().SchemaField)(definition);
const strings = () => list(new (fields().StringField)({ blank: false }));

const resource = (value, max) => schema({ value: num(value, { min: 0 }), max: num(max, { min: 0 }) });

/** Define o DataModel de ator só depois que o Foundry existir (a classe base é resolvida na chamada). */
export function createActorModel() {
  return class ZeroCharacterData extends (TypeDataModel()) {
    static defineSchema() {
      const attribute = () => schema({ value: num(10, { min: 0 }) });
      return {
        details: schema({
          notes: html(), player: str(), race: str("humano"), class: str("marcial"), subclass: str("assassino"),
          deity: str(), castingAttribute: str("inteligencia"), created: bool(false), concept: str(), appearance: html(), raceChoices: obj(), raceChoiceEffects: obj(),
          lostLimbs: schema(Object.fromEntries(["ombro", "braco", "antebraco", "mao", "pe", "perna", "coxa", "quadril"].map(key => [key, int(0, { min: 0 })])))
        }),
        size: str("medium"), // Tamanho da criatura (como no D&D): define as casas que o token ocupa; o padrão é Médio
        attributes: schema(Object.fromEntries(["forca", "destreza", "constituicao", "vontade", "inteligencia", "sabedoria", "carisma"].map(key => [key, attribute()]))),
        creation: schema({
          attributeRolls: list(),
          assignments: schema(Object.fromEntries(["forca", "destreza", "constituicao", "vontade", "inteligencia", "sabedoria", "carisma"].map(key => [key, int(-1)]))),
          step: int(0, { min: 0, max: 5 })
        }),
        conditions: schema({ unconscious: bool(false), unconsciousReason: str(), active: strings() }),
        senses: obj(),
        movementBonus: int(0),
        guard: num(0, { min: 0 }), // guarda do escudo: reduz o próximo dano físico
        carryBonus: num(0), // ajuste manual da capacidade de carga (kg)
        resources: schema({
          life: schema({ value: num(10, { min: 0 }), max: num(10, { min: 0 }), maxLoss: num(0, { min: 0 }), temp: num(0, { min: 0 }) }), stamina: resource(10, 10),
          will: schema({ value: num(10, { min: 0 }) }), exhaustion: schema({ value: int(0, { min: 0 }) })
        }),
        defense: schema({ armorClass: int(10), evasion: int(10), armorBonus: int(0), reductionPercent: int(0), defending: bool(false) }),
        actions: schema({ action: int(1, { min: 0 }), bonus: int(1, { min: 0 }), movement: int(1, { min: 0 }), reaction: int(1, { min: 0 }) }),
        points: schema({ total: num(90, { min: 0 }), spent: num(0, { min: 0 }) }),
        magic: schema({
          baseEssence: num(0, { min: 0 }),
          essence: resource(0, 0),
          overload: num(0, { min: 0 }),
          channelizer: bool(false)
        }),
        skillTree: obj(() => defaultSkillTree()),
        counters: obj(() => defaultCounters()),
        counterTime: schema({
          rounds: num(0), bloodHours: num(0), lastWorldTime: num(0), lastMorteTime: num(0), deathClockInitialized: bool(false), woundClock: obj()
        }),
        damageLog: list(),
        marks: list(new (fields().ObjectField)()), // marcas ativas no corpo: { id, name, uses, maxUses, duration, note, source }
        pendingAttacks: list(),
        favorites: strings()
      };
    }

    /** Converte dados de versões anteriores do sistema. */
    static migrateData(source) {
      if (source?.details) source.details.raceChoiceEffects ??= {};
      const tree = source?.skillTree;
      if (tree?.duras?.antecipacao) {
        tree.duras.leitura ??= {};
        tree.duras.leitura.specs ??= {};
        const level = Number(tree.duras.antecipacao.level) || 0;
        if (level > 0) tree.duras.leitura.specs.Antecipação = Math.max(Number(tree.duras.leitura.specs.Antecipação) || 0, level);
        delete tree.duras.antecipacao;
      }
      return super.migrateData(source);
    }
  };
}

/** Criatura: usa os mesmos dados, mas vida, stamina, CA, evasão e deslocamento são informados direto (sem criação, pontos ou raça). */
export function createCreatureModel(CharacterModel) {
  return class ZeroCreatureData extends CharacterModel {
    static defineSchema() {
      const schemaDef = super.defineSchema();
      schemaDef.details = schema({
        notes: html(),
        player: str(),
        race: str("humano"),
        class: str("marcial"),
        subclass: str("assassino"),
        deity: str(),
        castingAttribute: str("inteligencia"),
        created: bool(false),
        concept: str(),
        appearance: html(),
        raceChoices: obj(),
        raceChoiceEffects: obj(),
        lostLimbs: schema(Object.fromEntries(["ombro", "braco", "antebraco", "mao", "pe", "perna", "coxa", "quadril"].map(key => [key, int(0, { min: 0 })]))),
        creatureType: str(),
        size: str(),
        challenge: str(),
        senses: str(),
        languages: str()
      });
      schemaDef.manual = schema({
        lifeMax: num(10, { min: 0 }), staminaMax: num(10, { min: 0 }), essenceMax: num(0, { min: 0 }),
        armorClass: int(10), evasion: int(10), movement: int(30, { min: 0 })
      });
      return schemaDef;
    }
  };
}

const baseItem = () => ({
  description: html(), sourceJSON: str(), sourceId: str(), tags: strings(), cost: num(0, { min: 0 }), staminaCost: num(0, { min: 0 }),
  prerequisites: str(), prerequisiteRefs: list(), author: str(), extra: obj(), paid: num(0, { min: 0 }), activities: obj()
});
const upgrades = () => ({
  upgrades: list(), upgradeCostMode: str("individual", { choices: ["individual", "unico"] }),
  upgradeCostSingle: num(0, { min: 0 }), learned: bool(false), upgradesBought: list(new (fields().NumberField)({ integer: true }))
});

export function createItemModels() {
  const Base = TypeDataModel();
  const make = (extra, name, type = null) => ({ [name]: class extends Base {
    static defineSchema() { return { ...baseItem(), ...extra() }; }
    static migrateData(source) {
      if (source && typeof source === "object") source.staminaCost ??= 0;
      if (type) migrateItemSource(type, source);
      return super.migrateData(source);
    }
  } })[name];
  return {
    spell: make(() => ({
      ...upgrades(),
      level: int(1, { min: 0, max: 9 }), levelLabel: str(), school: str(), essenceCost: num(10, { min: 0 }), overload: num(1, { min: 0 }),
      channelizerRequired: bool(false), personalization: str(), modificationMaterial: str(),
      source: str(), components: str(), time: str(), range: str(), target: str(), duration: str(), area: str(),
      concentration: bool(false), ritual: bool(false), scaling: str(), effectNotes: str(),
      summonLevel: str(), summonQuantity: str(), consumable: str(), versatility: str()
    }), "ZeroSpellData", "spell"),
    talent: make(() => ({ ...upgrades(), category: str(), effects: html(), aspectModifiers: list(new (fields().ObjectField)()) }), "ZeroTalentData"),
    weapon: make(() => ({
      attackAttribute: str("forca", { choices: ["forca", "destreza", "acuidade", "conjuracao"] }),
      category: str(), properties: str(), quantity: int(1, { min: 0 }), weight: num(0, { min: 0 }), price: str(), equipped: bool(false),
      sizeCode: str(), containerId: str(), weightActivity: str(), boxed: bool(false), magazine: bool(false), linkedDura: str(),
      container: schema({ enabled: bool(false), capacityKg: num(0, { min: 0 }), slots: int(0, { min: 0 }), accepts: str(), retrieval: str() }),
      size: str(), range: str(), ammo: str(), slots: int(0, { min: 0 }), bonus: str(), channeler: bool(false)
    }), "ZeroWeaponData", "weapon"),
    equipment: make(() => ({
      quantity: int(1, { min: 0 }), weight: num(0, { min: 0 }), price: str(), category: str(), properties: str(), equipped: bool(false),
      sizeCode: str(), containerId: str(), weightActivity: str(), boxed: bool(false), magazine: bool(false), linkedDura: str(),
      container: schema({ enabled: bool(false), capacityKg: num(0, { min: 0 }), slots: int(0, { min: 0 }), accepts: str(), retrieval: str() }),
      armorClassBonus: int(0), armorDexMax: int(0, { min: 0 }), damageReduction: num(0, { min: 0 }), durability: int(0, { min: 0 }), durabilityMax: int(0, { min: 0 }), armorBase: int(0, { min: 0 }), armorAddsDex: bool(true), attackAttribute: str("forca"),
      size: str(), range: str(), ammo: str(), slots: int(0, { min: 0 }), bonus: str(), channeler: bool(false)
    }), "ZeroEquipmentData", "equipment"),
    feature: make(() => ({ category: str() }), "ZeroFeatureData"),
    condition: make(() => ({ category: str() }), "ZeroConditionData"),
    damagetype: make(() => ({ identifier: str(), physical: bool(false), color: str("#97172f") }), "ZeroDamageTypeData"),
    modification: make(() => ({ material: str() }), "ZeroModificationData"),
    race: make(() => ({ originId: str(), value: num(0), aspectMax: schema(Object.fromEntries(ASPECT_MAX_KEYS.map(key => [key, num(DEFAULT_ASPECT_MAX, { min: 1 })]))) }), "ZeroRaceData"),
    class: make(() => ({ originId: str(), value: num(0) }), "ZeroClassData"),
    subclass: make(() => ({ originId: str(), classId: str(), value: num(0) }), "ZeroSubclassData")
  };
}
