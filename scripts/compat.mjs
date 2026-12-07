/**
 * Resolve as classes e APIs do Foundry pelos nomes atuais (namespaces v13/v14), com retorno aos globais
 * quando o namespace ainda não existe. Todo código do sistema deve passar por aqui.
 */
export const ActorBase = () => foundry.documents?.Actor ?? globalThis.Actor;
export const ItemBase = () => foundry.documents?.Item ?? globalThis.Item;
export const ChatMessageClass = () => foundry.documents?.ChatMessage ?? globalThis.ChatMessage;
export const RollClass = () => foundry.dice?.Roll ?? globalThis.Roll;
export const CompendiumClass = () => foundry.documents?.collections?.CompendiumCollection ?? globalThis.CompendiumCollection;
export const SheetConfig = () => foundry.applications?.apps?.DocumentSheetConfig ?? globalThis.DocumentSheetConfig;
export const DialogV2 = () => foundry.applications.api.DialogV2;
export const HandlebarsMixin = () => foundry.applications.api.HandlebarsApplicationMixin;
export const ActorSheetV2 = () => foundry.applications.sheets.ActorSheetV2;
export const ItemSheetV2 = () => foundry.applications.sheets.ItemSheetV2;

/** Enriquece HTML de descrição (links @UUID, rolagens inline) com o TextEditor atual. */
export async function enrichHTML(html, options = {}) {
  const editor = foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
  if (!html) return "";
  try { return await editor.enrichHTML(String(html), { async: true, ...options }); }
  catch (error) { console.warn("Zero | Falha ao enriquecer HTML.", error); return String(html); }
}

export const randomID = () => foundry.utils.randomID();
export const activeGM = () => game.users?.activeGM ?? null;
export const isActiveGM = () => Boolean(game.user?.isGM && activeGM()?.id === game.user.id);

/**
 * Marca `parentPath.key` para exclusão em um update. O Foundry mescla objetos no update, então apenas omitir
 * a chave não a apaga. No v14 usa `ForcedDeletion`; sem ele, cai no formato antigo `-=chave`.
 */
export function removeKey(updates, parentPath, key) {
  const operator = foundry.data?.operators?.ForcedDeletion;
  if (typeof operator?.create === "function") updates[`${parentPath}.${key}`] = operator.create();
  else updates[`${parentPath}.-=${key}`] = null;
  return updates;
}
