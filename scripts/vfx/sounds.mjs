/**
 * Sons dos efeitos. Cada nome (thunder, ice, slash…) tem uma receita sintetizada (sfx.mjs) e pode ser TROCADO por um arquivo de áudio
 * de verdade: coloque `<nome>.ogg|mp3|wav|webm` em `Data/zero-sfx/` (sobrevive a atualizações do sistema) ou em `systems/zero/assets/sfx/`.
 * Uma atividade também pode apontar para qualquer arquivo de áudio pelo caminho. Respeita o volume de interface e a opção «Sons dos efeitos».
 */
import { ZERO_ID } from "../data/zero-data.mjs";
import { RECIPES, renderSound } from "./sfx.mjs";
import { rnd } from "./dsp.mjs";

export const SOUND_OPTIONS = [
  ["", "Automático (pela animação)"], ["none", "Sem som"], ["slash", "Lâmina cortando"], ["arrow", "Flecha"], ["shot", "Tiro"], ["zap", "Orbe mágico"], ["missile", "Dardos mágicos"],
  ["beam", "Raio de energia"], ["boom", "Explosão"], ["nova", "Onda de energia"], ["chime", "Sino cristalino"], ["murmur", "Murmúrio / vozes"], ["portal", "Portal arcano"],
  ["earth", "Terra se abrindo"], ["fire", "Chamas"], ["ice", "Gelo"], ["shadow", "Sombras"], ["holy", "Coro sagrado"], ["thunder", "Relâmpago e trovão"], ["electro", "Arco elétrico"],
  ["acid", "Ácido corroendo"], ["force", "Impacto de força"], ["fireball", "Bola de fogo"], ["frostray", "Raio de gelo"], ["necro", "Energia necrótica"], ["tar", "Breu viscoso"],
  ["bind", "Correntes mágicas"], ["seal", "Selo arcano"], ["hush", "Silêncio"], ["heal", "Cura"], ["haste", "Velocidade"], ["shield", "Barreira mágica"], ["wind", "Vento"],
  ["arcane", "Brilho arcano"], ["trap", "Armadilha"]
];
/** Todos os nomes que aceitam arquivo próprio (inclui os sons de «chegada» do impacto). */
export const SOUND_NAMES = Object.keys(RECIPES);

export const soundsEnabled = () => { try { return game.settings.get(ZERO_ID, "animationSounds") !== false; } catch { return true; } };
const volume = () => { try { return Math.min(1, Math.max(0, Number(game.settings.get("core", "globalInterfaceVolume")) || 0)); } catch { return 0.5; } };

/* ---------- reverberação e compressor (um por contexto de áudio) ---------- */
let chain = null;
function impulse(ctx) {
  const length = Math.floor(ctx.sampleRate * 1.6), buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) { const data = buffer.getChannelData(channel); for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2.8; }
  return buffer;
}
function getChain(ctx) {
  if (chain?.ctx === ctx) return chain;
  const input = ctx.createGain(), comp = ctx.createDynamicsCompressor(), wet = ctx.createGain(), room = ctx.createConvolver();
  comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.22;
  wet.gain.value = 0.2; room.buffer = impulse(ctx);
  input.connect(comp); input.connect(wet); wet.connect(room); room.connect(comp); comp.connect(ctx.destination);
  chain = { ctx, input };
  return chain;
}

/* ---------- arquivos de áudio que substituem as receitas ---------- */
const EXTENSIONS = ["ogg", "mp3", "wav", "webm"];
const files = new Map(); // nome → Promise<AudioBuffer|null>
const route = path => { try { return foundry.utils.getRoute(path); } catch { return path; } };
async function exists(path) { try { return await foundry.utils.srcExists(path); } catch { return false; } }
async function decode(ctx, path) { const response = await fetch(route(path)); if (!response.ok) throw new Error(`${response.status}`); return ctx.decodeAudioData(await response.arrayBuffer()); }

/** Arquivo próprio para o nome (ou o próprio caminho, se for um). Retorna null se não houver. */
function fileBuffer(ctx, name) {
  if (!files.has(name)) {
    files.set(name, (async () => {
      try {
        if (!RECIPES[name] && /[./]/.test(name)) return await decode(ctx, name); // caminho informado na atividade
        for (const base of ["zero-sfx", `systems/${ZERO_ID}/assets/sfx`]) for (const ext of EXTENSIONS) { const path = `${base}/${name}.${ext}`; if (await exists(path)) return await decode(ctx, path); }
      } catch (error) { console.warn(`Zero | Não foi possível carregar o som «${name}».`, error); }
      return null;
    })());
  }
  return files.get(name);
}

/** Variações sintetizadas (até 3 por som, para o mesmo efeito não soar idêntico toda vez). */
const variants = new Map();
function synthBuffer(ctx, name) {
  const list = variants.get(name) ?? [];
  if (list.length >= 3) return list[Math.floor(Math.random() * list.length)];
  const samples = renderSound(name, ctx.sampleRate);
  if (!samples) return null;
  const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate); buffer.copyToChannel(samples, 0);
  list.push(buffer); variants.set(name, list);
  return buffer;
}

/** Toca um som pelo nome (receita ou arquivo). `delay` em milissegundos. */
export async function playSound(name, { delay = 0 } = {}) {
  if (!name || name === "none" || !soundsEnabled()) return;
  const ctx = game.audio?.context, level = volume();
  if (!ctx || level <= 0) return;
  try {
    if (ctx.state === "suspended") ctx.resume?.();
    const buffer = (await fileBuffer(ctx, name)) ?? synthBuffer(ctx, name);
    if (!buffer) return;
    const source = ctx.createBufferSource(), voice = ctx.createGain();
    source.buffer = buffer; voice.gain.value = 0.85 * level * rnd(0.94, 1.0); source.playbackRate.value = rnd(0.97, 1.03);
    source.connect(voice).connect(getChain(ctx).input);
    source.start(ctx.currentTime + Math.max(0, delay) / 1000 + 0.005);
  } catch (error) { console.warn("Zero | Falha ao tocar o som.", error); }
}
