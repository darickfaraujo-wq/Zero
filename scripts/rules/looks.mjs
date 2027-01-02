/**
 * Aparência de cada item do compêndio: camadas de vídeo (JB2A), sons (PSFX) e o plano B do próprio sistema.
 * Camada: "chave modo tamanho @atraso ~matiz xVezes !escurece"  (modo: r=disparo, m=golpe, t=alvo, s=quem usa, a=área).
 * Som do PSFX: "chave @atraso". Plano B: predefinição desenhada + sons do sistema ("nome @atraso"). Nada do JB2A ou do PSFX é copiado.
 */
const MODES = { r: "ranged", m: "melee", t: "target", s: "self", a: "area" };
const layer = text => {
  const [key, mode, ...rest] = text.split(" "), out = { key: `jb2a.${key}`, mode: MODES[mode] };
  for (const part of rest) {
    if (part.startsWith("@")) out.delay = Number(part.slice(1));
    else if (part.startsWith("~")) out.hue = Number(part.slice(1));
    else if (part.startsWith("x")) out.count = Number(part.slice(1));
    else if (part === "!") out.shrink = true;
    else out.size = Number(part);
  }
  return out;
};
const sound = text => { const [key, at] = text.split(" @"); return { key, delay: Number(at) || 0 }; };
const list = text => (text ? text.split(";").map(part => part.trim()) : []);
/** look(vídeos, sons PSFX, predefinição do plano B, sons do sistema) */
const look = (video, psfx, preset, own) => ({ layers: list(video).map(layer), sounds: list(psfx).map(sound), preset, own: list(own).map(sound) });

/* peças repetidas */
const CAST = "casting.generic", RUNE = "magic-signs.rune.v1";
const heal = (color = "green", size = 2.5) => look(`healing_generic.400px.${color} t ${size}`, "1st-level-spells.cure-wounds.v1", "heal", "heal; holy @250");
const mend = look("healing_generic.burst.greenorange t 2", "cantrips.mending.v1.001.with-cast", "heal", "heal");
const boon = (color, own = "haste") => look(`condition.boon.01.001.green t 2 ~${color}`, "conditions.boon.001", "pulse", own);
const swift = look("wind_lines.01.01.white s 2", "weapon-swooshes.light.v1.group01", "haste", "haste");
const dodge = look("misty_step.01.blue s 1.5", "2nd-level-spells.misty-step.v1.intro.generic", "haste", "wind");
const vanish = look("smoke.puff.centered.grey s 2.5", "2nd-level-spells.misty-step.v1.complete.generic", "haste", "wind; shadow @150");
const guard = look("shield.01.complete.01.blue s 2", "1st-level-spells.shield-spell.intro.v1", "barrier", "shield");
const strike = look("melee_attack.01.trail.01.orangered s 3", "weapon-swooshes.heavy.v1.group01", "slash", "slash");
const focus = look("magic_signs.circle.02.abjuration.complete.blue s 2.5", `${CAST}.002; ${RUNE}.abjuration.complete @300`, "seal", "arcane");
const surge = look("energy_strands.complete.blue.01 s 2.5 ~60", `${CAST}-v2.001`, "arcane", "arcane; portal @200");
const study = look("detect_magic.circle.blue s 3", "1st-level-spells.identify.themes.arcane", "arcane", "arcane; chime @300");
const gear = (psfx, own) => look("twinkling_stars.points04.white s 1.5", psfx, "arcane", own);

/* ---------- armas, escudos e equipamentos ---------- */
const swing = (key, group, own) => look(`${key} m`, `weapon-swooshes.${group}; weapon-attacks.sword @150`, "slash", own);
const gun = (video, preset = "tracer", own = "shot; shotHit @250") => look(video, "ranged-weapons.guns.single-fire.revolver", preset, own);
const bow = look("arrow.physical.white.01 r", "ranged-weapons.longbow", "arrow", "arrow; arrowHit @450");
const reload = look("", "ranged-weapons.guns.prepare.revolver", "none", "reload");

