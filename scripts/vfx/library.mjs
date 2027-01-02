/**
 * Animações prontas do Sequencer + JB2A (o mesmo acervo usado nas mesas de D&D). Nada é copiado para o sistema:
 * se os módulos estiverem ativos, o sistema toca as animações deles; sem eles, usa o desenho próprio.
 * Modos: ranged (do atacante até o alvo), melee (golpe voltado ao alvo), target (no alvo), self (em quem usa), area, voice (na boca de quem usa / na área).
 */
import { ZERO_ID } from "../data/zero-data.mjs";
import { lookById } from "../rules/looks.mjs";
import { soundVolume, soundsEnabled } from "./sounds.mjs";

const e = (key, mode, extra = {}) => ({ key: `jb2a.${key}`, mode, ...extra });
export const LIBRARY = {
  slash: e("sword.melee.01.white", "melee"), thrust: e("rapier.melee.01.white", "melee"), smash: e("mace.melee.01.white", "melee"),
  arrow: e("arrow.physical.white.01", "ranged"), projectile: e("boulder.toss.02.01.stone.brown", "ranged"), tracer: e("bullet.01.orange", "ranged"),
  bolt: e("guiding_bolt.01.blueyellow", "ranged"), beam: e("energy_beam.normal.blue.01", "ranged"), lightning: e("lightning_bolt.narrow.blue", "ranged"),
  missiles: e("magic_missile.purple", "ranged", { count: 3 }), frostray: e("ray_of_frost.blue", "ranged"), acid: e("breath_weapons.acid.line.green", "ranged"),
  fireball: e("fireball.beam.orange", "ranged", { impact: "jb2a.fireball.explosion.orange" }),
  burst: e("impact.004.blue", "target", { size: 3 }), pulse: e("healing_generic.burst.greenorange", "target", { size: 3 }),
  heal: e("healing_generic.400px.green", "target", { size: 2.5 }), bless: e("bless.400px.intro.yellow", "target", { size: 3 }),
  barrier: e("shield.01.complete.01.blue", "target", { size: 2 }), haste: e("wind_lines.01.01.white", "target", { size: 2 }),
  wind: e("whirlwind.bluegrey", "target", { size: 2.5 }), arcane: e("swirling_sparkles.01.blue", "target", { size: 2.5 }),
  chains: e("markers.chain.standard.complete.02.red", "target", { size: 2 }), seal: e("magic_signs.circle.02.abjuration.complete.blue", "target", { size: 2.5 }),
  silence: e("soundwave.01.blue", "target", { size: 3, saturate: -0.9, shrink: true }), tar: e("darkness.black", "target", { size: 3 }),
  necro: e("toll_the_dead.green.shockwave", "target", { size: 3 }), trap: e("spike_trap", "target", { size: 2 }),
  iceburst: e("ice_spikes.radial.burst.white", "area", { size: 3 }), firepillar: e("eruption.orange.01", "area", { size: 3 }),
  shockwave: e("thunderwave.center.blue", "area", { size: 5 }), nova: e("template_circle.out_pulse.02.burst.bluewhite", "area", { size: 5 }),
  wave: e("template_circle.out_pulse.02.burst.bluewhite", "area", { size: 5 }),
  "sig-necro": e("eldritch_blast.purple", "ranged", { impact: "jb2a.toll_the_dead.green.shockwave" }),
  "sig-frost": e("ice_spikes.radial.burst.white", "area", { size: 3 }), "sig-pyre": e("eruption.orange.01", "area", { size: 3 }),
  "sig-venom": e("breath_weapons.acid.line.green", "ranged"), "sig-hush": e("soundwave.01.blue", "target", { size: 3.5, saturate: -0.8, shrink: true }),
  "howl-wolf": e("soundwave.01.blue", "voice", { size: 6, count: 3, delay: 500 }),
  "roar-beast": e("soundwave.02.blue", "voice", { size: 6, count: 3, delay: 220, hue: 180 }),
  "roar-dragon": e("soundwave.02.blue", "voice", { size: 10, count: 5, delay: 200, hue: 150 }),
  screech: e("soundwave.02.blue", "voice", { size: 7, count: 5, delay: 110, hue: -150, rate: 1.6 }),
  wail: e("toll_the_dead.green.shockwave", "voice", { size: 8, count: 3, delay: 600, hue: 70, rate: 0.7 })
};
/** Áreas que ficam em campo: versão em loop por aparência (as demais usam o desenho do sistema). */
export const LOOPS = { ice: "jb2a.ice_spikes.radial.loop.white", fire: "jb2a.flames.04.loop.orange", shadow: "jb2a.darkness.black", storm: "jb2a.static_electricity.01.blue" };
export const ASSET_MODES = [["", "Automático"], ["ranged", "Do atacante até o alvo"], ["melee", "Golpe voltado ao alvo"], ["target", "No alvo"], ["self", "Em quem usa"], ["area", "Cobrindo a área"]];

