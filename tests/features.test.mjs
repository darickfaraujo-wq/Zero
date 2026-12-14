import assert from "node:assert/strict";
import fs from "node:fs";
import { TREE_INDEX, defaultSkillTree, SPELL_COSTS, MARK_LEGEND } from "../scripts/data/zero-data.mjs";
import { resolveTest, characterDerivedStats, resolveArmor, physicalDamageReduction, applyDamageReduction, overloadExhaustion, attackDamageTier } from "../scripts/rules/zero-rules.mjs";
import { parseDamage, parseArmorBase, parseAttackAttribute, weaponModifier, damageRollData } from "../scripts/rules/items.mjs";
import { getTree, normalizeTree, duraLevel, stressFor, rollBlockReason, isLearned, resolveTraining, migrateSkillTree, levelOf, specLevel } from "../scripts/rules/tree.mjs";
import { parseRequirements, checkPrerequisites } from "../scripts/rules/prerequisites.mjs";
import { countersAreQuiet } from "../scripts/rules/counters.mjs";
import { planItemImport, buildItemUpdate } from "../scripts/import/zero-import.mjs";
import { objectUpdate, tableT, specKey, esc, slug } from "../scripts/util.mjs";
import { defaultCounters } from "../scripts/data/zero-data.mjs";

/* ---------- árvore: marcações e especializações da ficha original ---------- */
const d = TREE_INDEX.duras;
assert.equal(d.condicionamento.attribute, null, "Condicionamento é passiva (n), sem atributo, como na ficha HTML");
assert.equal(d.condicionamento.passive, true);
assert.ok(d.percepcao.specs.includes("Visual") && d.percepcao.specs.includes("Intuitiva"), "Percepção tem especializações");
assert.equal(d.acerto_armado.passive, true, "Acerto armado é marcado n (passiva), mas mantém atributo para ataques");
assert.equal(d.acerto_armado.attribute, "destreza");
assert.ok(Object.values(d).some(x => x.learn) && Object.values(d).some(x => x.practice) && Object.values(d).some(x => x.table) && Object.values(d).some(x => x.custom), "marcações V, I, T e c existem");
assert.deepEqual(Object.keys(MARK_LEGEND).sort(), ["I", "T", "V", "Y", "c", "n"].sort());
assert.equal(rollBlockReason(d.acerto_armado, { level: 1, specs: {} }), "Acerto Armado é passiva: soma bônus a outros testes e não tem rolagem própria.");
assert.equal(rollBlockReason(d.acerto_armado, { level: 1, specs: {} }, { allowPassive: true }), "", "ataques podem usar perícias passivas com atributo");
const learnSkill = Object.values(d).find(x => x.learn && x.attribute && !x.passive);
assert.match(rollBlockReason(learnSkill, { level: 0, specs: {} }), /aprendida/, "perícia V sem nível não pode ser usada");
assert.equal(isLearned(learnSkill, { level: 1, specs: {} }), true);

// nível efetivo = base + especializações; estresse usa o nível efetivo
assert.equal(duraLevel({ level: 1, specs: { Visual: 2, Auditiva: 1 } }), 4);
assert.equal(stressFor({ level: 0, specs: { Visual: 2 }, successPoints: 7 }), 3, "estresse = pontos acima de 2 × nível efetivo");
const withSpecs = getTree({ duras: { percepcao: { level: 1, specs: { Visual: 2 } } } });
assert.equal(levelOf(withSpecs, "percepcao"), 3);
assert.equal(specLevel(withSpecs, "percepcao", "Visual"), 2);

// migração de Antecipação (dura antiga) para especialização de Leitura
const legacy = { duras: { antecipacao: { level: 2, successPoints: 4 }, leitura: { level: 1 } } };
migrateSkillTree(legacy);
assert.equal(legacy.duras.antecipacao, undefined);
assert.equal(legacy.duras.leitura.specs.Antecipação, 2, "o nível antigo vira especialização de Leitura");
const cleaned = getTree({ duras: { inexistente: { level: 9 } }, aracnoids: { fantasma: {} } });
assert.equal(cleaned.duras.inexistente, undefined, "ids desconhecidos são descartados");
const bad = normalizeTree(getTree({ duras: { leitura: { specs: { "Nome.com.ponto": 2, "": 3, "-=x": 1 } } } }));
assert.ok(Object.keys(bad.duras.leitura.specs).every(key => !key.includes(".") && !key.startsWith("-=")), "chaves de especialização são sanitizadas");
assert.equal(specKey("Fogo.Frio"), "Fogo Frio");