const EQUIPMENT = {
  "arma-curta": swing("shortsword.melee.01.white", "light.v1.group02", "slash; slashHit @200"),
  "arma-media": swing("sword.melee.01.white", "heavy.v1.group02", "slash; slashHit @220"),
  "arma-grande": swing("greatsword.melee.standard.white", "heavy.v1.group04", "slash; slashHit @300; earth @320"),
  "arma-de-arremesso": look("dagger.throw.01.white r", "weapon-swooshes.light.v1.group04; impacts.slashing @550", "projectile", "slash; arrowHit @450"),
  catalizador: look("mace.melee.01.white m; impact.004.blue t 2 @500 ~60", `weapon-swooshes.heavy.v1.group03; impacts.bludgeoning @350; ${CAST}.002`, "smash", "slash; force @300"),
  "arma-de-fogo-curta": gun("bullet.01.orange r"),
  "arma-de-fogo-media": gun("bullet.01.orange r x2"),
  "arma-de-fogo-de-precisao": look("bullet.02.orange r; impact.004.blue t 1.5 @350 ~-180", "ranged-weapons.guns.prepare.revolver; ranged-weapons.guns.single-fire.revolver @450", "tracer", "reload; shot @450; shotHit @700"),
  "disparo-manual": bow, "disparo-mecanico": look("arrow.physical.white.01 r", "ranged-weapons.longbow; impacts.slashing @500", "arrow", "reload; arrow @200; arrowHit @600"),
  "escudo-pequeno": look("shield.01.complete.01.blue s 1.5", "impacts.bludgeoning", "barrier", "shield"),
  "escudo-medio": look("shield.01.complete.01.blue s 2", "impacts.bludgeoning; 1st-level-spells.shield-spell.intro.v1 @80", "barrier", "shield; force @80"),
  "escudo-grande": look("shield.01.complete.01.blue s 2.5", "impacts.bludgeoning; 1st-level-spells.shield-spell.intro.v1 @80", "barrier", "shield; earth @80"),
  bandagens: mend, "equipamento-medico": heal("green", 2), "kit-cirurgico": mend,
  "ervas-medicinais": look("healing_generic.burst.greenorange t 2", "consumables.food-and-drink.consume.food.chew.soft; 1st-level-spells.cure-wounds.v1 @350", "heal", "heal"),
  "kit-antiveneno": look("healing_generic.400px.green t 2", "consumables.potions-vials.cork-bottle; consumables.potions-vials.drink-liquid @400", "heal", "chime; heal @400"),
  carvao: look("impact.fire.01.orange s 1.5", "casting.fire", "burst", "fire"),
  "emaranhado-de-fios": look("static_electricity.01.blue s 1.5", "casting.sound", "arcane", "electro"),
  "frascos-de-veneno": look("liquid.splash02.red s 1.5 ~100", "consumables.potions-vials.cork-bottle; cantrips.poison-spray @300", "acid", "acid"),
  "galho-energizado": look("static_electricity.01.blue s 2", "impacts.magicaleffects.lightning", "arcane", "electro"),
  "material-vegetal": look("plant_growth.03.square.2x2.complete.greenyellow s 2", "1st-level-spells.entangle.vines.v1.001.intro", "arcane", "earth"),
  "pedra-energizada": look("cast_generic.earth.01.browngreen s 2", "casting.earth", "burst", "earth; zap @200"),
  dinheiro: look("twinkling_stars.points05.orange s 1.5", "", "arcane", "coins"),
  "flechas-virotes": look("", "ranged-weapons.longbow", "none", "reload"),
  "instrumento-de-marcacao": look("magic_signs.rune.abjuration.complete.blue t 2", `${RUNE}.abjuration.complete`, "seal", "seal"),
  "kit-de-carpintaria": gear("doors.clean.close.wooden", "tools"), "kit-de-costura": gear("consumables.food-and-drink.open.food.bag.zip", "cloth"),
  "kit-de-disfarce": vanish, "kit-de-eletronica": look("static_electricity.01.blue s 1.5", "casting.sound", "arcane", "tools; zap @250"),
  "kit-de-ferraria": gear("impacts.bludgeoning", "tools; fire @200"), "kit-de-herbalismo": gear("consumables.potions-vials.cork-bottle", "cloth; acid @200"),
  "kit-de-mecanica": gear("doors.clean.lock.wooden", "tools; reload @200"), "kit-de-sobrevivencia": gear("consumables.food-and-drink.open.food.bag.zip", "cloth; tools @250")
};
for (const ammo of ["municao-308", "municao-45", "municao-50", "municao-9mm"]) EQUIPMENT[ammo] = reload;

