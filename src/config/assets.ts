/**
 * ============================================================================
 *  DUELBOUND - ASSET MAP (art and sounds)
 * ============================================================================
 *  Every sprite and sound in the game is listed here by name.
 *
 *  TO USE YOUR OWN ART:
 *    Save a PNG with the listed file name in the  public/art/  folder (replacing the one there).
 *    One pixel in your PNG is always 4 world units in the game (ART_PIXEL), whatever the picture's
 *    size, so everything keeps the same pixel size. Things that rotate should face RIGHT.
 *    Most of the art there now was drawn by  tools/art/make_art.py  (based on the Sheriff's sheet).
 *    A missing file falls back to a placeholder drawn in code (src/render/placeholders.ts).
 *
 *  TO USE YOUR OWN SOUNDS:
 *    Put a .wav / .mp3 / .ogg with the listed file name into  public/sfx/ .
 *    Missing files fall back to a simple generated beep.
 *
 *  "size" only matters for placeholders (world units): PNGs are always 4 units per pixel.
 * ============================================================================
 */

/**
 * Character sprite sheets: one PNG with the frames side by side, left to right.
 * 9 frames = 3 facings x 3 frames each: [idle, walk 1, walk 2] for front (aiming down), then side (aiming right,
 * flipped for left), then back (aiming up). While walking the two walk frames swap back and forth. The gun is drawn separately on top, pointing exactly where you aim.
 * Frames are 16 x 20 pixels, drawn at 4 world units per pixel (so 64 x 80 units).
 * The first frame also becomes the character's menu picture.
 */
export const SHEETS = {
  class_sheriff: { file: 'sheriff_sheet.png', frames: 9 },
  class_refractor: { file: 'refractor_sheet.png', frames: 9 },
  class_builder: { file: 'builder_sheet.png', frames: 9 },
  class_conductor: { file: 'conductor_sheet.png', frames: 9 },
  class_slugger: { file: 'slugger_sheet.png', frames: 9 },
} as const;
export const ART_PIXEL = 4; // world units per art pixel (arena art is 270 px wide for the 1080-unit arena)