// treino (marca I)
assert.deepEqual(resolveTraining({ successPoints: 2, level: 1, rolls: [3, 4], bonus: 0 }), { results: [3, 4], sum: 7, bonus: 0, total: 7, target: 6, success: true });
assert.equal(resolveTraining({ successPoints: 1, level: 2, rolls: [5], bonus: 2 }).success, false, "5+2 < 12");
assert.equal(resolveTraining({ successPoints: 1, level: 2, rolls: [10], bonus: 2 }).success, true);
assert.throws(() => resolveTraining({ successPoints: 2, level: 1, rolls: [1] }), RangeError);

/* ---------- teste único ---------- */
const t = (extra) => resolveTest({ results: [10], modifier: 5, dc: 15, ...extra });
assert.equal(t().success, true); assert.equal(t().total, 15); assert.equal(t().classification, "success");
assert.equal(t({ dc: 16 }).classification, "failure");
assert.equal(resolveTest({ results: [20], modifier: -10, dc: 30 }).classification, "critical", "20 é sucesso crítico mesmo abaixo da CD");
assert.equal(resolveTest({ results: [1], modifier: 30, dc: 5 }).classification, "fumble", "1 é erro crítico mesmo acima da CD");
assert.equal(resolveTest({ results: [20, 12], modifier: 0, dc: 30 }).critical, false, "com dados extras, o crítico exige 20 em todos");
assert.equal(resolveTest({ results: [20, 12], modifier: 0, dc: 30, requiredCriticalDice: 1 }).critical, true, "Teia reduz os dados exigidos para o crítico");
assert.equal(resolveTest({ results: [1, 14], modifier: 0, dc: 5 }).fumble, false, "sem desvantagem, o erro crítico exige 1 em todos os dados");
assert.equal(resolveTest({ results: [1, 14], modifier: 0, dc: 5, mode: "disadvantage" }).fumble, true, "na desvantagem basta um 1");
assert.equal(resolveTest({ results: [3, 17], modifier: 0, dc: 10, mode: "disadvantage" }).chosen, 3, "desvantagem usa o pior dado");
assert.equal(resolveTest({ results: [3, 17], modifier: 0, dc: 10 }).chosen, 17);
assert.equal(resolveTest({ results: [19], modifier: 0, dc: 10, criticalTarget: 19 }).critical, true, "Teia reduz o alvo do crítico");
assert.equal(resolveTest({ results: [15], modifier: 9, dc: 10, forcedFailure: true }).success, false, "falha automática (Veneno)");
assert.throws(() => resolveTest({ results: [] }), RangeError);