/* ---------- magias ---------- */
const SPELLS = {
  agilidade: look("magic_signs.rune.abjuration.complete.blue t 2 ~-100; wind_lines.01.01.white t 2 @600", `${RUNE}.divination.complete; weapon-swooshes.light.v1.group03 @600`, "haste", "arcane; haste @500"),
  "anjo-da-guarda": look("bless.400px.intro.yellow t 3; shield.01.complete.01.blue t 2 @700 ~-170", "1st-level-spells.bless.v1", "bless", "holy; shield @600"),
  breu: look(`darkness.black t 3; toll_the_dead.green.skull_smoke t 2 @400 ~170`, "1st-level-spells.arms-of-hadar.v1", "tar", "tar; shadow @200"),
  burburinho: look("soundwave.01.blue s 4 x3; markers.music_note.blue.01 s 2 @300", "1st-level-spells.dissonant-whispers.v1; incantations.whispers.fem.001.forward.standard @500", "silence", "murmur"),
  choque: look("electric_arc.01 r; electric_arc.02 r @250; static_electricity.01.blue t 1.5 @500", "cantrips.shocking-grasp.v1; impacts.magicaleffects.lightning @300", "lightning", "zap; thunder @250"),
  conducao: look("chain_lightning.primary.blue r", "3rd-level-spells.call-lightning.v1.cast; impacts.magicaleffects.lightning @450", "lightning", "electro; zapHit @450"),
  corrosao: look("breath_weapons.acid.line.green r; liquid.splash02.red t 2.5 @900 ~100", "cantrips.acid-splash; cantrips.poison-spray @250", "sig-venom", "venomshade"),
  "cura-hipotetica": look("magic_signs.circle.02.abjuration.complete.blue t 2 ~-100; cure_wounds.400px.blue t 2 @600 ~-90", "1st-level-spells.cure-wounds.v1", "heal", "arcane; heal @500"),
  direcionamento: look("hunters_mark.pulse.01.green t 2", "cantrips.mind-sliver", "arcane", "arcane; whoosh"),
  duplicata: look("magic_signs.circle.02.abjuration.complete.blue s 2 ~60; particles.outward.greenyellow.01.01 s 2 @500 ~180", `${RUNE}.conjuration.complete`, "arcane", "arcane; portal @300"),
  "criar-duplicata": look("misty_step.01.blue a 2 ~60; smoke.puff.centered.grey a 2 @300", "2nd-level-spells.misty-step.v1.complete.generic", "arcane", "portal; shadow @200"),
  envio: look("energy_strands.complete.blue.01 s 2; twinkling_stars.points04.white s 2 @500", "1st-level-spells.identify.layers", "arcane", "chime; wind @200"),
  "falsa-coragem": look("markers.heart.pink.01 t 2 ~40; condition.boon.01.001.green t 2 @300 ~-110", "conditions.boon.002", "arcane", "arcane; holy @300"),
  "falso-acerto": look("twinkling_stars.points05.orange t 2", "cantrips.prestidigitation.v1.base-layers.001", "arcane", "chime; arcane @150"),
  "falso-impulso": look("impact.004.blue t 2 ~180; wind_lines.01.01.white t 2 @250", "conditions.boon.003; weapon-swooshes.psychic.v1.group01 @200", "haste", "haste; force @200"),
  "falso-vigor": look("healing_generic.burst.greenorange t 2.5 ~-80", "conditions.boon.004; 1st-level-spells.cure-wounds.v1 @250", "heal", "heal; arcane"),
  fortificacao: look("markers.shield.green.01 t 2 ~100; shield.01.complete.01.blue t 2 @200", "1st-level-spells.shield-spell.intro.v1", "barrier", "shield"),
  furacao: look("whirlwind.bluegrey t 3", "cantrips.gust", "wind", "wind"),
  imobilizar: look("magic_signs.rune.abjuration.complete.blue t 2 ~60; markers.chain.standard.complete.02.red t 2.5 @500 ~-90", "1st-level-spells.entangle.vines.v1.001.intro", "chains", "bind"),
  impacto: look("thunderwave.center.blue t 3; shatter.blue t 3 @250", "cantrips.thunderclap", "shockwave", "force; boom @250"),
  impulso: look("wind_lines.01.01.white s 2.5 x2", "weapon-swooshes.light.v1.group05; conditions.boon.005 @200", "haste", "haste; wind @150"),
  inevitabilidade: look("toll_the_dead.green.shockwave t 2.5 ~160", "cantrips.toll-the-dead.ominous-bell", "necro", "necro"),
  "leve-protecao": look("shield.01.complete.01.blue t 2 ~-170", "1st-level-spells.shield-spell.intro.v1", "barrier", "shield; chime @200"),
  "localizacao-espacial": look("detect_magic.circle.blue s 6", "1st-level-spells.detect-magic.v1", "arcane", "arcane; chime @500"),
  "municao-explosiva": look("markers.runes.dark_orange.01 t 2", "casting.fire", "pulse", "fire; seal"),
  "orbe-de-fogo": look("fireball.beam.orange r; fireball.explosion.orange t 4 @1400", "3rd-level-spells.fireball.v1.001.beam; 3rd-level-spells.fireball.v1.001.explosion @1400", "fireball", "fireball; fireballHit @900"),
  "parede-natural": look("cast_generic.earth.01.browngreen a; impact.ground_crack.01.orange a @300", "casting.earth; creature.movement.burrow.breach @350", "burst", "earth; boom @300"),
  "projetil-necrosado": look("eldritch_blast.purple r; toll_the_dead.green.shockwave t 2.5 @900", "cantrips.chill-touch.v1.001; impacts.magicaleffects.necrotic @900", "sig-necro", "boneneedle"),
  "raio-de-gelo": look("ray_of_frost.blue r; ice_spikes.radial.burst.white t 2 @900", "cantrips.ray-of-frost; impacts.magicaleffects.cold @900", "frostray", "frostray; frostHit @700"),
  relampago: look("static_electricity.01.blue t 2", "impacts.magicaleffects.lightning", "pulse", "electro"),
  resfriamento: look("ray_of_frost.blue r; ice_spikes.radial.burst.white t 3 @700", "5th-level-spells.cone-of-cold.v1", "iceburst", "ice; frostHit @600"),
  "segundo-acerto": look("melee_attack.01.trail.01.blueyellow t 3; melee_attack.02.trail.01.blueyellow t 3 @400", "weapon-swooshes.light.v1.group06; weapon-swooshes.light.v1.group01 @400", "arcane", "slash; slash @350"),
  "selar-magia": look("magic_signs.circle.02.abjuration.complete.dark_blue t 3", "magic-signs.circle.v1.abjuration.complete", "seal", "seal"),
  silencio: look("magic_signs.circle.02.abjuration.complete.dark_blue t 2; soundwave.01.blue t 3.5 @200 !", "magic-signs.circle.v1.abjuration.intro; cantrips.mind-sliver @700", "sig-hush", "voidhush"),
  superaquecimento: look("markers.runes.dark_orange.02 t 2; impact.fire.01.orange t 2 @500", "casting.fire", "pulse", "fire"),
  "torre-de-fogo": look("fire_ring.500px.red a ~25; eruption.orange.01 a @500", "casting.fire-side; cantrips.create-bonfire.v1 @500", "sig-pyre", "pyre"),
  "um-quarto": look("twinkling_stars.points04.orange t 2", "cantrips.prestidigitation.v1.base-layers.002", "arcane", "chime; force @150"),
  "vantagem-fisica": boon(-90, "haste; force @200"),
  velocidade: look("wind_lines.01.01.white t 2.5 x3", "cantrips.gust; weapon-swooshes.light.v1.group02 @250", "haste", "haste; wind"),
  "voo-parcial": look("whirlwind.bluegrey t 1.5; butterflies.complete.01.bluepurple t 2 @300", "creature.movement.flight.wings.small", "wind", "wind"),
  "area-congelada": look("ice_spikes.radial.burst.white a", "5th-level-spells.cone-of-cold.v1; impacts.magicaleffects.cold @300", "sig-frost", "frostcrown"),
  "area-de-protecao": look("magic_signs.circle.02.abjuration.complete.blue t 6; shield.01.complete.01.blue t 4 @600", "magic-signs.circle.v1.abjuration.complete", "barrier", "seal; shield @500")
};

