/**
 * ============================================================================
 *  DUELBOUND - ASSET MAP (art and sounds)
 * ============================================================================
 *  Every sprite and sound in the game is listed here by name.
 *
 *  TO USE YOUR OWN ART:
 *    Save a PNG with the listed file name in the  public/art/  folder (replacing the one there).
 *    One pixel in your PNG is always 3 world units in the game (ART_PIXEL), whatever the picture's
 *    size, so everything keeps the same pixel size. Things that rotate should face RIGHT.
 *    Most of the art there now was drawn by  tools/art/make_art.py  (the fighters: tools/art/characters.py).
 *    A missing file falls back to a placeholder drawn in code (src/render/placeholders.ts).
 *
 *  TO USE YOUR OWN SOUNDS:
 *    Put a .wav / .mp3 / .ogg with the listed file name into  public/sfx/ .
 *    Missing files fall back to a simple generated beep.
 *
 *  "size" only matters for placeholders (world units): PNGs are always 3 units per pixel.
 * ============================================================================
 */

/**
 * Character sprite sheets: one PNG with the frames side by side, left to right.
 * 9 frames = 3 facings x 3 frames each: [idle, walk 1, walk 2] for front (aiming down), then side (aiming right,
 * flipped for left), then back (aiming up). While walking the two walk frames swap back and forth. The gun is drawn separately on top, pointing exactly where you aim.
 * Frames are 21 x 27 pixels, drawn at 3 world units per pixel (so 63 x 81 units).
 * The first frame also becomes the character's menu picture.
 */
export const SHEETS = {
  class_sheriff: { file: 'sheriff_sheet.png', frames: 9 },
  class_refractor: { file: 'refractor_sheet.png', frames: 9 },
  class_builder: { file: 'builder_sheet.png', frames: 9 },
  class_conductor: { file: 'conductor_sheet.png', frames: 9 },
  class_slugger: { file: 'slugger_sheet.png', frames: 9 },
  class_boxer: { file: 'boxer_sheet.png', frames: 9 },
  class_fencer: { file: 'fencer_sheet.png', frames: 9 },
  class_dealer: { file: 'dealer_sheet.png', frames: 9 },
  class_shinobi: { file: 'shinobi_sheet.png', frames: 9 },
  class_shifter: { file: 'shifter_sheet.png', frames: 9 }, // the Shifter as a gorilla
  class_panda: { file: 'panda_sheet.png', frames: 9 }, // ...a panda
  class_cobra: { file: 'cobra_sheet.png', frames: 9 }, // ...a cobra
} as const;
export const ART_PIXEL = 3; // world units per art pixel (arena art is 360 px wide for the 1080-unit arena)