/* ---------- derivados: armadura e redução ---------- */
assert.equal(tableT(1), 10); assert.equal(tableT(2), 18); assert.equal(tableT(3), 25); assert.equal(tableT(6), 40);
const noArmor = characterDerivedStats({ raceValue: 5, classValue: 1, constitution: 10, dexterity: 14, castingAttribute: 10 });
assert.equal(noArmor.armorClass, 12, "sem armadura: 10 + mod Des");
const light = resolveArmor([{ name: "Leve", armorBase: 11, armorAddsDex: true, armorClassBonus: 0 }], 14);
assert.deepEqual(light, { armorBase: 11, armorAddsDex: true, armorDexMax: 0, armorBonus: 0, armorName: "Leve", flatReduction: 0 });
const medium = resolveArmor([{ name: "Média", armorBase: 14, armorAddsDex: true, armorDexMax: 3, damageReduction: 2 }], 20);
assert.deepEqual([medium.armorDexMax, medium.flatReduction], [3, 2], "teto de Destreza e redução fixa da armadura");
assert.equal(characterDerivedStats({ raceValue: 5, classValue: 1, constitution: 10, dexterity: 20, castingAttribute: 10, ...medium }).armorClass, 14 + 3, "14+dex (máx +3) com Des 20 (+5) = 17");
assert.equal(characterDerivedStats({ raceValue: 5, classValue: 1, constitution: 10, dexterity: 14, castingAttribute: 10, ...medium }).armorClass, 14 + 2, "abaixo do teto vale o modificador");
assert.equal(characterDerivedStats({ raceValue: 5, classValue: 1, constitution: 10, dexterity: 14, castingAttribute: 10, ...light }).armorClass, 13, "Armadura Leve 11+dex com Des 14 = 13");
const heavy = resolveArmor([{ name: "Pesada", armorBase: 18, armorAddsDex: false }, { name: "Escudo", armorClassBonus: 2 }], 18);
assert.equal(characterDerivedStats({ raceValue: 5, classValue: 1, constitution: 10, dexterity: 18, castingAttribute: 10, ...heavy }).armorClass, 20, "Pesada 18 (sem Des) + escudo 2");
assert.equal(resolveArmor([{ name: "A", armorBase: 11 }, { name: "B", armorBase: 14 }], 10).armorName, "B", "vale a armadura de maior CA");
assert.equal(physicalDamageReduction({ constitutionPhysical: 2, defenseLevel: 3, defending: false }), 18);
assert.equal(physicalDamageReduction({ constitutionPhysical: 2, defenseLevel: 3, defending: true }), 43);
assert.equal(applyDamageReduction(20, 18), 16); assert.equal(applyDamageReduction(1, 90), 0);
assert.equal(attackDamageTier(13, 12, 15), "stamina");

// exaustão por sobrecarga: um ponto para cada nível k ≤ nível da magia com limiar alcançado
assert.equal(overloadExhaustion(0, 5, SPELL_COSTS), 0);
assert.equal(overloadExhaustion(30, 9, SPELL_COSTS), 3, "limiares 28 (nv7), 23 (nv8) e 17 (nv9)");
assert.equal(overloadExhaustion(30, 5, SPELL_COSTS), 0);
assert.equal(overloadExhaustion(40, 2, SPELL_COSTS), 2, "40 alcança os limiares dos níveis 1 e 2");

/* ---------- dano, armadura e atributo de ataque ---------- */
assert.deepEqual(parseDamage("1d4+mod"), { formula: "1d4+@mod", variants: ["1d4+@mod"], type: "", note: "", valid: true });
assert.deepEqual(parseDamage("1d6/1d8/1d12").variants, ["1d6", "1d8", "1d12"]);
assert.equal(parseDamage("1d4 contundente").type, "contundente");
assert.equal(parseDamage("1d4+dex").formula, "1d4+@des");
assert.equal(parseDamage("1d4/alvo").note, "por alvo");
assert.equal(parseDamage("texto sem dado").valid, false);
assert.deepEqual(parseArmorBase("11+dex"), { base: 11, addsDex: true });
assert.deepEqual(parseArmorBase("18"), { base: 18, addsDex: false });
assert.equal(parseArmorBase("Str/Dex"), null);
assert.equal(parseAttackAttribute("Str/Dex"), "acuidade"); assert.equal(parseAttackAttribute("Dex/Str"), "acuidade");
assert.equal(parseAttackAttribute("Destreza"), "destreza"); assert.equal(parseAttackAttribute("Str"), "forca");
assert.equal(parseAttackAttribute("Str/Conjuração"), "forca");
const mods = { forca: 1, destreza: 3, conjuracao: 2 };
assert.equal(weaponModifier("acuidade", mods), 3); assert.equal(weaponModifier("forca", mods), 1);
assert.equal(damageRollData(mods, "acuidade").mod, 3);

/* ---------- utilitários ---------- */
assert.deepEqual(objectUpdate("system.x", { a: 1, b: { c: 2, d: 3 }, arr: [1] }, { a: 1, b: { c: 5 }, arr: [1, 2] }), { "system.x.b.c": 5, "system.x.b.-=d": null, "system.x.arr": [1, 2] }, "objectUpdate inclui remoções de chave");
assert.equal(esc("<img src=x onerror=1>"), "&lt;img src=x onerror=1&gt;");
assert.equal(slug("Antecipação 1+"), "antecipacao1");
assert.equal(countersAreQuiet({ counters: defaultCounters(), details: { race: "humano", lostLimbs: {} } }), true, "contadores padrão estão calmos");
const hot = defaultCounters(); hot.quentura.value = 40;
assert.equal(countersAreQuiet({ counters: hot, details: { race: "humano", lostLimbs: {} } }), false);