/* ---------- atividades encadeadas (pelo nome) e exceções dentro de um item ---------- */
const CHAINED = {
  "parcialmente-cego": look("darkness.black t 1.5", "incantations.whispers.masc.001.forward.standard", "tar", "shadow"),
  contido: look("markers.chain.standard.complete.02.red t 2 ~-90", "1st-level-spells.entangle.vines.v1.001.outro", "chains", "bind"),
  mudo: look("soundwave.01.blue t 2 !", "cantrips.mind-sliver", "silence", "hush"),
  quentura: look("impact.fire.01.orange t 1.5", "impacts.magicaleffects.fire", "pulse", "fire"),
  congelamento: look("ice_spikes.radial.burst.white t 1.5", "impacts.magicaleffects.cold", "pulse", "frostHit"),
  cair: look("impact.ground_crack.01.orange t 2", "impacts.bludgeoning", "pulse", "earth"),
  necrose: look("toll_the_dead.green.skull_smoke t 2 ~170", "cantrips.toll-the-dead.rasping-whispers", "necro", "necro"),
  "marca-de-necrose": look("markers.skull.dark_orange.01 t 1.5 ~-100", "cantrips.toll-the-dead.v1", "necro", "necroHit"),
  "magia-selada": look("magic_signs.rune.abjuration.complete.blue t 1.5", `${RUNE}.abjuration.outro`, "seal", "seal"),
  "vida-temporaria": look("healing_generic.burst.greenorange t 2", "conditions.boon.006", "heal", "heal"),
  "municao-explosiva-dano": look("fireball.explosion.orange t 3", "3rd-level-spells.fireball.v1.001.explosion", "burst", "boom; fire @100"),
  "dano-de-raio-extra": look("lightning_strike.blue t 3", "3rd-level-spells.call-lightning.v1.primary", "lightning", "thunder"),
  "dano-de-fogo-extra": look("impact.fire.01.orange t 2.5", "weapon-swooshes.fire.v1.group01; impacts.magicaleffects.fire @150", "burst", "fire; slashHit"),
  "recarregar-pente": reload, "recarregar-3-balas": reload, "recarregar-1-bala": reload,
  recarregar: look("", "ranged-weapons.guns.prepare.revolver", "none", "reload")
};

