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
/** Resposta ao impulso estéreo: pré-atraso, reflexões iniciais e cauda que decai (um salão de pedra). */
function impulse(ctx) {
  const sr = ctx.sampleRate, length = Math.floor(sr * 2.0), buffer = ctx.createBuffer(2, length, sr), early = [0.011, 0.019, 0.027, 0.041, 0.058, 0.073];
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel), pre = Math.floor(sr * 0.016);
    for (let i = pre; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - (i - pre) / (length - pre)) ** 2.6 * 0.6;
    for (const t of early) data[Math.floor(sr * (t + channel * 0.003))] += (Math.random() < 0.5 ? -1 : 1) * rnd(0.5, 1);
  }
  return buffer;
}
function getChain(ctx) {
  if (chain?.ctx === ctx) return chain;
  const dry = ctx.createGain(), comp = ctx.createDynamicsCompressor(), room = ctx.createConvolver();
  comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.22;
  room.buffer = impulse(ctx); dry.connect(comp); room.connect(comp); comp.connect(ctx.destination);
  chain = { ctx, dry, room };
  return chain;
}
/** Quanto de sala cada som usa: armas secas, magias com cauda longa. */
const WET = { slash: 0.1, slashHit: 0.1, arrow: 0.1, arrowHit: 0.08, shot: 0.2, shotHit: 0.1, trap: 0.12, force: 0.2, thunder: 0.38, fireballHit: 0.32, boom: 0.3, holy: 0.42, portal: 0.4, heal: 0.34, shield: 0.3, seal: 0.3, ice: 0.3, frostHit: 0.28, shadow: 0.36, necro: 0.34, earth: 0.3, chime: 0.36, arcane: 0.32, nova: 0.3 };
const wetFor = name => WET[name] ?? 0.22;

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
  const channels = renderSound(name, ctx.sampleRate);
  if (!channels) return null;
  const buffer = ctx.createBuffer(2, channels[0].length, ctx.sampleRate); buffer.copyToChannel(channels[0], 0); buffer.copyToChannel(channels[1], 1);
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
    const { dry, room } = getChain(ctx), send = ctx.createGain();
    send.gain.value = wetFor(name); source.connect(voice); voice.connect(dry); voice.connect(send); send.connect(room);
    source.start(ctx.currentTime + Math.max(0, delay) / 1000 + 0.005);
  } catch (error) { console.warn("Zero | Falha ao tocar o som.", error); }
}

/** Prepara (aos poucos, em segundo plano) uma amostra de cada som sintetizado, para o primeiro uso não travar. */
export async function warmSounds() {
  const ctx = game.audio?.context;
  if (!ctx || !soundsEnabled()) return;
  for (const name of SOUND_NAMES) { if (!(variants.get(name)?.length)) synthBuffer(ctx, name); await new Promise(resolve => setTimeout(resolve, 60)); }
}