/* ---------- importação do grimório REAL ---------- */
const grimorio = JSON.parse(fs.readFileSync(new URL("./fixtures/grimorio.json", import.meta.url), "utf8"));
const plan = planItemImport(grimorio, []);
const count = type => plan.creates.filter(item => item.type === type).length;
assert.equal(plan.creates.length, 132, "78 talentos + 38 magias + 16 equipamentos");
assert.equal(count("talent"), 78); assert.equal(count("spell"), 38); assert.equal(count("weapon") + count("equipment"), 16);
assert.equal(count("weapon"), 9, "o Catalizador deixou de ser arma");
assert.equal(plan.conflicts.length, 0, "talento e magia com o mesmo nome não são conflito");
assert.ok(!plan.warnings.some(text => /Fundamental/.test(text)), "magias fundamentais: regra do sistema (sem sobrecarga nem exaustão), não é mais um aviso");
assert.ok(plan.warnings.some(w => /Nomes repetidos/.test(w)), "aviso sobre nomes repetidos no JSON");
const find = name => plan.creates.find(item => item.name === name);

const breu = find("Breu");
assert.equal(breu.system.level, 0, "Fundamental vira nível 0"); assert.equal(breu.system.levelLabel, "Fundamental");
assert.equal(breu.system.essenceCost, 2, "custo de essência vem do JSON, não da tabela");
assert.equal(breu.system.overload, 0);
const nivel1 = plan.creates.filter(i => i.type === "spell" && i.system.level === 1);
assert.ok(nivel1.some(i => i.system.essenceCost !== SPELL_COSTS[1].essence), "o custo de essência do JSON não é sobrescrito pela tabela");
assert.ok(nivel1.every(i => i.system.overload === SPELL_COSTS[1].overload), "a sobrecarga vem da tabela por nível");
assert.equal(find("Armadura Leve").type, "equipment");
assert.deepEqual([find("Armadura Leve").system.armorBase, find("Armadura Leve").system.armorAddsDex], [11, true]);
assert.deepEqual([find("Armadura Pesada").system.armorBase, find("Armadura Pesada").system.armorAddsDex], [18, false]);
assert.equal(find("Escudo Médio").system.category, "Escudo");
const arma = find("Arma Média");
assert.equal(arma.type, "weapon"); assert.equal(arma.system.attackAttribute, "acuidade");
const ataque = arma.system.activities.ataque;
assert.equal(ataque.type, "attack"); assert.equal(ataque.attack.skill, "acerto_armado", "arma usa Acerto Armado"); assert.equal(ataque.damage.parts.p0.formula, "1d8+@mod");
assert.equal(arma.system.damage, undefined, "dano não fica mais solto no item: vive nas atividades");
const curta = find("Arma de Fogo Curta").system.activities;
assert.equal(curta.disparo.damage.parts.p0.formula, "1d6", "a arma de fogo oficial usa a pré-definição 1 (1d6)");
assert.deepEqual([curta.disparo.consumable.max, curta.rajada.multi.firstCount], [10, 3], "pente de 10 e 3 tiros por ação");
const catalizador = find("Catalizador");
assert.equal(catalizador.type, "equipment", "Catalizador é um item (equipamento), não uma arma nem uma característica");
assert.equal(catalizador.system.channeler, true); assert.equal(catalizador.system.activities.ataque.damage.parts.p0.type, "contundente");
const magiaComDano = plan.creates.find(item => item.type === "spell" && Object.values(item.system.activities).some(activity => ["damage", "attack", "save"].includes(activity.type)));
assert.ok(Object.values(magiaComDano.system.activities).some(activity => ["damage", "attack", "save"].includes(activity.type)), "magias com dano ganham uma atividade de dano, ataque ou salvaguarda");
assert.equal(plan.creates.filter(i => i.name === "Troca Rápida").length, 2, "os dois registros homônimos são importados");
assert.ok(plan.creates.filter(i => i.name === "Troca Rápida").some(i => i.system.upgradeCostMode === "unico" && i.system.upgradeCostSingle === 10), "custo único de upgrade preservado");
assert.ok(plan.creates.some(i => i.system.upgrades?.length), "upgrades são preservados como estrutura");
assert.ok(plan.creates.some(i => i.system.prerequisiteRefs?.length), "requisitos_refs são preservados");
assert.ok(plan.creates.every(i => i.system.sourceId), "todo item guarda o id do registro de origem");