const HUES = { red: 0, orange: 25, brown: 25, yellow: 50, green: 100, blue: 215, purple: 275, pink: 325 };
const hueOf = color => {
  const r = (color >> 16 & 255) / 255, g = (color >> 8 & 255) / 255, b = (color & 255) / 255, max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (!max || d / max < 0.15) return null;
  return (60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4)) % 360;
};
/** Cor escolhida pelo mestre: gira o matiz do vídeo; em vídeos brancos ou cores sem matiz, tinge. */
export function recolor(key, color) {
  const base = String(key).split(".").reverse().map(part => HUES[part.replace(/\d+$/, "")] ?? null).find(value => value !== null) ?? null, target = hueOf(color);
  if (base === null || target === null) return { tint: color };
  return { hue: Math.round(((target - base + 540) % 360) - 180) };
}

export const libraryReady = () => typeof globalThis.Sequence === "function" && Boolean(globalThis.Sequencer?.Database);
const enabled = () => { try { return game.settings.get(ZERO_ID, "libraryAnimations") !== false; } catch { return true; } };
const exists = key => { try { return Sequencer.Database.entryExists(key); } catch { return false; } };
const isFile = asset => asset.includes("/");
const RANGED_HINT = /arrow|bolt|beam|ray|missile|bullet|blast|line|cone|toss|throw|breath|lightning/i;

/** Qual vídeo tocar para estes dados (null = usar o desenho do sistema). */
export function entryFor(data) {
  if (!libraryReady() || data.asset === "builtin") return null;
  if (data.asset) {
    if (!isFile(data.asset) && !exists(data.asset)) return null;
    const known = LIBRARY[data.preset];
    const mode = data.assetMode || (known?.key === data.asset ? known.mode : data.geom ? "area" : RANGED_HINT.test(data.asset) ? "ranged" : "target");
    return { ...(known?.key === data.asset ? known : {}), key: data.asset, mode, size: known?.size ?? 3 };
  }
  const entry = LIBRARY[data.preset];
  if (!entry || !enabled() || !exists(entry.key)) return null;
  // cones, linhas, cruzes e anéis: só os disparos seguem o formato; o resto fica com o desenho do sistema, que respeita a área
  if (data.geom?.shape === "poly" && !(data.geom.kind === "emanation" && data.geom.spread >= 6.28 && !data.geom.rays) && (entry.mode === "area" || entry.mode === "voice")) return null;
  return entry;
}

/** Toca pelo Sequencer, só neste cliente (cada um recebe o mesmo aviso). Devolve false se não houver vídeo para isso. */
export async function playLibrary(data, { opacity = 1, grid = 100 } = {}) {
  const layers = layersFor(data);
  if (!layers.length) return false;
  try {
    const sequence = new Sequence();
    for (const entry of layers) addLayer(sequence, entry, data, opacity, grid);
    await sequence.play();
    return true;
  } catch (error) { console.warn("Zero | Falha ao tocar pelo Sequencer; usando o desenho do sistema.", error); return false; }
}

