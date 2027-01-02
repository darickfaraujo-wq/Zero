/**
 * Sons dos efeitos: gravações reais (CC0, ver assets/sfx/CREDITS.md) montadas em camadas. Cada nome (thunder, ice, shot, slash…) tem até 3
 * variações (`nome.ogg`, `nome-2.ogg`, `nome-3.ogg`) e toca uma delas ao acaso, com leve variação de velocidade.
 * Para usar os seus próprios arquivos, coloque `<nome>.ogg|mp3|wav` em `Data/zero-sfx/` (vale no lugar do som do sistema e sobrevive a atualizações);
 * uma atividade também pode apontar para qualquer arquivo de áudio pelo caminho. Respeita o volume de interface e a opção «Sons dos efeitos».
 */
import { ZERO_ID } from "../data/zero-data.mjs";

export const SOUND_OPTIONS = [
  ["", "Automático (pela animação)"], ["none", "Sem som"], ["slash", "Arma branca cortando"], ["arrow", "Arco e flecha"], ["shot", "Arma de fogo"], ["zap", "Orbe mágico"], ["missile", "Dardos mágicos"],
  ["beam", "Raio de energia"], ["boom", "Explosão"], ["nova", "Onda de energia"], ["chime", "Sino cristalino"], ["murmur", "Murmúrio / vozes"], ["portal", "Portal arcano"],
  ["earth", "Terra se abrindo"], ["fire", "Chamas"], ["ice", "Gelo"], ["shadow", "Sombras"], ["holy", "Coro sagrado"], ["thunder", "Relâmpago e trovão"], ["electro", "Arco elétrico"],
  ["acid", "Ácido corroendo"], ["force", "Impacto de força"], ["fireball", "Bola de fogo"], ["frostray", "Raio de gelo"], ["necro", "Energia necrótica"], ["tar", "Breu viscoso"],
  ["bind", "Correntes mágicas"], ["seal", "Selo arcano"], ["hush", "Silêncio"], ["heal", "Cura"], ["haste", "Velocidade"], ["shield", "Barreira mágica"], ["wind", "Vento"],
  ["arcane", "Brilho arcano"], ["trap", "Armadilha"], ["boneneedle", "Espinho necrótico"], ["frostcrown", "Coroa de geada"], ["pyre", "Pira ardente"], ["venomshade", "Veneno sombrio"], ["voidhush", "Lacre do silêncio"],
  ["coins", "Moedas"], ["reload", "Recarga de arma"], ["cloth", "Bandagem e pano"], ["tools", "Ferramentas"], ["howl", "Uivo"], ["roar", "Rugido de fera"], ["dragonroar", "Rugido de dragão"], ["screech", "Guincho"], ["wail", "Lamento espectral"], ["falsehydra", "Canto da Falsa Hydra"]
];
/** Todos os sons do sistema (inclui os de «chegada» do impacto: slashHit, arrowHit, shotHit, zapHit, acidHit, fireballHit, frostHit, necroHit). */
export const SOUND_NAMES = ["coins", "reload", "cloth", "tools", "whoosh", "boneneedle", "frostcrown", "pyre", "venomshade", "voidhush", "howl", "roar", "dragonroar", "screech", "wail", "falsehydra", "slash", "slashHit", "arrow", "arrowHit", "shot", "shotHit", "zap", "zapHit", "missile", "beam", "boom", "nova", "chime", "murmur", "thunder", "electro", "acid", "acidHit", "force", "fireball", "fireballHit", "fire", "ice", "frostray", "frostHit", "necro", "necroHit", "tar", "bind", "seal", "hush", "heal", "haste", "shield", "wind", "arcane", "trap", "portal", "earth", "shadow", "holy"];

export const soundsEnabled = () => { try { return game.settings.get(ZERO_ID, "animationSounds") !== false; } catch { return true; } };
const volume = () => { try { return Math.min(1, Math.max(0, Number(game.settings.get("core", "globalInterfaceVolume")) || 0)); } catch { return 0.5; } };
const rnd = (a, b) => a + Math.random() * (b - a);

