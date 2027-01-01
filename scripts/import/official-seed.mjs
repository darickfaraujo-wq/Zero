/**
 * Compêndios oficiais do sistema: popula "Zero | Grimório" (talentos, magias e equipamentos, com contêineres e variantes das armas
 * de fogo) a partir dos dados embutidos. Idempotente: itens já importados são reconhecidos pelo id de origem e só mudam se o
 * conteúdo oficial mudou (o que o mestre editou fora dos campos importados é preservado).
 */
import { ZERO_ID } from "../data/zero-data.mjs";
import { isActiveGM } from "../compat.mjs";
import { GRIMORIO_SEED } from "../data/grimorio-seed.mjs";
import { officialPayload } from "./official-items.mjs";
import { importItemPayload } from "./import-ui.mjs";
import { applyOfficialImages } from "./official-images.mjs";

/** Mude ao alterar os dados oficiais: o próximo mestre ativo que abrir o mundo sincroniza os compêndios. */
export const OFFICIAL_SEED_VERSION = "0.9.19-1";

export async function seedOfficialCompendia({ force = false, importer = importItemPayload } = {}) {
  if (!isActiveGM()) return null;
  if (!force && game.settings.get(ZERO_ID, "officialSeed") === OFFICIAL_SEED_VERSION) return null;
  try {
    const payload = officialPayload(GRIMORIO_SEED);
    await applyOfficialImages(payload); // ícones do próprio Foundry que combinam com cada item
    const plan = await importer(payload, { destination: "compendium" });
    await game.settings.set(ZERO_ID, "officialSeed", OFFICIAL_SEED_VERSION);
    return plan;
  } catch (error) {
    console.error("Zero | falha ao popular os compêndios oficiais", error);
    ui.notifications.error("Não foi possível popular os compêndios oficiais do Zero (veja o console).");
    return null;
  }
}