/** As camadas do compêndio que existem no acervo instalado; sem elas, a animação única da predefinição. */
export function layersFor(data) {
  const look = lookById(data.scene);
  if (look && libraryReady() && enabled() && !data.asset) {
    const shaped = data.geom?.shape === "poly" && !(data.geom.kind === "emanation" && data.geom.spread >= 6.28 && !data.geom.rays);
    const found = shaped ? [] : look.layers.filter(entry => exists(entry.key));
    if (found.length) return found;
  }
  const entry = entryFor(data);
  return entry ? [entry] : [];
}

/** Sons do PSFX da aparência (true = tocou; false = usar os sons do sistema). */
export async function playLibrarySounds(data, { grid = 100 } = {}) {
  const look = lookById(data.scene);
  if (!look || !libraryReady() || !enabled()) return false;
  const level = soundVolume(), feet = data.to && data.from ? Math.hypot(data.to.x - data.from.x, data.to.y - data.from.y) / grid * 5 : 0;
  const range = ["05ft", "15ft", "30ft", "60ft", "90ft"].reduce((best, step) => Math.abs(parseInt(step) - feet) < Math.abs(parseInt(best) - feet) ? step : best, "05ft");
  const found = look.sounds.map(entry => ({ ...entry, path: [`psfx.${entry.key}.${range}`, `psfx.${entry.key}`].find(exists) })).filter(entry => entry.path);
  if (!found.length) return false;
  if (!soundsEnabled() || level <= 0) return true;
  try {
    const sequence = new Sequence();
    for (const entry of found) sequence.sound().file(entry.path).volume(level * 0.8).delay(entry.delay).locally();
    await sequence.play();
    return true;
  } catch (error) { console.warn("Zero | Falha ao tocar o som do PSFX.", error); return false; }
}

function addLayer(sequence, entry, data, opacity, grid) {
  const from = data.from, aimedAt = data.to ?? data.from, geom = data.geom, scale = Math.min(3, Math.max(0.25, Number(data.scale) || 1));
  // golpe ou disparo sem alvo marcado: sai para a direita, em vez de ficar sem direção
  const to = (entry.mode === "ranged" || entry.mode === "melee") && Math.hypot(aimedAt.x - from.x, aimedAt.y - from.y) < grid / 2 ? { x: from.x + grid * 2, y: from.y } : aimedAt;
  const count = Math.max(1, Math.min(24, Number(data.count) || entry.count || 1));
  const center = geom ? { x: geom.cx ?? geom.x, y: geom.cy ?? geom.y } : null;
  const look = data.custom ? recolor(entry.key, data.color) : { hue: entry.hue };
  const dress = effect => {
    effect.opacity(opacity).locally();
    if (look.tint !== undefined) effect.tint(`#${look.tint.toString(16).padStart(6, "0")}`);
    if (look.hue || entry.saturate) effect.filter("ColorMatrix", { ...(look.hue ? { hue: look.hue } : {}), ...(entry.saturate ? { saturate: entry.saturate } : {}) });
    if (entry.rate) effect.playbackRate(entry.rate);
    return effect;
  };
    const effect = dress(sequence.effect().file(entry.key));
    // nas camadas do compêndio o atraso marca a entrada da camada; nas repetições, o intervalo
    const layered = Boolean(data.scene);
    if (layered && entry.delay) effect.delay(entry.delay);
    if (count > 1) effect.repeats(count, layered ? 220 : entry.delay ?? 140);
    if (entry.mode === "ranged") { effect.atLocation(from).stretchTo(to).missed(data.hit === false); if (scale !== 1) effect.scale({ x: 1, y: scale }); }
    else if (entry.mode === "melee") { effect.atLocation(from).rotateTowards(to).missed(data.hit === false); if (scale !== 1) effect.scale(scale); }
    else {
      const at = entry.mode === "self" ? from : entry.mode === "voice" ? center ?? from : entry.mode === "area" ? center ?? to : to;
      const across = geom && (entry.mode === "area" || entry.mode === "voice") ? (geom.shape === "poly" ? geom.reach * 2 : Math.min(geom.w, geom.h)) / grid : entry.size ?? 3;
      effect.atLocation(at).size(across * scale, { gridUnits: true });
      if (entry.shrink) effect.scaleOut(0.1, 1600, { ease: "easeInCubic" });
    }
    if (entry.impact && data.hit !== false && exists(entry.impact)) sequence.effect().file(entry.impact).atLocation(to).size(3 * scale, { gridUnits: true }).delay(900).opacity(opacity).locally();
}