/* ---------- reverberação leve e compressor (um por contexto de áudio) ---------- */
let chain = null;
/** Resposta ao impulso estéreo: pré-atraso, reflexões iniciais e uma cauda curta. Só dá «ar» às gravações, que já trazem o próprio ambiente. */
function impulse(ctx) {
  const sr = ctx.sampleRate, length = Math.floor(sr * 1.6), buffer = ctx.createBuffer(2, length, sr), early = [0.011, 0.019, 0.027, 0.041, 0.058];
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel), pre = Math.floor(sr * 0.014);
    for (let i = pre; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - (i - pre) / (length - pre)) ** 2.8 * 0.5;
    for (const t of early) data[Math.floor(sr * (t + channel * 0.003))] += (Math.random() < 0.5 ? -1 : 1) * rnd(0.4, 0.9);
  }
  return buffer;
}
function getChain(ctx) {
  if (chain?.ctx === ctx) return chain;
  const dry = ctx.createGain(), comp = ctx.createDynamicsCompressor(), room = ctx.createConvolver();
  comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.2;
  room.buffer = impulse(ctx); dry.connect(comp); room.connect(comp); comp.connect(ctx.destination);
  chain = { ctx, dry, room };
  return chain;
}
/** Quanto de sala cada som usa: armas quase secas, magias com um pouco mais de ar. */
const WET = { slash: 0.03, slashHit: 0.04, arrow: 0.04, arrowHit: 0.03, shot: 0.08, shotHit: 0.03, trap: 0.05, thunder: 0.14, boom: 0.1, fireballHit: 0.1, holy: 0.24, portal: 0.2, heal: 0.16, chime: 0.2, shield: 0.12, seal: 0.12, arcane: 0.14, ice: 0.12, frostHit: 0.1, shadow: 0.18, necro: 0.14 };
const wetFor = name => WET[name] ?? 0.07;

/* ---------- arquivos ---------- */
const EXTENSIONS = ["ogg", "mp3", "wav", "webm"], VARIANTS = ["", "-2", "-3"];
const cache = new Map(); // nome → Promise<AudioBuffer[]>
const route = path => { if (/^(https?|data|blob):/i.test(path)) return path; try { return foundry.utils.getRoute(path); } catch { return path; } };
async function exists(path) { try { return await foundry.utils.srcExists(path); } catch { return false; } }
async function decode(ctx, path) {
  try { const response = await fetch(route(path)); if (!response.ok) return null; return await ctx.decodeAudioData(await response.arrayBuffer()); }
  catch (error) { console.warn(`Zero | Não foi possível carregar o som «${path}».`, error); return null; }
}

/** Variações do som: os arquivos do usuário (Data/zero-sfx) têm prioridade sobre os do sistema; um caminho informado na atividade toca o próprio arquivo. */
function buffersFor(ctx, name) {
  if (!cache.has(name)) {
    cache.set(name, (async () => {
      if (!SOUND_NAMES.includes(name)) { const single = /[./]/.test(name) ? await decode(ctx, name) : null; return single ? [single] : []; }
      for (const ext of EXTENSIONS) {
        if (!(await exists(`zero-sfx/${name}.${ext}`))) continue;
        const found = [await decode(ctx, `zero-sfx/${name}.${ext}`)];
        for (const suffix of VARIANTS.slice(1)) if (await exists(`zero-sfx/${name}${suffix}.${ext}`)) found.push(await decode(ctx, `zero-sfx/${name}${suffix}.${ext}`));
        return found.filter(Boolean);
      }
      const own = await Promise.all(VARIANTS.map(suffix => decode(ctx, `systems/${ZERO_ID}/assets/sfx/${name}${suffix}.ogg`)));
      return own.filter(Boolean);
    })());
  }
  return cache.get(name);
}

/** Toca um som pelo nome (ou caminho de arquivo). `delay` em milissegundos. */
export async function playSound(name, { delay = 0 } = {}) {
  if (!name || name === "none" || !soundsEnabled()) return;
  const ctx = game.audio?.context, level = volume();
  if (!ctx || level <= 0) return;
  try {
    if (ctx.state === "suspended") ctx.resume?.();
    const buffers = await buffersFor(ctx, name);
    if (!buffers.length) return;
    const source = ctx.createBufferSource(), voice = ctx.createGain(), { dry, room } = getChain(ctx), send = ctx.createGain();
    source.buffer = buffers[Math.floor(Math.random() * buffers.length)]; voice.gain.value = 0.9 * level * rnd(0.94, 1.0); source.playbackRate.value = rnd(0.97, 1.03);
    send.gain.value = wetFor(name); source.connect(voice); voice.connect(dry); voice.connect(send); send.connect(room);
    source.start(ctx.currentTime + Math.max(0, delay) / 1000 + 0.005);
  } catch (error) { console.warn("Zero | Falha ao tocar o som.", error); }
}

/** Carrega (aos poucos, em segundo plano) os sons do sistema, para o primeiro uso não esperar o download. */
export async function warmSounds() {
  const ctx = game.audio?.context;
  if (!ctx || !soundsEnabled()) return;
  for (const name of SOUND_NAMES) { await buffersFor(ctx, name); await new Promise(resolve => setTimeout(resolve, 80)); }
}

/** Volume de interface do Foundry (os sons do PSFX seguem o mesmo controle). */
export const soundVolume = () => volume();
