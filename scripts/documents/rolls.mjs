/**
 * Função única de teste: toda rolagem d20 do sistema passa por evaluateTest() e é exibida por testCard().
 */
import { RollClass } from "../compat.mjs";
import { resolveTest, TEST_CLASSIFICATION } from "../rules/zero-rules.mjs";
import { testBodyHtml, RESULT_LABELS } from "../chat/cards.mjs";
import { chat } from "../chat/chat.mjs";

export const rollResults = roll => (roll.dice?.[0]?.results ?? []).map(entry => Number(entry.result));

export async function rollPool(formula) {
  const roll = await new (RollClass())(formula).evaluate();
  return { roll, results: rollResults(roll) };
}

/**
 * @param parts [{label, value}] somados ao dado escolhido (atributo, nível, estresse…)
 * @returns {{result, roll, parts}}
 */
export async function evaluateTest({
  count = 1, parts = [], dc = 10, mode = "normal", criticalTarget = 20, requiredCriticalDice = null, forcedFailure = false
}) {
  const { roll, results } = await rollPool(`${Math.max(1, count)}d20`);
  const modifier = parts.reduce((sum, part) => sum + (Number(part.value) || 0), 0);
  const result = resolveTest({ results, modifier, dc, mode, criticalTarget, requiredCriticalDice, forcedFailure });
  return { result, roll, parts };
}

export function testCard({ result, parts, notes = [], extraHtml = "" }) {
  return testBodyHtml({ ...result, parts, notes }) + extraHtml;
}

export function testTitle(label, result) {
  return `${label}: ${RESULT_LABELS[result.classification] ?? ""}`;
}

export async function postTest(actor, label, evaluated, { notes = [], extraHtml = "", kind = "test", rollMode = null } = {}) {
  const { result, roll, parts } = evaluated;
  return chat(actor, testTitle(label, result), testCard({ result, parts, notes, extraHtml }), { rolls: [roll], kind, rollMode });
}

export { TEST_CLASSIFICATION };