export const SPRITES = {
  // ---- Arena and HUD ----
  arena_floor: { file: 'arena_floor.png', size: 1080 }, // the whole arena in one 270 x 270 picture
  hud_panel: { file: 'hud_panel.png', size: 420 }, // wooden boards behind the HUD, left and right of the arena (105 x 270)
  crosshair: { file: 'crosshair.png', size: 36 }, // replaces the mouse cursor

  // ---- Characters ----
  fighter_default: { file: 'fighter_default.png', size: 60 }, // a player with no class
  dummy: { file: 'dummy.png', size: 64 }, // training dummy
  class_mage: { file: 'mage.png', size: 64 }, // the Mage

  // ---- Mage ----
  mage_bolt: { file: 'mage_bolt.png', size: 0 }, // staff shot
  mage_watchtower: { file: 'mage_watchtower.png', size: 80 }, // the watchtower structure
  mage_shield: { file: 'mage_shield.png', size: 0 }, // one piece of the curved shield wall (stretched like the mirror; draw it lying flat)
  teleport_marker: { file: 'teleport_marker.png', size: 56 }, // where a teleport will land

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
  slugger_ball_1: { file: 'slugger_ball_1.png', size: 0 }, // bigger and bigger, with every hit on the enemy
  slugger_ball_2: { file: 'slugger_ball_2.png', size: 0 },
  slugger_ball_3: { file: 'slugger_ball_3.png', size: 0 },
  slugger_ball_4: { file: 'slugger_ball_4.png', size: 0 },
  slugger_glove: { file: 'slugger_glove.png', size: 0 }, // held out in front while catching
  slugger_return: { file: 'slugger_return.png', size: 0 }, // everything the glove caught, thrown back

  // ---- Training ----
  dummy_shot: { file: 'dummy_shot.png', size: 0 }, // what the dummy shoots

  // ---- Ability icons (HUD, screen pixels) ----
  icon_mage_staff: { file: 'icon_mage_staff.png', size: 64 },
  icon_mage_shield: { file: 'icon_mage_shield.png', size: 64 },
  icon_mage_watchtower: { file: 'icon_mage_watchtower.png', size: 64 },
  icon_mage_switch: { file: 'icon_mage_switch.png', size: 64 },
  icon_mage_teleport: { file: 'icon_mage_teleport.png', size: 64 },
  icon_sheriff_gun: { file: 'icon_sheriff_gun.png', size: 64 },
  icon_sheriff_lasso: { file: 'icon_sheriff_lasso.png', size: 64 },
  icon_sheriff_bramble: { file: 'icon_sheriff_bramble.png', size: 64 },
  icon_sheriff_horse: { file: 'icon_sheriff_horse.png', size: 64 },
  icon_sheriff_roll: { file: 'icon_sheriff_roll.png', size: 64 },
  icon_refractor_shotgun: { file: 'icon_refractor_shotgun.png', size: 64 },
  icon_refractor_ray: { file: 'icon_refractor_ray.png', size: 64 },
  icon_refractor_mirror: { file: 'icon_refractor_mirror.png', size: 64 },
  icon_refractor_dash: { file: 'icon_refractor_dash.png', size: 64 },
  icon_refractor_shatter: { file: 'icon_refractor_shatter.png', size: 64 },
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
  fizzle: { file: 'fizzle.wav' }, // an ability failed (e.g. teleport spot got blocked)
  reflect: { file: 'reflect.wav' }, // a projectile bounced off a shield
  staff_fire: { file: 'staff_fire.wav' }, // Mage LC
  shield_up: { file: 'shield_up.wav' }, // Mage RC
  tower_build: { file: 'tower_build.wav' }, // Mage C placed
  switch: { file: 'switch.wav' }, // Mage V
  teleport_start: { file: 'teleport_start.wav' }, // Mage SPACE begins
  teleport: { file: 'teleport.wav' }, // Mage SPACE arrives
  bounce: { file: 'bounce.wav' }, // a shot bounced off a wall or structure
  gun_fire: { file: 'gun_fire.wav' }, // Sheriff LC
  lasso_throw: { file: 'lasso_throw.wav' }, // Sheriff RC thrown
  lasso_hit: { file: 'lasso_hit.wav' }, // Sheriff RC caught someone
  bramble_spawn: { file: 'bramble_spawn.wav' }, // Sheriff C
  bramble_hit: { file: 'bramble_hit.wav' }, // tumbleweed touched someone
  horse_call: { file: 'horse_call.wav' }, // Sheriff V: the horse appears
  horse_leave: { file: 'horse_leave.wav' }, // Sheriff V: the Sheriff hops off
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
  shatter: { file: 'shatter.wav' }, // Refractor V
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
  ability_ready: { file: 'ability_ready.wav' }, // one of your abilities is back
  big_hit: { file: 'big_hit.wav' }, // extra thump under a heavy hit
  ko: { file: 'ko.wav' }, // someone was knocked out
  countdown: { file: 'countdown.wav' }, // 3, 2, 1
  fight_start: { file: 'fight_start.wav' }, // the round begins
  round_win: { file: 'round_win.wav' },
  round_tie: { file: 'round_tie.wav' },
  match_win: { file: 'match_win.wav' },
  ui_hover: { file: 'ui_hover.wav' }, // mouse over a menu button
};

export type SpriteId = keyof typeof SPRITES | keyof typeof SHEETS;
export type SoundId = keyof typeof SOUNDS;

/** Web address of a sprite's picture (for icons in the HTML menus). */
export const ICON_FILE = (id: string): string => `${import.meta.env.BASE_URL}art/${SPRITES[id as keyof typeof SPRITES]?.file ?? ''}`;
