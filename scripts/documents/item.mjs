import { ItemBase } from "../compat.mjs";
import { canStore } from "../rules/carry.mjs";

export class ZeroItem extends ItemBase() {
  /** Talentos e magias com custo em pontos só valem depois de aprendidos. */
  get needsLearning() { return ["talent", "spell"].includes(this.type) && Number(this.system.cost) > 0; }
  get isActive() { return !this.needsLearning || Boolean(this.system.learned); }

  /** Guardar em um contêiner (ou mudar a quantidade do que está guardado) só se couber nos slots e nos kg. */
  async _preUpdate(changed, options, user) {
    const allowed = await super._preUpdate?.(changed, options, user);
    if (allowed === false) return false;
    const items = this.parent?.items;
    if (!items) return;
    const flat = key => changed[`system.${key}`], nested = key => changed.system?.[key];
    const pick = key => nested(key) !== undefined ? nested(key) : flat(key);
    const movesTo = pick("containerId"), quantity = pick("quantity");
    const containerId = movesTo !== undefined ? movesTo : this.system.containerId;
    if (!containerId || (movesTo === undefined && quantity === undefined)) return;
    const verdict = canStore(items, this.id, containerId, { quantity: quantity ?? null });
    if (!verdict.ok) { ui.notifications.warn(verdict.reason); return false; }
  }
}