export const SPRITES = {
  // ---- Arena and HUD ----
  arena_floor_team: { file: 'arena_floor_team.png', size: 1800 }, // the same for 2v2 (600 x 600)
  arena_floor: { file: 'arena_floor.png', size: 1080 }, // the whole arena in one 360 x 360 picture
  hud_panel: { file: 'hud_panel.png', size: 420 }, // the panels behind the HUD, left and right of the arena (140 x 360)
  crosshair: { file: 'crosshair.png', size: 36 }, // replaces the mouse cursor

  // ---- Characters ----
  fighter_default: { file: 'fighter_default.png', size: 60 }, // a player with no class
  dummy: { file: 'dummy.png', size: 64 }, // training dummy

  // ---- Boxer ----
  boxer_spring: { file: 'boxer_glove.png', size: 0 }, // LC: the glove on its spring
  boxer_glove: { file: 'boxer_glove.png', size: 0 }, // LC, C: his fist on the way

  // ---- Sheriff ----
  held_sheriff: { file: 'held_sheriff.png', size: 0 }, // the gun in his hand (points right, held at its left end)
  horse: { file: 'horse.png', size: 0 }, // 2 gallop frames side by side, facing right
  sheriff_bullet: { file: 'sheriff_bullet.png', size: 0 }, // revolver shot
  sheriff_lasso: { file: 'sheriff_lasso.png', size: 0 }, // lasso loop (the rope is drawn as a line)
  sheriff_bramble: { file: 'sheriff_bramble.png', size: 0 }, // tumbleweed (drawn at its hitbox size)

  // ---- Refractor ----
  held_refractor: { file: 'held_refractor.png', size: 0 },
  refractor_pellet: { file: 'refractor_pellet.png', size: 0 }, // shotgun pellet
  refractor_mirror: { file: 'refractor_mirror.png', size: 0 }, // mirror (cut to length from the middle; draw it lying flat, left to right)

  // ---- Builder ----
  held_builder: { file: 'held_builder.png', size: 0 },
  held_hammer: { file: 'held_hammer.png', size: 0 }, // his sledge hammer, while swinging
  builder_nail: { file: 'builder_nail.png', size: 0 }, // nail gun shot
  builder_brick: { file: 'builder_brick.png', size: 0 }, // brick fired from a smashed wall
  builder_wall: { file: 'builder_wall.png', size: 0 }, // brick wall (cut to length from the middle; draw it lying flat, left to right)
  builder_furniture_chair: { file: 'builder_chair.png', size: 0 }, // furniture (drawn at its hitbox size)
  builder_furniture_table: { file: 'builder_table.png', size: 0 },
  builder_furniture_couch: { file: 'builder_couch.png', size: 0 },

  // ---- Frog ----
  class_frog: { file: 'frog.png', size: 64 }, // the Frog
  frog_belch: { file: 'frog_belch.png', size: 0 }, // belch (drawn at its hitbox size; flies are drawn around it)
  frog_glob: { file: 'frog_glob.png', size: 0 }, // spat glob of swallowed shots

  // ---- Conductor ----
  held_conductor: { file: 'held_conductor.png', size: 0 }, // his coal shovel
  conductor_coal: { file: 'conductor_coal.png', size: 0 }, // lump of coal
  conductor_ember: { file: 'conductor_ember.png', size: 0 }, // coal that caught fire on the rails
  conductor_tie: { file: 'conductor_tie.png', size: 0 }, // the loop of chain he throws (the chain is drawn as a line)
  train_engine: { file: 'train_engine.png', size: 0 }, // seen from above, going right
  train_car: { file: 'train_car.png', size: 0 },

  // ---- Slugger ----
  held_slugger: { file: 'held_slugger.png', size: 0 }, // the bat in their hands
  slugger_bat: { file: 'held_slugger.png', size: 0 }, // the bat, thrown (the same picture)
  slugger_ball: { file: 'slugger_ball.png', size: 0 },
  slugger_glove: { file: 'slugger_glove.png', size: 0 }, // held out in front while catching
  slugger_return: { file: 'slugger_return.png', size: 0 }, // everything the glove caught, thrown back

  // ---- Fencer ----
  held_fencer: { file: 'held_fencer.png', size: 0 }, // the rapier
  fencer_edge: { file: 'fencer_edge.png', size: 0 }, // the crescent that flies off a cut
  fencer_dagger: { file: 'fencer_dagger.png', size: 0 }, // thrown, and stuck in someone

  // ---- Dealer ----
  held_dealer: { file: 'held_dealer.png', size: 0 }, // a hand of cards
  dealer_ace: { file: 'dealer_ace.png', size: 0 }, // the ace of spades: thrown, on the floor and stuck in someone
  dealer_hole: { file: 'dealer_hole.png', size: 0 }, // the big card on the floor, face down

  // ---- Shinobi ----
  held_shinobi: { file: 'held_shinobi.png', size: 0 }, // a star between his fingers
  shinobi_shuriken: { file: 'shinobi_shuriken.png', size: 0 }, // thrown
  shinobi_kama: { file: 'shinobi_kama.png', size: 0 }, // the sickle at the end of the chain
  shinobi_sword: { file: 'shinobi_sword.png', size: 0 }, // while he's knocking shots away

  // ---- Shifter ----
  held_shifter: { file: 'held_shifter.png', size: 0 }, // the Panda's blowpipe
  shifter_dart: { file: 'shifter_dart.png', size: 0 }, // out of the pipe, and the spears bamboo turns into
  shifter_ball: { file: 'shifter_ball.png', size: 0 }, // the Panda, rolled up
  shifter_bamboo: { file: 'shifter_bamboo.png', size: 0 },
  shifter_fist: { file: 'shifter_fist.png', size: 0 }, // the Gorilla's
  shifter_fangs: { file: 'shifter_fangs.png', size: 0 }, // the Cobra, biting
  shifter_skin: { file: 'shifter_skin.png', size: 0 }, // what the Cobra leaves behind

  // ---- Training ----
  dummy_shot: { file: 'dummy_shot.png', size: 0 }, // what the dummy shoots

  // ---- Ability icons (HUD, screen pixels) ----
  icon_boxer_spring: { file: 'icon_boxer_spring.png', size: 80 },
  icon_boxer_jab: { file: 'icon_boxer_jab.png', size: 80 },
  icon_boxer_step: { file: 'icon_boxer_step.png', size: 80 },
  icon_boxer_out: { file: 'icon_boxer_out.png', size: 80 },
  icon_boxer_haymaker: { file: 'icon_boxer_haymaker.png', size: 80 },
  icon_boxer_ring: { file: 'icon_boxer_ring.png', size: 80 },
  icon_boxer_dash: { file: 'icon_boxer_dash.png', size: 80 },
  icon_sheriff_gun: { file: 'icon_sheriff_gun.png', size: 64 },
  icon_sheriff_lasso: { file: 'icon_sheriff_lasso.png', size: 64 },
  icon_sheriff_bramble: { file: 'icon_sheriff_bramble.png', size: 64 },
  icon_sheriff_horse: { file: 'icon_sheriff_horse.png', size: 64 },
  icon_sheriff_roll: { file: 'icon_sheriff_roll.png', size: 64 },
  icon_refractor_shotgun: { file: 'icon_refractor_shotgun.png', size: 64 },
  icon_refractor_ray: { file: 'icon_refractor_ray.png', size: 64 },
  icon_refractor_mirror: { file: 'icon_refractor_mirror.png', size: 64 },
  icon_refractor_dash: { file: 'icon_refractor_dash.png', size: 64 },
  icon_refractor_phase: { file: 'icon_refractor_phase.png', size: 80 },
  icon_builder_nailgun: { file: 'icon_builder_nailgun.png', size: 64 },
  icon_builder_hammer: { file: 'icon_builder_hammer.png', size: 64 },
  icon_builder_wall: { file: 'icon_builder_wall.png', size: 64 },
  icon_builder_construction: { file: 'icon_builder_construction.png', size: 64 },
  icon_builder_dash: { file: 'icon_builder_dash.png', size: 64 },
  icon_conductor_coal: { file: 'icon_conductor_coal.png', size: 80 },
  icon_conductor_tie: { file: 'icon_conductor_tie.png', size: 80 },
  icon_conductor_track: { file: 'icon_conductor_track.png', size: 80 },
  icon_conductor_train: { file: 'icon_conductor_train.png', size: 80 },
  icon_conductor_dash: { file: 'icon_conductor_dash.png', size: 64 },
  icon_slugger_bat: { file: 'icon_slugger_bat.png', size: 80 },
  icon_slugger_pop: { file: 'icon_slugger_pop.png', size: 80 },
  icon_slugger_glove: { file: 'icon_slugger_glove.png', size: 80 },
  icon_slugger_curveball: { file: 'icon_slugger_curveball.png', size: 80 },
  icon_slugger_dash: { file: 'icon_slugger_dash.png', size: 64 },
  icon_fencer_cut: { file: 'icon_fencer_cut.png', size: 80 },
  icon_fencer_lunge: { file: 'icon_fencer_lunge.png', size: 80 },
  icon_fencer_step: { file: 'icon_fencer_step.png', size: 80 },
  icon_fencer_dagger: { file: 'icon_fencer_dagger.png', size: 80 },
  icon_fencer_dash: { file: 'icon_fencer_dash.png', size: 80 },
  icon_dealer_ace: { file: 'icon_dealer_ace.png', size: 80 },
  icon_dealer_deal: { file: 'icon_dealer_deal.png', size: 80 },
  icon_dealer_reshuffle: { file: 'icon_dealer_reshuffle.png', size: 80 },
  icon_dealer_hole: { file: 'icon_dealer_hole.png', size: 80 },
  icon_dealer_dash: { file: 'icon_dealer_dash.png', size: 80 },
  icon_shinobi_shuriken: { file: 'icon_shinobi_shuriken.png', size: 80 },
  icon_shinobi_kusarigama: { file: 'icon_shinobi_kusarigama.png', size: 80 },
  icon_shinobi_smoke: { file: 'icon_shinobi_smoke.png', size: 80 },
  icon_shinobi_blade: { file: 'icon_shinobi_blade.png', size: 80 },
  icon_shinobi_dash: { file: 'icon_shinobi_dash.png', size: 80 },
  icon_shifter_swap: { file: 'icon_shifter_swap.png', size: 80 },
  icon_shifter_gorilla: { file: 'icon_shifter_gorilla.png', size: 80 },
  icon_shifter_panda: { file: 'icon_shifter_panda.png', size: 80 },
  icon_shifter_cobra: { file: 'icon_shifter_cobra.png', size: 80 },
  icon_shifter_swing: { file: 'icon_shifter_swing.png', size: 80 },
  icon_shifter_clap: { file: 'icon_shifter_clap.png', size: 80 },
  icon_shifter_leap: { file: 'icon_shifter_leap.png', size: 80 },
  icon_shifter_blowdart: { file: 'icon_shifter_blowdart.png', size: 80 },
  icon_shifter_roll: { file: 'icon_shifter_roll.png', size: 80 },
  icon_shifter_bamboo: { file: 'icon_shifter_bamboo.png', size: 80 },
  icon_shifter_bite: { file: 'icon_shifter_bite.png', size: 80 },
  icon_shifter_coil: { file: 'icon_shifter_coil.png', size: 80 },
  icon_shifter_shed: { file: 'icon_shifter_shed.png', size: 80 },
  icon_shifter_dash: { file: 'icon_shifter_dash.png', size: 80 },
  icon_kick: { file: 'icon_kick.png', size: 80 },
  icon_frog_tongue: { file: 'icon_frog_tongue.png', size: 64 },
  icon_frog_belch: { file: 'icon_frog_belch.png', size: 64 },
  icon_frog_goop: { file: 'icon_frog_goop.png', size: 64 },
  icon_frog_swallow: { file: 'icon_frog_swallow.png', size: 64 },
  icon_frog_hop: { file: 'icon_frog_hop.png', size: 64 },
};