/* ---------- talentos ---------- */
const TALENTS = {
  acrescimo: look("bless.400px.intro.yellow t 2.5", "1st-level-spells.bless.v1", "bless", "holy; heal @300"),
  "alivio-rapido": look("healing_generic.400px.green s 2 ~90", "conditions.boon.001", "heal", "chime; heal @200"),
  "anatomia-aplicada": look("hunters_mark.pulse.01.green t 1.5 ~-100", "1st-level-spells.identify.themes.arcane", "arcane", "chime"),
  "arma-de-ocasiao": look("mace.melee.01.white m", "weapon-swooshes.heavy.v1.group05; impacts.bludgeoning @350", "smash", "slash; earth @250"),
  "armadilha-improvisada": look("spike_trap.05x05ft.top.holes.normal.01.01 t 2", "doors.clean.lock.wooden; impacts.slashing @400", "trap", "trap"),
  "armas-duplas": look("melee_attack.01.trail.01.orangered s 3; melee_attack.02.trail.01.orangered s 3 @300", "weapon-swooshes.light.v1.group01; weapon-swooshes.light.v1.group04 @300", "slash", "slash; slash @280"),
  "aumento-gradual": surge, "caminho-arcano": focus,
  "chave-rapida": look("unarmed_strike.physical.01.blue m", "impacts.bludgeoning", "smash", "slash; force @100"),
  "cicatrizacao-leve": heal("green", 2), "cirurgia-relampago": look("cure_wounds.400px.blue t 2 ~-90", "cantrips.mending.v1.001.with-cast", "heal", "haste; heal @200"),
  "corpo-arcano": look("shield.01.complete.01.blue s 2 ~60", "1st-level-spells.shield-spell.intro.v1; casting.generic.002 @150", "barrier", "shield; arcane @200"),
  "curativo-reforcado": mend,
  "dano-furtivo": look("melee_attack.01.trail.01.pinkpurple s 3", "weapon-swooshes.psychic.v1.group01; weapon-attacks.sword @150", "slash", "shadow; slashHit @150"),
  esquiva: dodge, "estado-de-luta": look("soundwave.02.blue s 5 ~150 x2; energy_strands.complete.blue.01 s 2.5 ~150", "creature.dragons.roar.small", "roar-beast", "roar"),
  "fluxo-arcano": surge, "furtividade-assassina": vanish,
  "folego-arcano": look("energy_strands.complete.blue.01 s 3", "casting.generic-v2.001; conditions.boon.002 @400", "arcane", "portal; arcane @300"),
  gambiarra: look("electric_arc.03 s 2; static_electricity.01.blue s 1.5 @300", "casting.sound; impacts.magicaleffects.lightning @400", "arcane", "tools; zap @300"),
  imposicao: look("markers.fear.dark_purple.01 t 2 ~30", "cantrips.thaumaturgy.v1.base-layers.001", "arcane", "force; arcane"),
  inquisicao: look("sacred_flame.target.yellow t 2.5", "cantrips.sacred-flame.v1.001.target", "bless", "holy"),
  inspiracao: look("bardic_inspiration.greenorange t 2.5", "class-features.bardic-inspiration.v1.keyOfC", "bless", "holy; chime @200"),
  "instinto-mortal": look("markers.heart.pink.02 s 2 ~40; divine_smite.caster.blueyellow s 2.5 @400", "class-features.divine-smite.v1.001.caster", "bless", "force; holy @300"),
  "lembranca-vivida": study, "leveza-corporal": look("wind_lines.01.01.white s 2", "creature.movement.flight.landing.impact.small", "wind", "wind; earth @300"),
  "manobra-evasiva": swift, massivo: look("impact.004.blue s 3 ~180; magic_signs.circle.02.abjuration.complete.blue s 2.5", "cantrips.thunderclap", "arcane", "force; arcane"),
  "mentira-convincente": look("soundwave.01.blue s 2 ~80", "incantations.whispers.masc.001.forward.standard", "arcane", "murmur"),
  "maos-firmes": look("twinkling_stars.points04.white s 1.5", "conditions.boon.003", "arcane", "chime"),
  "maos-ageis": swift, "multiplo-suporte": look("particles.outward.greenyellow.01.02 s 6", "1st-level-spells.bless.v1", "bless", "holy; chime @250"),
  "olhar-ameacador": look("markers.fear.dark_purple.02 t 2", "cantrips.thaumaturgy.v1.ominous-whispers.deep", "arcane", "shadow; murmur @150"),
  "palavra-final": look("soundwave.02.blue s 3 ~180; twinkling_stars.points04.orange s 1.5 @400", "cantrips.thaumaturgy.v1.base-layers.002", "arcane", "force; chime @300"),
  "pele-arcana": look("shield.01.complete.01.blue s 2.5 ~60", "1st-level-spells.shield-spell.intro.v1", "barrier", "shield"),
  "primeira-palavra": swift, rapido: swift, "proteger-aliado": guard,
  "queda-controlada": look("smoke.puff.centered.grey s 2", "creature.movement.flight.landing.impact.small", "wind", "earth"),
  "reacao-instintiva": dodge, "reacao-de-evasao": dodge,
  "recarga-rapida": reload,
  "reforco-estrutural": look("impact.ground_crack.01.orange s 2.5; markers.shield.green.01 s 2 @300", "casting.earth; doors.clean.lock.wooden @300", "barrier", "tools; earth @250"),
  reanimar: look("sacred_flame.target.yellow t 2 ~60; healing_generic.400px.green t 3 @600", "class-features.divine-smite.v1.001.target; 1st-level-spells.cure-wounds.v1 @600", "heal", "holy; heal @500"),
  remendar: heal("green", 2.5), "repouso-cuidado": look("healing_generic.400px.green t 3", "1st-level-spells.sleep.v1", "heal", "heal; chime @300"),
  "saida-de-cena": vanish, "sombra-fugidia": vanish, sutura: mend,
  "troca-de-vida": look("energy_strands.complete.blue.01 r ~150; healing_generic.burst.greenorange t 2 @600 ~-80", "impacts.magicaleffects.necrotic; 1st-level-spells.cure-wounds.v1 @500", "heal", "necro; heal @400"),
  "troca-rapida": look("wind_lines.01.01.white s 1.5", "weapon-attacks.sword", "haste", "reload; slash @150"),
  "resistencia-arcana": guard
};
const TABLES = { spell: SPELLS, talent: TALENTS, weapon: EQUIPMENT, equipment: EQUIPMENT };

