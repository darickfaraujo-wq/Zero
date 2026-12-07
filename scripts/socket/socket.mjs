/**
 * Pedidos ao mestre ativo. Jogadores não podem alterar fichas que não possuem; quando uma ação precisa
 * disso (dano em alvo, aspecto aplicado por arma), o pedido é executado pelo GM ativo, que valida a permissão.
 */
import { ZERO_ID } from "../data/zero-data.mjs";
import { activeGM, isActiveGM, randomID } from "../compat.mjs";

const CHANNEL = `system.${ZERO_ID}`;
const handlers = new Map();
const pending = new Map();

export function registerSocketHandler(action, handler) { handlers.set(action, handler); }

async function run(action, data, user) {
  const handler = handlers.get(action);
  if (!handler) throw new Error(`Ação desconhecida: ${action}`);
  return handler(data, user);
}

export function initSocket() {
  game.socket.on(CHANNEL, async message => {
    if (message?.type === "request") {
      if (!isActiveGM()) return;
      const user = game.users.get(message.userId);
      let response;
      try {
        if (!user) throw new Error("Usuário desconhecido.");
        response = { ok: true, result: await run(message.action, message.data, user) };
      } catch (error) {
        console.warn("Zero | Pedido ao mestre recusado.", error);
        response = { ok: false, error: error.message };
      }
      game.socket.emit(CHANNEL, { type: "response", id: message.id, userId: message.userId, ...response });
    } else if (message?.type === "response" && message.userId === game.user.id) {
      const entry = pending.get(message.id);
      if (!entry) return;
      pending.delete(message.id);
      clearTimeout(entry.timer);
      if (message.ok) entry.resolve(message.result); else entry.reject(new Error(message.error));
    }
  });
}

/** Executa direto se este cliente for o GM ativo; caso contrário envia o pedido e aguarda a resposta. */
export function requestGM(action, data, { timeout = 10000 } = {}) {
  if (isActiveGM()) return run(action, data, game.user);
  if (!activeGM()) return Promise.reject(new Error("Nenhum mestre está conectado para executar esta ação."));
  return new Promise((resolve, reject) => {
    const id = randomID();
    const timer = setTimeout(() => { pending.delete(id); reject(new Error("O mestre não respondeu a tempo.")); }, timeout);
    pending.set(id, { resolve, reject, timer });
    game.socket.emit(CHANNEL, { type: "request", id, action, data, userId: game.user.id });
  });
}
