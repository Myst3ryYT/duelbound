/**
 * ============================================================================
 *  DUELBOUND - TUNING
 * ============================================================================
 *  Every gameplay number lives in this one file. Change a value, save, and the
 *  running game picks it up straight away (no restart needed).
 *
 *  Units:
 *    - distances are "world units" (the arena is 1080 x 1080 of them, the full screen height)
 *    - speeds are world units per second
 *    - times are seconds
 *
 *  FORMAT RULES (keep these so the dev panel's "Save" button can rewrite this file):
 *    - one value per line, like:      moveSpeed: 420, // what it does
 *    - a group opens with             name: {
 *      on its own line and closes with  },
 *    - only plain numbers (no maths like 2 * 3)
 * ============================================================================
 */
export const TUNING = {
  world: {
    arenaSize: 1080, // width and height of the square arena (1080 = top to bottom of the screen)
    tickRate: 60, // simulation steps per second (keep at 60 unless you know why)
  },

  player: {
    maxHp: 500, // starting and maximum health of every character
    knockFriction: 7, // how quickly a knockback shove slows down (higher = shorter shove; distance is about speed / this)
    moveSpeed: 300, // top walking speed
    accelFrames: 0, // simulation frames to go from standing still to full speed (stopping is always instant)
    bodyRadius: 22, // size of the body for bumping into walls and other players
    projectileHitRadius: 26, // size of the body when checking if a projectile hits it
    placementCheckRadius: 40, // bigger safety circle used when placing structures near a player
    spawnDistance: 300, // how far from the arena centre each player starts (left and right)
  },

  projectiles: {
    hitboxScale: 1.2, // projectile hitboxes are this much bigger than how they look (1.2 = 20% bigger)
    maxLife: 6, // seconds before any projectile disappears on its own
  },

  // Building: walls, mirrors, furniture and speakers take a moment to put together. They block shots right
  // away, but can't be shattered, smashed, flung or played through until they're finished.
  build: {
    time: 0.3, // seconds it takes to build something
  },

  // Hitstun: a short freeze (no moving, no abilities) for whoever takes a big hit. In frames (60 per second).
  hitstun: {
    hammer: 6, // Builder RC: sledge hammer hit
    kick: 3, // F: kick hit
    gun: 2, // Sheriff LC: revolver hit (tiny, shots come fast)
    furniture: 8, // Builder V: flung furniture hit
    trample: 6, // Sheriff V: horse trample hit
    tongue: 4, // Frog LC: tongue lash
    glob: 6, // Frog V: spat glob
    shatter: 5, // Refractor V: shatter hit
    steam: 4, // Conductor RC: steam blast
    train: 14, // Conductor V: hit by a train
    bass: 5, // DJ RC: bass drop
  },

  // The kick (F), the same for every class.
  kick: {
    damage: 25, // damage to an enemy player hit by the kick
    knockback: 1400, // how hard they're shoved away (starting speed; see player.knockFriction for how far that goes)
    range: 45, // reach of the kick, from the edge of your body
    arcDegrees: 100, // how wide the kick is (degrees)
    cooldown: 1.2, // seconds between kicks
  },

  training: {
    dummyHp: 500, // health of the training dummy
    dummyRadius: 26, // body size of the training dummy
    dummyFireInterval: 1, // seconds between dummy shots (when dummy shooting is switched on)
    dummyShotDamage: 30, // damage of each dummy shot
    dummyShotSpeed: 600, // speed of each dummy shot
    dummyShotSize: 9, // radius of each dummy shot
  },

  match: {
    countdown: 3, // seconds of "3, 2, 1" before each round (nobody can move)
    roundTime: 90, // seconds on the round clock (when it runs out, more HP wins)
    roundsToWin: 2, // rounds needed to win the match (2 = best of 3)
    resultTime: 2.5, // seconds the round result is shown before the next countdown
    tieTime: 2.5, // seconds the tie screen is shown before the round is replayed
  },

  net: {
    snapshotEvery: 2, // online: the host sends the world every this many ticks (2 = 30 times a second)
    interpDelay: 0.08, // online: the guest draws the opponent's side this many seconds in the past, for smooth motion
    reconnectWait: 10, // online: seconds to wait for a dropped player to come back before the other one wins
    maxQueuedInputs: 3, // online: if more guest inputs than this pile up at the host, the oldest are merged so the guest isn't stuck in the past
  },

  bot: {
    easy: { // for learning the game
      reactionTime: 0.5, // seconds after a shot is fired before the bot notices it
      aimJitter: 80, // how much its crosshair wobbles, in world units at medium range (0 = perfect aim)
      leadFactor: 0.2, // how well it predicts where you're moving (1 = perfectly, 0 = shoots where you are)
      dodgeChance: 0.1, // chance it tries to dodge each shot it notices (0..1)
      defendChance: 0.1, // chance it uses a defensive ability (roll, dash...) against a close shot
      abilityRate: 0.35, // how often per second it considers using a cooldown ability
      moveSpeed: 0.75, // share of full walking speed it uses (dodging always uses full speed)
      pauseChance: 0.45, // chance it stands still instead of strafing, each time it changes direction
      clickRate: 3, // clicks per second on click-to-fire weapons (the Sheriff's revolver)
      tactics: 0.1, // 0..1: how often it plays smart: backs off to reload, pushes when you're stunned or reloading, uses combos
      lineOfSight: 0, // 1 = doesn't shoot into walls and walks around them to get a clear shot (0 = off)
      avoidHazards: 0, // 1 = steers around enemy tumbleweeds, slime and charging horses (0 = off)
      kickChance: 0.1, // chance it kicks (F) when you get right up close
      brain: 0, // 0..1: how much it listens to its trained neural network (0 = only the hand-written rules)
      aimDelay: 0.32, // seconds its eyes are behind when aiming: it aims at where you were (guessing ahead by leadFactor)
      handSpeed: 6, // how quickly its crosshair follows what it wants to aim at (higher = snappier; every bot lags and overshoots a bit)
      bankTime: 0, // seconds it needs to line up a ricochet off a mirror (0 = never tries)
      bankError: 20, // how many degrees off its ricochets usually are, and the mirrors it places for them
      restTime: 1.6, // breaks between bursts of shooting (1 = about a second)
      nerves: 0.9, // 0..1: how often a big hit rattles it, which ruins its aim for a moment
    },
    normal: { // a fair fight for new players
      reactionTime: 0.36, // seconds after a shot is fired before the bot notices it
      aimJitter: 58, // how much its crosshair wobbles, in world units at medium range (0 = perfect aim)
      leadFactor: 0.45, // how well it predicts where you're moving (1 = perfectly, 0 = shoots where you are)
      dodgeChance: 0.25, // chance it tries to dodge each shot it notices (0..1)
      defendChance: 0.25, // chance it uses a defensive ability (roll, dash...) against a close shot
      abilityRate: 0.6, // how often per second it considers using a cooldown ability
      moveSpeed: 0.9, // share of full walking speed it uses (dodging always uses full speed)
      pauseChance: 0.25, // chance it stands still instead of strafing, each time it changes direction
      clickRate: 5, // clicks per second on click-to-fire weapons (the Sheriff's revolver)
      tactics: 0.45, // 0..1: how often it plays smart: backs off to reload, pushes when you're stunned or reloading, uses combos
      lineOfSight: 1, // 1 = doesn't shoot into walls and walks around them to get a clear shot (0 = off)
      avoidHazards: 0, // 1 = steers around enemy tumbleweeds, slime and charging horses (0 = off)
      kickChance: 0.35, // chance it kicks (F) when you get right up close
      brain: 0.3, // 0..1: how much it listens to its trained neural network (0 = only the hand-written rules)
      aimDelay: 0.24, // seconds its eyes are behind when aiming: it aims at where you were (guessing ahead by leadFactor)
      handSpeed: 8, // how quickly its crosshair follows what it wants to aim at (higher = snappier; every bot lags and overshoots a bit)
      bankTime: 1.8, // seconds it needs to line up a ricochet off a mirror (0 = never tries)
      bankError: 15, // how many degrees off its ricochets usually are, and the mirrors it places for them
      restTime: 1, // breaks between bursts of shooting (1 = about a second)
      nerves: 0.7, // 0..1: how often a big hit rattles it, which ruins its aim for a moment
    },
    hard: { // knows the game
      reactionTime: 0.25, // seconds after a shot is fired before the bot notices it
      aimJitter: 42, // how much its crosshair wobbles, in world units at medium range (0 = perfect aim)
      leadFactor: 0.7, // how well it predicts where you're moving (1 = perfectly, 0 = shoots where you are)
      dodgeChance: 0.45, // chance it tries to dodge each shot it notices (0..1)
      defendChance: 0.45, // chance it uses a defensive ability (roll, dash...) against a close shot
      abilityRate: 1, // how often per second it considers using a cooldown ability
      moveSpeed: 1, // share of full walking speed it uses (dodging always uses full speed)
      pauseChance: 0.06, // chance it stands still instead of strafing, each time it changes direction
      clickRate: 6.5, // clicks per second on click-to-fire weapons (the Sheriff's revolver)
      tactics: 0.8, // 0..1: how often it plays smart: backs off to reload, pushes when you're stunned or reloading, uses combos
      lineOfSight: 1, // 1 = doesn't shoot into walls and walks around them to get a clear shot (0 = off)
      avoidHazards: 1, // 1 = steers around enemy tumbleweeds, slime and charging horses (0 = off)
      kickChance: 0.7, // chance it kicks (F) when you get right up close
      brain: 0.7, // 0..1: how much it listens to its trained neural network (0 = only the hand-written rules)
      aimDelay: 0.17, // seconds its eyes are behind when aiming: it aims at where you were (guessing ahead by leadFactor)
      handSpeed: 10.5, // how quickly its crosshair follows what it wants to aim at (higher = snappier; every bot lags and overshoots a bit)
      bankTime: 1.1, // seconds it needs to line up a ricochet off a mirror (0 = never tries)
      bankError: 10, // how many degrees off its ricochets usually are, and the mirrors it places for them
      restTime: 0.6, // breaks between bursts of shooting (1 = about a second)
      nerves: 0.45, // 0..1: how often a big hit rattles it, which ruins its aim for a moment
    },
    expert: { // plays like a very good player
      reactionTime: 0.19, // seconds after a shot is fired before the bot notices it
      aimJitter: 31, // how much its crosshair wobbles, in world units at medium range (0 = perfect aim)
      leadFactor: 0.85, // how well it predicts where you're moving (1 = perfectly, 0 = shoots where you are)
      dodgeChance: 0.6, // chance it tries to dodge each shot it notices (0..1)
      defendChance: 0.65, // chance it uses a defensive ability (roll, dash...) against a close shot
      abilityRate: 1.3, // how often per second it considers using a cooldown ability
      moveSpeed: 1, // share of full walking speed it uses (dodging always uses full speed)
      pauseChance: 0, // chance it stands still instead of strafing, each time it changes direction
      clickRate: 8, // clicks per second on click-to-fire weapons (the Sheriff's revolver)
      tactics: 1, // 0..1: how often it plays smart: backs off to reload, pushes when you're stunned or reloading, uses combos
      lineOfSight: 1, // 1 = doesn't shoot into walls and walks around them to get a clear shot (0 = off)
      avoidHazards: 1, // 1 = steers around enemy tumbleweeds, slime and charging horses (0 = off)
      kickChance: 0.9, // chance it kicks (F) when you get right up close
      brain: 1, // 0..1: how much it listens to its trained neural network (0 = only the hand-written rules)
      aimDelay: 0.13, // seconds its eyes are behind when aiming: it aims at where you were (guessing ahead by leadFactor)
      handSpeed: 13, // how quickly its crosshair follows what it wants to aim at (higher = snappier; every bot lags and overshoots a bit)
      bankTime: 0.75, // seconds it needs to line up a ricochet off a mirror (0 = never tries)
      bankError: 7, // how many degrees off its ricochets usually are, and the mirrors it places for them
      restTime: 0.4, // breaks between bursts of shooting (1 = about a second)
      nerves: 0.25, // 0..1: how often a big hit rattles it, which ruins its aim for a moment
    },
    insane: { // a top player on a good day, still human
      reactionTime: 0.14, // seconds after a shot is fired before the bot notices it
      aimJitter: 22, // how much its crosshair wobbles, in world units at medium range (0 = perfect aim)
      leadFactor: 0.95, // how well it predicts where you're moving (1 = perfectly, 0 = shoots where you are)
      dodgeChance: 0.78, // chance it tries to dodge each shot it notices (0..1)
      defendChance: 0.85, // chance it uses a defensive ability (roll, dash...) against a close shot
      abilityRate: 1.7, // how often per second it considers using a cooldown ability
      moveSpeed: 1, // share of full walking speed it uses (dodging always uses full speed)
      pauseChance: 0, // chance it stands still instead of strafing, each time it changes direction
      clickRate: 9, // clicks per second on click-to-fire weapons (the Sheriff's revolver)
      tactics: 1, // 0..1: how often it plays smart: backs off to reload, pushes when you're stunned or reloading, uses combos
      lineOfSight: 1, // 1 = doesn't shoot into walls and walks around them to get a clear shot (0 = off)
      avoidHazards: 1, // 1 = steers around enemy tumbleweeds, slime and charging horses (0 = off)
      kickChance: 1, // chance it kicks (F) when you get right up close
      brain: 1, // 0..1: how much it listens to its trained neural network (0 = only the hand-written rules)
      aimDelay: 0.1, // seconds its eyes are behind when aiming: it aims at where you were (guessing ahead by leadFactor)
      handSpeed: 16, // how quickly its crosshair follows what it wants to aim at (higher = snappier; every bot lags and overshoots a bit)
      bankTime: 0.5, // seconds it needs to line up a ricochet off a mirror (0 = never tries)
      bankError: 5, // how many degrees off its ricochets usually are, and the mirrors it places for them
      restTime: 0.25, // breaks between bursts of shooting (1 = about a second)
      nerves: 0.1, // 0..1: how often a big hit rattles it, which ruins its aim for a moment
    },
    wobbleTime: 0.35, // all difficulties: how slowly the aim wobble drifts (s)
    keyTime: 0.12, // all difficulties: about how long it holds each movement key (s)
    burstMin: 0.7, // all difficulties: shortest burst of shooting (s)
    burstMax: 2, // all difficulties: longest burst of shooting (s)
    panicDamage: 70, // all difficulties: losing this much HP within about a second can rattle it (see nerves)
    strafeMin: 0.8, // all difficulties: shortest time (s) before it changes strafing direction
    strafeMax: 2.2, // all difficulties: longest time (s) before it changes strafing direction
    rangeMage: 460, // all difficulties: distance it likes to keep as a Mage
    rangeSheriff: 380, // all difficulties: distance it likes to keep as a Sheriff
    rangeRefractor: 320, // all difficulties: distance it likes to keep as a Refractor
    rangeBuilder: 260, // all difficulties: distance it likes to keep as a Builder
    rangeFrog: 130, // all difficulties: distance it likes to keep as a Frog
    rangeConductor: 340, // all difficulties: distance it likes to keep as a Conductor
    rangeDj: 360, // all difficulties: distance it likes to keep as a DJ
    campRange: 520, // all difficulties: further away than this it never backs off, so it can't hide in a corner
    trackFear: 90, // when avoiding hazards: how far it stays from your rails while a train is coming
    wallMargin: 140, // all difficulties: how close to a wall it gets before steering back to the middle
    reloadRetreat: 200, // when playing smart: extra distance it keeps while its gun is reloading
    pushRange: 160, // when playing smart: distance it closes to when you're stunned, lassoed or reloading
    lowHpRatio: 0.6, // when playing smart: plays further back when its HP is below this share of yours
  },

  // ---------------------------------------------------------------- MAGE ----
  mage: {
    staff: {
      damage: 45, // LC: damage per bolt
      physics: 1, // LC: how hard bolts shove physics objects (1 = normal)
      speed: 650, // LC: bolt speed
      size: 10, // LC: bolt radius
      fireInterval: 0.45, // LC: seconds between bolts (hold to keep firing)
    },
    shield: {
      charges: 2, // RC: shields stored up
      chargeTime: 10, // RC: seconds for one stored shield to come back
      duration: 3, // RC: seconds before the shield breaks by itself
      speed: 110, // RC: how fast it drifts forward
      distance: 60, // RC: how far in front of the Mage it appears
      arcDegrees: 110, // RC: how far it curves around the Mage (degrees)
      pieces: 5, // RC: straight pieces the curve is made of (more = smoother)
      thickness: 10, // RC: thickness of the wall
      hp: 120, // RC: health of each piece (enemy hits wear it down)
    },
    watchtower: {
      startup: 1, // C: seconds to build before its aura switches on
      hp: 200, // C: health of the tower
      life: 10, // C: seconds it lasts once built
      auraRadius: 220, // C: size of the area around it where the Mage fires faster
      fireRateBonus: 1.6, // C: staff fire rate multiplier inside the aura (1.6 = 60% faster)
      radius: 34, // C: size of the tower (for collisions and placement)
      cooldown: 18, // C: seconds before another tower can be placed (counts from placement)
    },
    switch: {
      turnTime: 1, // V: seconds a projectile takes to slow to a stop and fly back at full speed
      cooldown: 0, // V: seconds before Switch can be used again
    },
    teleport: {
      castTime: 0.35, // SPACE: seconds of animation before you arrive (you can't walk during it)
      cooldown: 8, // SPACE: seconds before teleport can be used again
    },
  },

  // ------------------------------------------------------------- SHERIFF ----
  sheriff: {
    gun: {
      fireInterval: 0.1, // LC: shortest time between shots (one shot per click; this just stops auto-clickers)
      ammo: 6, // LC: shots before the Sheriff has to reload
      reloadTime: 1.8, // LC: seconds to reload (starts by itself when the gun is empty)
      speed: 1100, // LC: bullet speed
      damageNear: 24, // LC: damage at point blank (six shots in a row at point blank = 144)
      stunnedMultiplier: 1.2, // LC: damage is multiplied by this if the target is stunned (a bramble catch)
      physics: 1, // LC: how hard bullets shove physics objects like tumbleweeds and furniture (1 = normal)
      damageFar: 12, // LC: damage at long range
      falloffRange: 700, // LC: distance travelled at which damage has dropped to damageFar
      size: 10.5, // LC: bullet radius
    },
    lasso: {
      range: 800, // RC: how far the lasso flies
      speed: 800, // RC: how fast the lasso flies
      damage: 20, // RC: damage when it catches someone
      pullSpeed: 1000, // RC: how fast the caught player is dragged to the Sheriff
      size: 9, // RC: radius of the lasso loop
      cooldown: 9, // RC: seconds before it can be thrown again
    },
    bramble: {
      spawnDistance: 80, // C: how far from the Sheriff the tumbleweed appears (towards the crosshair)
      tossSpeed: 380, // C: speed it starts rolling at, in the direction you're aiming
      life: 8, // C: seconds before it crumbles on its own
      damage: 30, // C: damage to whoever it touches (the Sheriff too)
      stun: 1, // C: seconds the touched player can't move or use abilities
      restitution: 0.9, // C: bounciness off walls and structures (1 = no speed lost)
      shotImpulse: 700, // C: how much speed a projectile hit adds to it
      weight: 0.3, // C: how heavy it is when objects bump into each other (1 = like furniture; lower = gets knocked around more)
      friction: 0.6, // C: how quickly it slows down by itself (0 = rolls forever)
      size: 42, // C: radius of the tumbleweed
      charges: 3, // C: tumbleweeds stored up (like mirrors)
      chargeTime: 12, // C: seconds for one stored tumbleweed to come back
    },
    horse: {
      duration: 3, // V: seconds the ride lasts
      speed: 650, // V: how fast the horse runs (in the direction you were facing, bouncing off walls)
      hp: 180, // V: the horse's health (damage hits it first; leftover damage hurts you)
      size: 34, // V: body radius while riding (normal is player.bodyRadius)
      structureCost: 40, // V: horse health lost for each structure it smashes through
      trampleDamage: 40, // V: damage to the enemy when you run into them
      trampleKnockback: 900, // V: how hard they're shoved away
      trampleDelay: 1, // V: seconds before you can trample again
      burstShots: 6, // LC while riding: bullets per click
      burstInterval: 0.05, // LC while riding: seconds between those bullets
      burstCooldown: 1, // LC while riding: seconds before the next burst can start
      burstDamageMult: 0.6, // LC while riding: each bullet does this much of normal revolver damage
      cooldown: 14, // V: seconds before it can be called again
    },
    roll: {
      duration: 0.35, // SPACE: seconds the roll lasts
      invincible: 0.2, // SPACE: seconds of invincibility at the start of the roll
      distance: 300, // SPACE: how far the roll goes
      cooldown: 2.5, // SPACE: seconds before rolling again
    },
  },

  // ----------------------------------------------------------- REFRACTOR ----
  refractor: {
    shotgun: {
      pellets: 4, // LC: pellets per shot
      spread: 6, // LC: total spread of the pellets, in degrees
      damage: 14, // LC: damage per pellet (a full 32-pellet volley is a lot, so this stays low)
      physics: 0.4, // LC: how hard pellets shove physics objects (1 = normal)
      speed: 1200, // LC: pellet speed
      size: 7, // LC: pellet radius
      fireInterval: 0.45, // LC: seconds between shots
      splitAngle: 5, // LC: degrees between the two halves when a pellet doubles off your mirror
      maxDoublings: 3, // LC: how many of your mirrors a pellet can double off (3: 4 pellets -> 8 -> 16 -> 32)
    },
    ray: {
      pool: 100, // RC: size of the resource pool (bar next to the crosshair)
      drain: 40, // RC: pool used per second while firing
      refill: 18, // RC: pool regained per second when not firing
      refillDelay: 1, // RC: seconds of not firing before the pool starts refilling
      dps: 90, // RC: damage per second (same after bouncing off mirrors)
      maxReflections: 3, // RC: how many mirrors the beam can bounce off
      tickInterval: 0.1, // RC: seconds between damage ticks
      range: 2500, // RC: total beam length, including bounces
      width: 8, // RC: beam thickness (looks only)
    },
    mirror: {
      maxMirrors: 3, // C: mirrors you can have at once (placing another removes your oldest)
      charges: 3, // C: uses stored up
      chargeTime: 6, // C: seconds for one use to come back
      maxLength: 220, // C: longest mirror (dragging further places it automatically)
      minLength: 40, // C: shortest mirror (shorter drags are ignored)
      hp: 150, // C: mirror health
      life: 8, // C: seconds a mirror lasts before it breaks by itself
      thickness: 10, // C: mirror thickness (for collisions)
    },
    dash: {
      distance: 240, // SPACE: how far the dash goes
      duration: 0.15, // SPACE: seconds the dash takes
      cooldown: 3.5, // SPACE: seconds before dashing again
    },
    shatter: {
      radius: 250, // V: distance from a mirror that gets hurt
      damage: 40, // V: damage per mirror (near 2 mirrors = hit twice)
      cooldown: 20, // V: seconds before it can be used again
    },
  },

  // ------------------------------------------------------------- BUILDER ----
  builder: {
    nailgun: {
      fireInterval: 0.08, // LC: seconds between nails (hold to keep firing)
      speed: 1050, // LC: nail speed
      damage: 9, // LC: damage per nail
      physics: 0.03, // LC: how hard nails shove physics objects like tumbleweeds and furniture (1 = normal; low because he fires so fast)
      ammo: 30, // LC: nails before the Builder has to reload
      reloadTime: 1.7, // LC: seconds to reload (starts by itself when the gun is empty)
      size: 8.08, // LC: nail radius
      spread: 0, // LC: random spread of the nails, in degrees
    },
    hammer: {
      damage: 60, // RC: damage to an enemy player hit by the swing
      knockback: 2200, // RC: how hard an enemy player is shoved away (starting speed; see player.knockFriction for how far that goes)
      structureDamage: 150, // RC: damage to enemy structures and furniture hit by the swing
      range: 80, // RC: reach of the swing, from the edge of the Builder's body
      arcDegrees: 120, // RC: how wide the swing is (degrees)
      flingSpeed: 1000, // RC: speed your furniture flies at when you hit it
      swingTime: 0.2, // RC: length of the swing animation (looks only)
      cooldown: 0.9, // RC: seconds between swings
    },
    wall: {
      maxWalls: 2, // C: walls you can have at once (placing another removes your oldest)
      charges: 2, // C: walls stored up
      chargeTime: 9, // C: seconds for one stored wall to come back
      maxLength: 200, // C: longest wall (dragging further places it automatically)
      minLength: 40, // C: shortest wall (shorter drags are ignored)
      hp: 500, // C: wall health
      life: 15, // C: seconds a wall lasts before it crumbles by itself
      thickness: 18, // C: wall thickness
      bricks: 5, // C: bricks fired when you smash your wall with the hammer
      brickDamage: 40, // C: damage per brick
      brickPhysics: 1, // C: how hard bricks shove physics objects (1 = normal)
      brickSpeed: 900, // C: brick speed
      brickSize: 9, // C: brick radius
      brickSpread: 10, // C: random spread of the bricks, in degrees (they leave straight out of the wall)
      brickRange: 450, // C: distance over which a brick slows to a stop (then it vanishes)
    },
    furniture: {
      charges: 3, // V: pieces of furniture stored up (like walls)
      chargeTime: 4, // V: seconds for one stored piece to come back
      maxFurniture: 6, // V: furniture you can have at once (building more removes your oldest)
      pushShare: 0.7, // V: when a player shoves it, this share of the movement goes to the furniture (1 = slides like nothing, 0 = immovable)
      shotImpulse: 1.5, // V: speed added to it per point of damage of a shot that hits it (gunfire nudges it)
      hp: 200, // V: damage it takes from the enemy before it breaks
      size: 40, // V: radius of the furniture
      spawnDistance: 75, // V: how far in front of the Builder it appears
      life: 30, // V: seconds before it falls apart by itself
      flingDamage: 100, // V: damage when flung furniture hits the enemy
      friction: 3, // V: how quickly it stops sliding when standing around
      flungFriction: 0.6, // V: how quickly it slows down after being flung (lower = flies further)
      minFlingSpeed: 200, // V: below this speed, flung furniture stops being dangerous
      restitution: 0.4, // V: bounciness off walls and structures
    },
    dash: {
      distance: 220, // SPACE: how far the dash goes
      duration: 0.15, // SPACE: seconds the dash takes
      cooldown: 2.5, // SPACE: seconds before dashing again
    },
  },

  // ---------------------------------------------------------------- FROG ----
  frog: {
    slime: {
      pool: 100, // the slime pool (the green bar by the crosshair): Belch, Acid Goop and goop-hops use it
      refill: 14, // slime regained per second when not using any
      refillDelay: 0.8, // seconds of not using slime before it starts refilling
      ownSpeedMult: 1.3, // the Frog's walking speed while standing in his own slime (1 = normal)
      enemySlowMult: 0.65, // an enemy's walking speed the moment it touches the Frog's slime
      acidDps: 25, // damage per second to an enemy standing in the Frog's slime (grows with the stack, see stackDpsMult)
      acidTick: 0.25, // seconds between acid damage ticks
      markTime: 3, // seconds an enemy stays MARKED after touching slime (refreshes while it stands in it)
      markMult: 1.5, // damage the Frog's tongue and belch do to a marked enemy, times this
      stackTime: 2, // seconds standing in slime to reach the full stack (the longer you stay, the worse it gets)
      stackSlowMult: 0.4, // an enemy's walking speed at a full stack
      stackDpsMult: 2, // acid damage at a full stack, times acidDps
      lingerDpsMult: 0.5, // acid damage while marked but out of the slime, times the stacked damage
    },
    tongue: {
      damage: 30, // LC: damage to an enemy hit by the tongue (no knockback: it sticks instead)
      stickTime: 0.8, // LC: seconds a hit enemy is slowed ("stuck" to the tongue)
      stickMult: 0.45, // LC: a stuck enemy's walking speed
      range: 240, // LC: how far the tongue reaches, from the edge of the Frog's body
      width: 16, // LC: how thick the tongue's hit area is
      time: 0.18, // LC: how long the tongue stays out (looks only)
      objectFling: 700, // LC: speed it knocks tumbleweeds away at
      cooldown: 0.45, // LC: seconds between lashes
    },
    belch: {
      minCost: 10, // RC: slime used by a quick tap
      drain: 35, // RC: slime used per second while you keep charging
      maxCharge: 1.2, // RC: seconds of holding for a full-power belch
      minDamage: 20, // RC: damage of a quick tap
      maxDamage: 85, // RC: damage when fully charged
      minSpeed: 450, // RC: speed of a quick tap
      maxSpeed: 1000, // RC: speed when fully charged
      minSize: 10, // RC: radius of a quick tap
      maxSize: 22, // RC: radius when fully charged
      cooldown: 0.4, // RC: seconds after a belch before charging the next
    },
    goop: {
      drain: 12, // C: slime used per second while gliding
      speed: 620, // C: top gliding speed (the Frog's own slime makes it faster, like walking)
      accel: 2400, // C: how quickly you speed up / turn (lower = more slippery)
      friction: 3, // C: how quickly you slow down when not pressing a direction (lower = more slippery)
      trailSpacing: 40, // C: distance between slime puddles left behind
      trailRadius: 44, // C: size of each trail puddle
      trailLife: 7, // C: seconds a trail puddle lasts
      maxPuddles: 110, // C: most trail puddles at once (oldest disappear first)
      cooldown: 1, // C: seconds after leaving goop mode before you can enter it again
    },
    swallow: {
      window: 0.8, // V: seconds the mouth stays open
      range: 130, // V: how far in front of the Frog it swallows shots
      coneDegrees: 110, // V: how wide the swallowing cone is (degrees)
      damageMult: 1.5, // V: the spat glob does the swallowed damage times this
      maxStored: 160, // V: most damage that can be stored (so a huge volley can't one-shot)
      objectValue: 40, // V: damage stored for each enemy object swallowed (bramble, flung furniture)
      spitSpeed: 500, // V: speed of the spat glob
      spitMinSize: 12, // V: radius of a small glob
      spitMaxSize: 30, // V: radius of a glob at maxStored
      cooldown: 8, // V: seconds before the mouth can open again (starts after spitting, or after swallowing nothing)
    },
    hop: {
      distance: 300, // SPACE: how far the hop goes (the way you're moving, or the crosshair if standing still)
      duration: 0.35, // SPACE: seconds in the air (sails over structures, objects and slime, and nothing can hit you)
      cost: 8, // SPACE: slime a hop uses (so it can't be spammed forever)
      height: 30, // SPACE: how high the Frog is drawn at the top of the hop (looks only)
      landCost: 35, // SPACE: slime used to splash a big puddle when landing out of goop mode
      landRadius: 110, // SPACE: size of that puddle
      landLife: 6, // SPACE: seconds it lasts
      cooldown: 0.9, // SPACE: seconds before hopping again
    },
  },

  // ----------------------------------------------------------- CONDUCTOR ----
  conductor: {
    coal: {
      damage: 25, // LC: damage per lump of hot coal
      speed: 1000, // LC: coal speed
      size: 10, // LC: coal radius
      fireInterval: 0.35, // LC: seconds between shots (hold to keep firing)
      physics: 0.8, // LC: how hard coal shoves physics objects (1 = normal)
      stokedDamage: 1.5, // LC: coal that crosses your own track catches fire: damage times this
      stokedSpeed: 1.45, // LC: ...and speed times this
      stokedSize: 13, // LC: ...and this radius
    },
    steam: {
      damage: 20, // RC: damage to an enemy caught in the steam
      range: 210, // RC: reach of the steam cone, from the edge of the Conductor's body
      coneDegrees: 70, // RC: how wide the cone is (degrees)
      knockback: 1900, // RC: how hard an enemy is shoved away (use it to put them on the rails)
      deflect: 1, // RC: 1 = also blows enemy shots away (they fly off as harmless puffs), 0 = off
      objectFling: 800, // RC: speed it blows physics objects away at
      showTime: 0.3, // RC: how long the steam is drawn (looks only)
      cooldown: 3.5, // RC: seconds before using it again
    },
    track: {
      life: 14, // C: seconds a track lasts
      maxTracks: 2, // C: tracks you can have at once (laying another removes your oldest)
      charges: 2, // C: tracks stored up
      chargeTime: 6, // C: seconds for one stored track to come back
      width: 30, // C: how close to the middle of the track counts as "on it" (each side)
      dragMin: 60, // C: drag at least this far (while holding C) to aim the track with two points; less counts as a tap
      ownSpeedMult: 1.2, // C: your walking speed on your own track (1 = normal)
    },
    train: {
      warning: 0.7, // V: seconds of whistle and flashing rails before the train arrives
      speed: 1500, // V: how fast the train goes
      length: 330, // V: length of the train
      halfWidth: 46, // V: how far to each side of the rails it hits
      damage: 110, // V: damage to an enemy it hits
      knockback: 2300, // V: how hard it throws them sideways off the rails
      objectFling: 1300, // V: speed it throws physics objects at
      cooldown: 11, // V: seconds before calling it again
    },
    grind: {
      snapRange: 90, // SPACE: how close to your track you have to be to hop onto it
      speed: 1000, // SPACE: how fast you grind along the track
      duration: 0.55, // SPACE: longest grind (press SPACE again to hop off early)
      invincible: 0.18, // SPACE: seconds of invincibility at the start of a grind
      cooldown: 1.6, // SPACE: seconds after a grind before the next one
      hopDistance: 190, // SPACE: away from a track it's a plain hop this far
      hopDuration: 0.16, // SPACE: seconds that hop takes
      hopCooldown: 4, // SPACE: seconds after a plain hop
    },
  },

  // ------------------------------------------------------------------ DJ ----
  dj: {
    vinyl: {
      damage: 17, // LC: damage per record
      speed: 900, // LC: record speed
      size: 10, // LC: record radius
      fireInterval: 0.4, // LC: seconds between throws (hold to keep throwing)
      bounces: 1, // LC: times a record bounces off the arena walls
      physics: 0.6, // LC: how hard records shove physics objects (1 = normal)
      ampDamage: 1.35, // LC: a record thrown into your speaker does this much more damage
      ampSpeed: 1.2, // LC: ...and flies this much faster
    },
    speaker: {
      charges: 2, // C: speakers stored up
      chargeTime: 6, // C: seconds for one stored speaker to come back
      maxSpeakers: 3, // C: speakers you can have at once (placing another removes your oldest)
      range: 420, // C: how far away you can place one
      radius: 28, // C: size of a speaker
      hp: 90, // C: speaker health
      life: 20, // C: seconds a speaker lasts
    },
    bass: {
      windup: 0.3, // RC: seconds of warning before the drop
      damage: 24, // RC: damage from each source (you, and every speaker) that reaches the enemy
      range: 130, // RC: reach of each shockwave, from the edge of you or the speaker
      knockback: 1300, // RC: how hard each one shoves the enemy away from it
      objectFling: 800, // RC: speed it throws physics objects at
      cooldown: 5, // RC: seconds before using it again
    },
    playback: {
      records: 5, // V: how many of your last throws are remembered
      delay: 0.35, // V: seconds before the first record plays
      maxGap: 0.5, // V: pauses in your rhythm longer than this are cut short
      damageMult: 0.7, // V: damage of each played-back record, times a normal record
      cooldown: 10, // V: seconds before using it again
    },
    crossfade: {
      invincible: 0.2, // SPACE: seconds of invincibility after swapping places with a speaker
      cooldown: 6, // SPACE: seconds before using it again
    },
    dash: {
      distance: 200, // SPACE: with no speaker down it's a plain dash this far
      duration: 0.15, // SPACE: seconds the dash takes
      cooldown: 4, // SPACE: seconds after a plain dash
    },
  },

  visuals: {
    damageNumberLife: 0.9, // seconds a floating damage number stays on screen
    damageNumberRise: 60, // how far a damage number floats upwards over its life
    damageNumberMerge: 0.35, // hits on the same target this close together (seconds) add up into one number
    hpTrailDelay: 0.5, // seconds before the white "recent damage" chunk of an HP bar starts shrinking
    hpTrailSpeed: 600, // how fast (HP per second) the white damage chunk shrinks
    flashMinDamage: 15, // a hit this big (or bigger) flashes the victim white (small hits like nails and the Mind Ray don't)
    flashTime: 0.12, // seconds of the white hit flash
    shakeMinDamage: 40, // a hit this big (or bigger) shakes the screen and freezes the game for a split second
    shakeBase: 4, // screen shake strength (pixels) of the smallest shaking hit
    shakePerDamage: 0.07, // extra shake strength per point of damage
    shakeMax: 20, // strongest screen shake (pixels)
    shakeScale: 1, // all screen shake times this (0 = no shake)
    hitstopPerDamage: 0.0011, // hit-stop: seconds the game freezes per point of damage of a big hit (not online)
    hitstopMax: 0.13, // hit-stop: longest freeze (0 = off)
    koSlowTime: 0.8, // seconds of slow motion after a knock-out (not online)
    koSlowSpeed: 0.25, // how fast the game runs during it (1 = normal)
    comboWindow: 1.6, // seconds between hits before your combo counter starts again
    particles: 1, // amount of spark particles (1 = normal, 0 = none, 2 = double)
  },
};

/** The shape of the tuning object. Code uses this type so typos are caught. */
export type Tuning = typeof TUNING;