export const SOUNDS = {
  hit: { file: 'hit.wav' }, // something took damage
  reset: { file: 'reset.wav' }, // training dummy HP reset
  ui_click: { file: 'ui_click.wav' }, // menu button pressed
  structure_destroyed: { file: 'structure_destroyed.wav' }, // a placeable was shot down
  guard_up: { file: 'guard_up.wav' }, // block: guard up
  guard_hit: { file: 'guard_hit.wav' }, // block: stopped a hit
  guard_break: { file: 'guard_break.wav' }, // block: guard broken
  guard_back: { file: 'guard_back.wav' }, // block: can block again after that
  stage_warning: { file: 'stage_warning.wav' }, // the arena is about to change
  pit_open: { file: 'pit_open.wav' }, // a pit opens
  pit_fall: { file: 'pit_fall.wav' }, // someone falls in
  pit_out: { file: 'pit_out.wav' }, // ...and climbs out
  pillar_up: { file: 'pillar_up.wav' }, // a pillar comes up
  rail_spark: { file: 'rail_spark.wav' }, // Conductor: dashed across his track
  rail_zap: { file: 'rail_zap.wav' }, // Conductor: the sparks got someone
  fizzle: { file: 'fizzle.wav' }, // an ability failed (e.g. no room there)
  bounce: { file: 'bounce.wav' }, // a shot bounced off a wall or structure
  gun_fire: { file: 'gun_fire.wav' }, // Sheriff LC
  lasso_throw: { file: 'lasso_throw.wav' }, // Sheriff RC thrown
  lasso_hit: { file: 'lasso_hit.wav' }, // Sheriff RC caught someone
  bramble_spawn: { file: 'bramble_spawn.wav' }, // Sheriff C
  bramble_hit: { file: 'bramble_hit.wav' }, // tumbleweed touched someone
  horse_call: { file: 'horse_call.wav' }, // Sheriff V: the horse appears
  horse_leave: { file: 'horse_leave.wav' }, // Sheriff V: the Sheriff hops off
  horse_throw: { file: 'horse_throw.wav' }, // Sheriff V: knocked out of the saddle
  frog_tongue: { file: 'frog_tongue.wav' }, // Frog LC, missed
  frog_tongue_hit: { file: 'frog_tongue_hit.wav' }, // Frog LC, hit
  frog_belch: { file: 'frog_belch.wav' }, // Frog RC
  frog_goop: { file: 'frog_goop.wav' }, // Frog C on / off
  frog_mouth: { file: 'frog_mouth.wav' }, // Frog V: mouth opens
  frog_swallow: { file: 'frog_swallow.wav' }, // Frog V: gulped a shot
  frog_spit: { file: 'frog_spit.wav' }, // Frog V: spat the glob
  frog_hop: { file: 'frog_hop.wav' }, // Frog SPACE
  frog_splash: { file: 'frog_splash.wav' }, // Frog SPACE: big puddle on landing
  roll: { file: 'roll.wav' }, // Sheriff SPACE
  dummy_fire: { file: 'dummy_fire.wav' }, // training dummy shoots
  reload_start: { file: 'reload_start.wav' }, // Sheriff revolver empty, reloading
  reload_done: { file: 'reload_done.wav' }, // Sheriff revolver reloaded
  shotgun_fire: { file: 'shotgun_fire.wav' }, // Refractor LC
  ray_start: { file: 'ray_start.wav' }, // Refractor RC beam starts
  mirror_place: { file: 'mirror_place.wav' }, // Refractor C placed
  mirror_bounce: { file: 'mirror_bounce.wav' }, // a shot bounced off a mirror
  mirror_split: { file: 'mirror_split.wav' }, // a pellet doubled off a mirror
  mirror_break: { file: 'mirror_break.wav' }, // a mirror broke
  dash: { file: 'dash.wav' }, // Refractor / Builder SPACE
  mirrors_fade: { file: 'mirrors_fade.wav' }, // Refractor V
  mirrors_solid: { file: 'mirrors_solid.wav' }, // Refractor V: they stop shots again
  nail_fire: { file: 'nail_fire.wav' }, // Builder LC
  hammer_charge: { file: 'hammer_charge.wav' }, // Builder RC held: winding up
  hammer_ready: { file: 'hammer_ready.wav' }, // Builder RC: wound up, let go to swing
  parry: { file: 'parry.wav' }, // a kick sent something back
  hammer_swing: { file: 'hammer_swing.wav' }, // Builder RC, hit nothing
  hammer_hit: { file: 'hammer_hit.wav' }, // Builder RC, hit something
  wall_place: { file: 'wall_place.wav' }, // Builder C placed
  wall_break: { file: 'wall_break.wav' }, // Builder smashed their wall into bricks
  furniture_build: { file: 'furniture_build.wav' }, // Builder V
  furniture_hit: { file: 'furniture_hit.wav' }, // flung furniture hit someone
  coal_fire: { file: 'coal_fire.wav' }, // Conductor LC
  coal_ignite: { file: 'coal_ignite.wav' }, // Conductor LC: coal catches fire on the rails
  tie_throw: { file: 'tie_throw.wav' }, // Conductor RC thrown
  tie_hit: { file: 'tie_hit.wav' }, // Conductor RC caught someone
  track_lay: { file: 'track_lay.wav' }, // Conductor C
  train_whistle: { file: 'train_whistle.wav' }, // Conductor V: the warning
  train_pass: { file: 'train_pass.wav' }, // Conductor V: the train goes through
  train_hit: { file: 'train_hit.wav' }, // Conductor V: it hit someone
  bat_swing: { file: 'bat_swing.wav' }, // Slugger LC: swing
  bat_hit: { file: 'bat_hit.wav' }, // Slugger LC: the bat hit someone or something
  bat_crack: { file: 'bat_crack.wav' }, // the bat hit the ball
  bat_throw: { file: 'bat_throw.wav' }, // Slugger LC held: the bat is thrown
  bat_catch: { file: 'bat_catch.wav' }, // the bat is back in hand
  ball_pop: { file: 'ball_pop.wav' }, // Slugger RC, and V taking the ball back
  ball_hit: { file: 'ball_hit.wav' }, // the ball hit someone
  pitch: { file: 'pitch.wav' }, // Slugger V: a curveball is thrown
  glove_open: { file: 'glove_open.wav' }, // Slugger C
  glove_catch: { file: 'glove_catch.wav' }, // Slugger C caught something
  glove_throw: { file: 'glove_throw.wav' }, // Slugger C throws it all back
  blade_cut: { file: 'blade_cut.wav' }, // Fencer LC: a slash
  blade_hit: { file: 'blade_hit.wav' }, // Fencer LC: the blade reached them
  lunge_charge: { file: 'lunge_charge.wav' }, // Fencer RC held: drawing back
  lunge_go: { file: 'lunge_go.wav' }, // Fencer RC: off he goes
  lunge_hit: { file: 'lunge_hit.wav' }, // Fencer RC: run through
  lunge_miss: { file: 'lunge_miss.wav' }, // Fencer RC: nobody there
  sidestep: { file: 'sidestep.wav' }, // Fencer C
  riposte: { file: 'riposte.wav' }, // Fencer C: a perfect one, the next lunge is charged
  dagger_throw: { file: 'dagger_throw.wav' }, // Fencer V
  dagger_hit: { file: 'dagger_hit.wav' }, // Fencer V: it stuck
  card_throw: { file: 'card_throw.wav' }, // Dealer LC and RC: an ace is thrown
  card_stick: { file: 'card_stick.wav' }, // an ace stuck in someone
  card_shuffle: { file: 'card_shuffle.wav' }, // Dealer C: the aces fly back
  card_place: { file: 'card_place.wav' }, // Dealer V: a card slides across the floor
  card_flip: { file: 'card_flip.wav' }, // Dealer V: someone stepped on it
  flush_deal: { file: 'flush_deal.wav' }, // five aces: the moment before
  flush: { file: 'flush.wav' }, // a flush blows up
  shuriken_throw: { file: 'shuriken_throw.wav' }, // Shinobi LC
  kama_swing: { file: 'kama_swing.wav' }, // Shinobi RC: the sickle goes round
  kama_hook: { file: 'kama_hook.wav' }, // Shinobi RC: it caught someone
  kama_fling: { file: 'kama_fling.wav' }, // Shinobi RC: and lets them go
  smoke_out: { file: 'smoke_out.wav' }, // Shinobi C: gone
  smoke_in: { file: 'smoke_in.wav' }, // Shinobi C: smoke goes up where he'll be
  blade_draw: { file: 'blade_draw.wav' }, // Shinobi V
  blade_deflect: { file: 'blade_deflect.wav' }, // Shinobi V: something was knocked back
  spring_shot: { file: 'spring_shot.wav' }, // Boxer LC
  spring_hit: { file: 'spring_hit.wav' }, // Boxer LC, hit someone
  jab: { file: 'jab.wav' }, // Boxer LC in the ring, hit nothing
  jab_hit: { file: 'jab_hit.wav' }, // Boxer LC in the ring
  cross_hit: { file: 'cross_hit.wav' }, // Boxer LC in the ring, the last of a combination
  step_in: { file: 'step_in.wav' }, // Boxer RC
  step_out: { file: 'step_out.wav' }, // Boxer RC again
  body_shot: { file: 'body_shot.wav' }, // Boxer RC, hit someone
  haymaker_wind: { file: 'haymaker_wind.wav' }, // Boxer C held
  haymaker_full: { file: 'haymaker_full.wav' }, // Boxer C: full power
  haymaker_hit: { file: 'haymaker_hit.wav' }, // Boxer C
  haymaker_miss: { file: 'haymaker_miss.wav' }, // Boxer C, hit nothing
  ring_up: { file: 'ring_up.wav' }, // Boxer V
  ring_break: { file: 'ring_break.wav' }, // Boxer V: caught nobody
  ring_bell: { file: 'ring_bell.wav' }, // Boxer V: the ropes are up
  rope_hit: { file: 'rope_hit.wav' }, // knocked into the ropes
  rope_sling: { file: 'rope_sling.wav' }, // the Boxer off the ropes
  rope_soft: { file: 'rope_soft.wav' }, // walked into the ropes
  wall_slam: { file: 'wall_slam.wav' }, // thrown into a wall
  cobra_dig: { file: 'cobra_dig.wav' }, // Shifter: the Cobra dives into the hole
  cobra_burst: { file: 'cobra_burst.wav' }, // ...and comes up again
  venom_pop: { file: 'venom_pop.wav' }, // Shifter: the Panda rolled into someone with venom in them
  shift_gorilla: { file: 'shift_gorilla.wav' }, // Shifter: now a gorilla
  shift_panda: { file: 'shift_panda.wav' }, // Shifter: now a panda
  shift_cobra: { file: 'shift_cobra.wav' }, // Shifter: now a cobra
  gorilla_swing: { file: 'gorilla_swing.wav' }, // Gorilla LC, hit nothing
  gorilla_hit: { file: 'gorilla_hit.wav' }, // Gorilla LC, hit something
  clap_charge: { file: 'clap_charge.wav' }, // Gorilla RC held: arms going up
  clap: { file: 'clap.wav' }, // Gorilla RC: the shockwave
  leap: { file: 'leap.wav' }, // Gorilla C: off he goes
  leap_land: { file: 'leap_land.wav' }, // Gorilla C: and down
  blowdart: { file: 'blowdart.wav' }, // Panda LC
  panda_roll: { file: 'panda_roll.wav' }, // Panda RC
  panda_bounce: { file: 'panda_bounce.wav' }, // Panda RC: off a wall
  panda_ram: { file: 'panda_ram.wav' }, // Panda RC: into someone
  bamboo_grow: { file: 'bamboo_grow.wav' }, // Panda C
  bamboo_eat: { file: 'bamboo_eat.wav' }, // Panda: rolled through his bamboo
  bamboo_break: { file: 'bamboo_break.wav' }, // Gorilla: clapped at his bamboo
  cobra_snap: { file: 'cobra_snap.wav' }, // Cobra LC, bit nobody
  cobra_bite: { file: 'cobra_bite.wav' }, // Cobra LC, bit someone
  cobra_hiss: { file: 'cobra_hiss.wav' }, // Cobra RC: drawing back
  cobra_coil: { file: 'cobra_coil.wav' }, // Cobra RC: wrapped around someone
  cobra_shed: { file: 'cobra_shed.wav' }, // Cobra C
  ability_ready: { file: 'ability_ready.wav' }, // one of your abilities is back
  coins: { file: 'coins.wav' }, // you got coins, or an achievement
  big_hit: { file: 'big_hit.wav' }, // extra thump under a heavy hit
  ko: { file: 'ko.wav' }, // someone was knocked out
  countdown: { file: 'countdown.wav' }, // 3, 2, 1
  fight_start: { file: 'fight_start.wav' }, // the round begins
  round_win: { file: 'round_win.wav' },
  pick_lock: { file: 'pick_lock.wav' }, // ranked, between rounds: someone has chosen
  round_tie: { file: 'round_tie.wav' },
  match_win: { file: 'match_win.wav' },
  // the results screen, in this order
  card_in: { file: 'card_in.wav' }, // the winner's card flies in
  card_big: { file: 'card_big.wav' }, // ...and grows (you won)
  card_big_lost: { file: 'card_big_lost.wav' }, // ...and grows (you lost)
  card_over: { file: 'card_over.wav' }, // ...and moves to its place
  sheet_line: { file: 'sheet_line.wav' }, // a line of numbers slides in
  count_tick: { file: 'count_tick.wav' }, // numbers running up
  count_done: { file: 'count_done.wav' }, // ...and stopping
  ui_hover: { file: 'ui_hover.wav' }, // mouse over a menu button
};

export type SpriteId = keyof typeof SPRITES | keyof typeof SHEETS;
export type SoundId = keyof typeof SOUNDS;

/** Web address of a sprite's picture (for icons in the HTML menus). */
export const ICON_FILE = (id: string): string => `${import.meta.env.BASE_URL}art/${SPRITES[id as keyof typeof SPRITES]?.file ?? ''}`;