// idempotência: reimportar não cria nem atualiza nada
const existing = plan.creates.map((item, index) => ({ id: `i${index}`, ...JSON.parse(JSON.stringify(item)) }));
const again = planItemImport(grimorio, existing);
assert.equal(again.creates.length, 0); assert.equal(again.updates.length, 0); assert.equal(again.unchanged.length, 132);
// edição do jogador em campo fora do JSON (learned/equipped) não gera atualização
existing[0].system.learned = true; existing[0].system.equipped = true;
assert.equal(planItemImport(grimorio, existing).updates.length, 0, "campos do jogador não contam como diferença");
// alteração real no JSON gera atualização que preserva campos locais
const changed = JSON.parse(JSON.stringify(grimorio)); changed.talentos[0].descricao += " (revisado)";
const changedPlan = planItemImport(changed, existing);
assert.equal(changedPlan.updates.length, 1);
const upd = buildItemUpdate(changedPlan.updates[0].existing, changedPlan.updates[0].data);
assert.ok(upd["system.description"].includes("revisado")); assert.ok(!("system.learned" in upd), "o aprendizado do jogador é preservado");

/* ---------- pré-requisitos reais ---------- */
const allReq = new Set([...grimorio.talentos, ...grimorio.magias].map(x => x.requisitos).filter(Boolean));
let unknown = 0, total = 0;
for (const text of allReq) for (const req of parseRequirements(text)) { total++; if (req.kind === "name") unknown++; }
assert.ok(total > 30, "há requisitos reais para interpretar");
assert.deepEqual(parseRequirements("Con 14+")[0], { kind: "attribute", attribute: "constituicao", min: 14, text: "Con 14+" });
assert.equal(parseRequirements("Antecipação 1+, leitura 1+")[0].spec, "Antecipação");
assert.equal(parseRequirements("Antecipação 1+, leitura 1+")[1].duraId, "leitura");
assert.equal(parseRequirements("Marcial - Assassino")[0].subclassId, "assassino");
assert.equal(parseRequirements("Místico Vigário")[0].kind, "subclass");
assert.equal(parseRequirements("Classe Conjuradora")[0].classIds.length, 2);
const snap = (extra = {}) => ({ attributes: { constituicao: 14, forca: 10 }, classId: "marcial", subclassId: "assassino", skillLevel: (id, spec) => (id === "leitura" && spec === "Antecipação" ? 1 : id === "leitura" ? 2 : 0), ownedNames: new Set(), knownNames: new Set(["conjuradorelemental"]), ...extra });
assert.equal(checkPrerequisites(snap(), { prerequisites: "Con 14+" }).met, true);
assert.deepEqual(checkPrerequisites(snap(), { prerequisites: "Força 12+" }).missing, ["Força 12+"]);
assert.equal(checkPrerequisites(snap(), { prerequisites: "Marcial - Assassino" }).met, true);
assert.equal(checkPrerequisites(snap(), { prerequisites: "Místico Vigário" }).met, false);
assert.equal(checkPrerequisites(snap(), { prerequisites: "Antecipação 1+, leitura 1+" }).met, true);
assert.equal(checkPrerequisites(snap(), { prerequisites: "Conjurador Elemental" }).met, false, "talento conhecido, mas não aprendido, bloqueia");
assert.equal(checkPrerequisites(snap({ ownedNames: new Set(["conjuradorelemental"]) }), { prerequisites: "Conjurador Elemental" }).met, true);
const soft = checkPrerequisites(snap(), { prerequisites: "Texto que ninguém conhece" });
assert.equal(soft.met, true, "o que não dá para verificar não bloqueia"); assert.equal(soft.warnings.length, 1);

console.log(`features ok (requisitos reais: ${total} interpretados, ${unknown} apenas informativos)`);