/** Área em campo com o vídeo em loop. Devolve { stop() } ou null. */
export function loopLibrary(id, zone, { opacity = 1, grid = 100 } = {}) {
  const geom = zone.geom, key = LOOPS[zone.style];
  const round = geom.shape === "circle" || geom.shape === "rect" || (geom.kind === "emanation" && geom.spread >= 6.28 && !geom.rays);
  if (!libraryReady() || !enabled() || !key || !round || !exists(key)) return null;
  const name = `${ZERO_ID}-zone-${id}`, center = { x: geom.cx ?? geom.x, y: geom.cy ?? geom.y };
  try {
    new Sequence().effect().file(key).atLocation(center).size({ width: geom.w / grid, height: geom.h / grid }, { gridUnits: true })
      .opacity(opacity).belowTokens().fadeIn(600).fadeOut(700).persist().name(name).locally().play();
  } catch (error) { console.warn("Zero | Área sem vídeo em loop.", error); return null; }
  return { stop() { Sequencer.EffectManager.endEffects({ name }, false); } };
}

/** Caminho do vídeo de uma entrada do banco, para a prévia. */
function previewFile(key) {
  let entry = Sequencer.Database.getEntry(key, { softFail: true });
  if (Array.isArray(entry)) entry = entry[0];
  let file = entry?.file ?? entry;
  if (file && typeof file === "object" && !Array.isArray(file)) file = Object.values(file)[0];
  return Array.isArray(file) ? file[0] : typeof file === "string" ? file : "";
}

/** Lista pesquisável do acervo do Sequencer, com prévia. Devolve a chave escolhida ou null. */
export async function pickLibrary(current = "") {
  if (!libraryReady()) { ui.notifications.warn("Ative os módulos Sequencer e JB2A (Jules & Ben's Animated Assets) para escolher animações prontas."); return null; }
  const all = Sequencer.Database.publicFlattenedSimpleEntries;
  let chosen = current && !isFile(current) ? current : "";
  const result = await foundry.applications.api.DialogV2.wait({
    window: { title: "Animação do Sequencer" }, position: { width: 640 }, rejectClose: false,
    content: `<div class="zero-library"><input type="search" placeholder="Pesquisar: fire, cone, heal, soundwave…" autofocus><ul></ul><div><video autoplay loop muted playsinline></video><p></p></div></div>`,
    buttons: [{ action: "ok", label: "Usar", default: true, callback: () => chosen }, { action: "cancel", label: "Cancelar" }],
    render: (event, dialog) => {
      const root = dialog.element.querySelector(".zero-library"), search = root.querySelector("input"), list = root.querySelector("ul"), video = root.querySelector("video"), label = root.querySelector("p");
      const show = key => {
        chosen = key; label.textContent = key; video.src = previewFile(key);
        for (const item of list.children) item.classList.toggle("active", item.dataset.key === key);
      };
      const fill = () => {
        const words = search.value.toLowerCase().split(/\s+/).filter(Boolean), found = all.filter(key => words.every(word => key.toLowerCase().includes(word)));
        list.replaceChildren(...found.slice(0, 200).map(key => { const item = document.createElement("li"); item.dataset.key = key; item.textContent = key; item.addEventListener("click", () => show(key)); return item; }));
        if (found.length > 200) { const more = document.createElement("li"); more.textContent = `… mais ${found.length - 200}: refine a pesquisa`; list.append(more); }
      };
      search.addEventListener("input", fill); fill();
      if (chosen) show(chosen);
    }
  });
  return result && result !== "cancel" ? result : null;
}