export const slugOf = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
/** «Arma De Fogo Curta (pré-definição 2)» usa a da arma-base. */
const itemEntry = (table, id) => table?.[id] ?? Object.entries(table ?? {}).filter(([key]) => id.startsWith(`${key}-`)).sort((a, b) => b[0].length - a[0].length)[0]?.[1] ?? null;

/** Identificador da aparência de uma atividade (ou "" quando o item não é do compêndio). */
export function lookId(kind, itemName, activity) {
  const id = slugOf(itemName), act = slugOf(activity?.name), table = TABLES[kind];
  if (!itemEntry(table, id)) return "";
  if (id === "duplicata" && activity?.type === "utility") return "spell/criar-duplicata";
  if (id === "municao-explosiva" && activity?.type === "damage") return "*municao-explosiva-dano";
  return CHAINED[act] ? `*${act}` : `${kind}/${id}`;
}
export function lookById(id) {
  if (!id) return null;
  if (id.startsWith("*")) return CHAINED[id.slice(1)] ?? null;
  const [kind, name] = id.split("/");
  return itemEntry(TABLES[kind], name);
}
export const ALL_LOOKS = () => [...new Set([EQUIPMENT, SPELLS, CHAINED, TALENTS].flatMap(table => Object.values(table)).filter(Boolean))];
