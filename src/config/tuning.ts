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
    teamArenaSize: 1800, // 2v2: the arena is bigger than the screen, and the camera follows you
    tickRate: 60, // simulation steps per second (keep at 60 unless you know why)
  },

  player: {
    maxHp: 500, // starting and maximum health of every character
    knockFriction: 7, // how quickly a knockback shove slows down (higher = shorter shove; distance is about speed / this)
    moveSpeed: 300, // top walking speed
    accelFrames: 0, // simulation frames to go from standing still to full speed (stopping is always instant)
    dashCooldown: 1.5, // seconds between dashes (every class; the Sheriff's roll too)
    dashAttackDelay: 0.15, // seconds after a dash before you can attack again (so dashing away is safer than dashing in)
    bodyRadius: 22, // size of the body for bumping into walls and other players
    projectileHitRadius: 26, // size of the body when checking if a projectile hits it
    placementCheckRadius: 40, // bigger safety circle used when placing structures near a player
    slam: {
      minSpeed: 500, // thrown (by the Shinobi) into a wall or something solid: slower than this doesn't count
      damage: 35, // ...the damage that does
      stun: 1, // ...and the seconds it stuns
    },
    spawnDistance: 300, // how far from the arena centre each player starts (left and right)
    spawnApart: 260, // 2v2: how far apart teammates start
  },

  projectiles: {
    hitboxScale: 1.2, // projectile hitboxes are this much bigger than how they look (1.2 = 20% bigger)
    maxLife: 6, // seconds before any projectile disappears on its own
  },

  // Building: walls, mirrors and furniture take a moment to put together. They block shots right
  // away, but can't be smashed or flung until they're finished.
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
    tie: 4, // Conductor RC: caught by the chain
    train: 14, // Conductor V: hit by a train
    bat: 4, // Slugger LC: hit by the bat, swung or thrown
    cut: 2, // Fencer LC: hit by the blade itself
    lunge: 7, // Fencer RC: run through
    flush: 10, // Dealer: a flush blew up
    kusarigama: 4, // Shinobi RC: caught by the sickle
    gorilla: 4, // Shifter LC as the Gorilla
    clap: 8, // Shifter: the Gorilla's shockwave, or landing on someone
    spring: 3, // Boxer LC: the glove on a spring
    jab: 3, // Boxer LC in the ring
    cross: 5, // Boxer LC in the ring: the last punch of a combination
    stepIn: 5, // Boxer RC: the body shot
    haymaker: 9, // Boxer C
    ball: 6, // Slugger: hit by the baseball, or by what the glove throws back
  },

  // The kick (F), the same for every class.
  kick: {
    damage: 25, // damage to an enemy player hit by the kick
    knockback: 1400, // how hard they're shoved away (starting speed; see player.knockFriction for how far that goes)
    range: 45, // reach of the kick, from the edge of your body
    arcDegrees: 100, // how wide the kick is (degrees)
    windup: 0.08, // seconds before the kick lands (the parry works from the moment you press)
    cooldown: 1, // seconds between kicks
    shoveSpeed: 520, // speed of furniture and tumbleweeds you kick while they're just standing there
    shovePower: 0.5, // ...how much of its normal damage such a piece of enemy furniture does to its old owner
    parryWindow: 0.14, // PARRY: seconds after pressing during which flung furniture and tumbleweeds bounce off you
    parryReach: 55, // PARRY: how far from your body it catches things
    parrySpeedup: 1.2, // PARRY: speed of the returned thing, times how fast it came in
    parryMinSpeed: 1100, // PARRY: ...but at least this fast
    parryMaxSpeed: 1900, // PARRY: ...and at most this fast
    parryDamage: 1.2, // PARRY: it does this many times its damage (again for every parry in a rally)
    parryMaxPower: 2, // PARRY: most that can add up to
    parryCooldown: 0.25, // PARRY: seconds before you can kick again after a parry (so you can rally)
    parrySafe: 0.2, // PARRY: seconds nothing can hit you after one
    takenLife: 3, // seconds furniture or a tumbleweed you kicked or parried lasts after that
    warning: 0.24, // PARRY: the hint shows this many seconds before the moment to kick (only for things that are really going to hit you)
  },

  // The block (Left Shift), the same for every class. A full guard is `guard` big.
  block: {
    takes: 0.35, // share of the damage that still gets through (0.35 = 35%)
    arcDegrees: 160, // how wide in front of you it covers (degrees)
    walk: 0.45, // your walking speed while blocking (1 = normal)
    guard: 100, // how much it can take before it breaks
    raise: 8, // used up just by putting it up (so tapping it all the time doesn't pay)
    drain: 30, // used up per second of holding it
    wear: 1.1, // used up per point of damage it stops
    beamWear: 2.5, // the Refractor's beam melts it: that times this
    refillDelay: 0.8, // seconds after letting go before it starts coming back
    refill: 45, // how much comes back per second
    breakStun: 0.9, // seconds you're stunned when it breaks (then you can't block until it's full again)
  },

  // Map events: pits and pillars that come and go during a round (sim/stage.ts).
  stage: {
    first: 9, // seconds into a round before the first one
    every: 6, // seconds of peace between two of them
    warning: 1.5, // seconds the spots are marked on the floor before it happens
    lasts: 14, // seconds it stays
    pitSize: 115, // radius of the pit in the middle
    smallPit: 72, // radius of the smaller pits
    edge: 12, // how far over the edge you can be before you fall
    fallDamage: 45, // damage for falling in
    fallTime: 0.7, // seconds until you're back up
    fallSafe: 0.5, // seconds nothing can hit you after climbing out
    bigPillar: 80, // radius of the huge pillar in the middle
    bigPillarHp: 500, // health of it
    pillar: 36, // radius of the other pillars
    pillarHp: 180, // health of those
  },

  // Match rules. Friendly matches and the admin's test lab change these. 1 = the normal game.
  rules: {
    damage: 1, // all damage, times this
    cooldowns: 1, // length of every cooldown, times this (not the main weapon)
    kick: 1, // 0 = nobody can kick
    parry: 1, // 0 = kicks can't parry
    block: 1, // 0 = nobody can block
    stage: 1, // 0 = no pits and pillars
  },

  // Which abilities each class may use (0 = switched off, 1 = allowed).
  allow: {
    sheriff: {
      primary: 1, // LC
      secondary: 1, // RC
      ability1: 1, // C
      ability2: 1, // V
      mobility: 1, // SPACE
    },
    refractor: {
      primary: 1, // LC
      secondary: 1, // RC
      ability1: 1, // C
      ability2: 1, // V
      mobility: 1, // SPACE
    },
    builder: {
      primary: 1, // LC
      secondary: 1, // RC
      ability1: 1, // C
      ability2: 1, // V
      mobility: 1, // SPACE
    },
    conductor: {
      primary: 1, // LC
      secondary: 1, // RC
      ability1: 1, // C
      ability2: 1, // V
      mobility: 1, // SPACE
    },
    slugger: {
      primary: 1, // LC
      secondary: 1, // RC
      ability1: 1, // C
      ability2: 1, // V
      mobility: 1, // SPACE
    },
    boxer: {
      primary: 1, // LC
      secondary: 1, // RC
      ability1: 1, // C
      ability2: 1, // V
      mobility: 1, // SPACE
    },
    fencer: {
      primary: 1, // LC
      secondary: 1, // RC
      ability1: 1, // C
      ability2: 1, // V
      mobility: 1, // SPACE
    },
    dealer: {
      primary: 1, // LC
      secondary: 1, // RC
      ability1: 1, // C
      ability2: 1, // V
      mobility: 1, // SPACE
    },
    shinobi: {
      primary: 1, // LC
      secondary: 1, // RC
      ability1: 1, // C
      ability2: 1, // V
      mobility: 1, // SPACE
    },
    shifter: {
      primary: 1, // LC
      secondary: 1, // RC
      ability1: 1, // C
      ability2: 1, // V
      mobility: 1, // SPACE
    },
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
    intro: 0, // seconds the two players' cards are shown before the first countdown (ranked switches this on)
    roundTime: 90, // seconds on the round clock (when it runs out, more HP wins)
    roundsToWin: 2, // rounds needed to win the match (2 = best of 3)
    resultTime: 2.5, // seconds the round result is shown before the next countdown
    tieTime: 2.5, // seconds the tie screen is shown before the round is replayed
    newFighters: 0, // 1 = after every round everyone picks another fighter, never the same one twice (ranked switches this on)
    pickTime: 15, // seconds to do that
  },

  net: {
    reconnectWait: 12, // online: seconds a player who lost their connection has to come back before the other one wins
    smoothing: 0.8, // online: when a guess was wrong, things slide to the right place (0 = jump there at once, 0.9 = slowly)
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
      blockChance: 0.05, // chance it blocks each shot it sees coming
      parryChance: 0.03, // chance it parries each tumbleweed or piece of furniture coming at it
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
      blockChance: 0.15, // chance it blocks each shot it sees coming
      parryChance: 0.12, // chance it parries each tumbleweed or piece of furniture coming at it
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
      blockChance: 0.3, // chance it blocks each shot it sees coming
      parryChance: 0.25, // chance it parries each tumbleweed or piece of furniture coming at it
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
      blockChance: 0.45, // chance it blocks each shot it sees coming
      parryChance: 0.35, // chance it parries each tumbleweed or piece of furniture coming at it
      brain: 1, // 0..1: how much it listens to its trained neural network (0 = only the hand-written rules)
      aimDelay: 0.13, // seconds its eyes are behind when aiming: it aims at where you were (guessing ahead by leadFactor)
      handSpeed: 13, // how quickly its crosshair follows what it wants to aim at (higher = snappier; every bot lags and overshoots a bit)
      bankTime: 0.9, // seconds it needs to line up a ricochet off a mirror (0 = never tries)
      bankError: 9, // how many degrees off its ricochets usually are, and the mirrors it places for them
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
      blockChance: 0.55, // chance it blocks each shot it sees coming
      parryChance: 0.5, // chance it parries each tumbleweed or piece of furniture coming at it
      brain: 1, // 0..1: how much it listens to its trained neural network (0 = only the hand-written rules)
      aimDelay: 0.1, // seconds its eyes are behind when aiming: it aims at where you were (guessing ahead by leadFactor)
      handSpeed: 16, // how quickly its crosshair follows what it wants to aim at (higher = snappier; every bot lags and overshoots a bit)
      bankTime: 0.7, // seconds it needs to line up a ricochet off a mirror (0 = never tries)
      bankError: 7, // how many degrees off its ricochets usually are, and the mirrors it places for them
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
    rangeBoxer: 200, // all difficulties: distance it likes to keep as a Boxer
    rangeSheriff: 380, // all difficulties: distance it likes to keep as a Sheriff
    rangeRefractor: 320, // all difficulties: distance it likes to keep as a Refractor
    rangeBuilder: 430, // all difficulties: distance it likes to keep as a Builder
    rangeFrog: 130, // all difficulties: distance it likes to keep as a Frog
    rangeConductor: 340, // all difficulties: distance it likes to keep as a Conductor
    rangeFencer: 250, // all difficulties: distance it likes to keep as a Fencer
    rangeDealer: 360, // all difficulties: distance it likes to keep as a Dealer
    rangeShinobi: 330, // all difficulties: distance it likes to keep as a Shinobi
    rangeGorilla: 130, // all difficulties: distance it likes to keep as a Shifter, while it's the Gorilla
    rangePanda: 380, // ...the Panda
    rangeCobra: 140, // ...the Cobra
    rangeSlugger: 270, // all difficulties: distance it likes to keep as a Slugger
    campRange: 520, // all difficulties: further away than this it never backs off, so it can't hide in a corner
    parryLook: 0.5, // all difficulties: how many seconds ahead it looks for something to parry
    trackFear: 90, // when avoiding hazards: how far it stays from your rails while a train is coming
    wallMargin: 140, // all difficulties: how close to a wall it gets before steering back to the middle
    reloadRetreat: 200, // when playing smart: extra distance it keeps while its gun is reloading
    pushRange: 160, // when playing smart: distance it closes to when you're stunned, lassoed or reloading
    lowHpRatio: 0.6, // when playing smart: plays further back when its HP is below this share of yours
  },

  // --------------------------------------------------------------- BOXER ----
  boxer: {
    spring: {
      damage: 26, // LC: damage of the glove on a spring
      interval: 0.42, // LC: seconds between them (hold to keep going)
      speed: 1750, // LC: how fast it leaves (it slows down all the way)
      range: 440, // LC: how far it gets
      size: 13, // LC: radius
    },
    punch: {
      damage: 8, // LC in the ring: damage of a punch
      lastDamage: 15, // LC in the ring: damage of the last punch of a combination
      interval: 0.12, // LC in the ring: shortest time between punches (one per click)
      lastInterval: 0.2, // LC in the ring: seconds before the next combination
      buffer: 0.16, // LC in the ring: a click this many seconds too early still counts
      range: 66, // LC in the ring: reach, from the edge of his body
      arcDegrees: 100, // LC in the ring: how wide a punch is (degrees)
      knockback: 30, // LC in the ring: how hard a punch shoves them
      lastKnockback: 130, // LC in the ring: how hard the last one of a combination does
      step: 170, // LC in the ring: how hard every punch pulls him along
      memory: 0.7, // LC in the ring: seconds without a punch before he starts over with a new combination
      swingTime: 0.13, // LC in the ring: length of the punch (looks only)
      fling: 500, // LC in the ring: speed of a tumbleweed or baseball he punches
    },
    footwork: {
      walk: 1.12, // he walks this much faster than everyone else
      dash: 0.2, // seconds off his dash for every hit
      stepIn: 0.25, // seconds off Step In for every hit
    },
    stepIn: {
      distance: 330, // RC: the furthest he goes
      minDistance: 120, // RC: the shortest
      speed: 1900, // RC: how fast (nothing can hit him on the way)
      reach: 10, // RC: how close he gets before he hits them
      damage: 28, // RC: damage of the body shot
      outTime: 1.4, // RC: seconds in which he can press again to step out
      outDistance: 330, // RC: how far out he goes
      cooldown: 4.5, // RC: seconds before he can step in again
    },
    haymaker: {
      windup: 0.28, // C: seconds to hold before it can land (let go earlier and nothing happens)
      fullTime: 0.8, // C: seconds to full power
      slow: 0.75, // C: walking speed while winding up (1 = normal)
      minDamage: 46, // C: damage at the shortest windup...
      maxDamage: 80, // C: ...and at full power
      minKnockback: 1500, // C: how hard it shoves them at the shortest windup...
      maxKnockback: 2600, // C: ...and at full power
      range: 74, // C: reach, from the edge of his body
      arcDegrees: 100, // C: how wide it is (degrees)
      structureDamage: 130, // C: damage to enemy structures and furniture
      fling: 1100, // C: speed of a tumbleweed or baseball he hits
      recovery: 0.2, // C: seconds after it before he can punch again
      swingTime: 0.2, // C: length of the swing (looks only)
      cooldown: 5, // C: seconds before the next one
    },
    ring: {
      half: 200, // V: half its size
      reach: 80, // V: how far from him its middle can be (towards the crosshair)
      growTime: 0.45, // V: seconds until the ropes are up (whoever is inside then is caught)
      time: 4, // V: seconds it stands after that
      catchStun: 0.25, // V: seconds that being caught stuns them
      damage: 28, // V: damage of being knocked into the ropes
      daze: 0.4, // V: seconds that dazes them
      hitGap: 0.5, // V: seconds before the ropes can hurt the same person again
      minSpeed: 380, // V: a shove slower than this is only a soft push
      bounce: 1150, // V: speed they come back at, at least
      springiness: 0.75, // V: ...or this share of the speed they hit the ropes with
      sling: 1700, // V: speed the ropes throw the Boxer back at when he dashes into them
      soft: 420, // V: the push for anyone who just walks into them
      escape: 130, // V: this far past the ropes someone counts as out (they jumped)
      cooldown: 15, // V: seconds before the next one
      missCooldown: 6, // V: ...if it caught nobody
    },
    dash: {
      distance: 250, // SPACE: how far the dash goes
      duration: 0.13, // SPACE: seconds the dash takes
    },
  },

  // ------------------------------------------------------------- SHERIFF ----
  sheriff: {
    gun: {
      fireInterval: 0.1, // LC: shortest time between shots (one shot per click; this just stops auto-clickers)
      ammo: 6, // LC: shots before the Sheriff has to reload
      reloadTime: 1.8, // LC: seconds to reload (starts by itself when the gun is empty)
      speed: 1100, // LC: bullet speed
      damage: 18, // LC: damage per bullet, at any distance (six hits in a row = 108)
      stunnedMultiplier: 1.2, // LC: damage is multiplied by this if the target is stunned (a bramble catch)
      physics: 1, // LC: how hard bullets shove physics objects like tumbleweeds and furniture (1 = normal)
      size: 10.5, // LC: bullet radius
    },
    lasso: {
      range: 800, // RC: how far the lasso flies
      speed: 800, // RC: how fast the lasso flies
      damage: 20, // RC: damage when it catches someone
      pullSpeed: 1000, // RC: how fast the caught player is dragged to the Sheriff
      size: 9, // RC: radius of the lasso loop
      cooldown: 6, // RC: seconds before it can be thrown again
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
      charges: 2, // C: tumbleweeds stored up (like mirrors)
      chargeTime: 5.5, // C: seconds for one stored tumbleweed to come back
    },
    horse: {
      duration: 3, // V: seconds the ride lasts
      speed: 650, // V: how fast the horse runs (in the direction you were facing, bouncing off walls)
      hp: 180, // V: the horse's health (damage hits it first; leftover damage hurts you)
      size: 34, // V: body radius while riding (normal is player.bodyRadius)
      heavyHit: 60, // V: this much damage in one hit throws him off (stuns and anything that holds him do too)
      structureCost: 40, // V: horse health lost for each structure it smashes through
      trampleDamage: 40, // V: damage to the enemy when you run into them
      trampleKnockback: 900, // V: how hard they're shoved away
      trampleDelay: 1, // V: seconds before you can trample again
      burstShots: 6, // LC while riding: bullets per click
      burstInterval: 0.05, // LC while riding: seconds between those bullets
      burstCooldown: 1, // LC while riding: seconds before the next burst can start
      burstDamageMult: 0.6, // LC while riding: each bullet does this much of normal revolver damage
      cooldown: 10, // V: seconds before it can be called again
    },
    roll: {
      duration: 0.35, // SPACE: seconds the roll lasts
      invincible: 0.2, // SPACE: seconds of invincibility at the start of the roll
      distance: 300, // SPACE: how far the roll goes
    },
  },

  // ----------------------------------------------------------- REFRACTOR ----
  refractor: {
    shotgun: {
      pellets: 4, // LC: pellets per shot
      spread: 6, // LC: total spread of the pellets, in degrees
      damage: 14, // LC: damage per pellet (a full 16-pellet volley is a lot, so this stays low)
      physics: 0.4, // LC: how hard pellets shove physics objects (1 = normal)
      speed: 1200, // LC: pellet speed
      size: 7, // LC: pellet radius
      fireInterval: 0.45, // LC: seconds between shots
      splitAngle: 5, // LC: degrees between the two halves when a pellet doubles off your mirror
      maxDoublings: 2, // LC: how many of your mirrors a pellet can double off (2: 4 pellets -> 8 -> 16)
    },
    ray: {
      pool: 100, // RC: size of the resource pool (bar next to the crosshair)
      drain: 40, // RC: pool used per second while firing
      refill: 18, // RC: pool regained per second when not firing
      refillDelay: 1, // RC: seconds of not firing before the pool starts refilling
      dps: 80, // RC: damage per second (same after bouncing off mirrors)
      maxReflections: 3, // RC: how many mirrors the beam can bounce off
      tickInterval: 0.1, // RC: seconds between damage ticks
      range: 2500, // RC: total beam length, including bounces
      width: 8, // RC: beam thickness (looks only)
    },
    mirror: {
      maxMirrors: 2, // C: mirrors you can have at once (placing another removes your oldest)
      charges: 2, // C: uses stored up
      chargeTime: 4.5, // C: seconds for one use to come back
      maxLength: 220, // C: longest mirror (dragging further places it automatically)
      minLength: 40, // C: shortest mirror (shorter drags are ignored)
      hp: 150, // C: mirror health
      life: 8, // C: seconds a mirror lasts before it breaks by itself
      thickness: 10, // C: mirror thickness (for collisions)
    },
    dash: {
      distance: 240, // SPACE: how far the dash goes
      duration: 0.15, // SPACE: seconds the dash takes
    },
    phase: {
      time: 3, // V: seconds shots fly through his mirrors (pressing V again ends it early)
      cooldown: 7, // V: seconds before it can be used again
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
      windup: 0.25, // RC: seconds to hold before it can swing (let go earlier and nothing happens)
      strikeTime: 0.07, // RC: seconds from letting go to the hit
      slow: 0.7, // RC: walking speed while it's up, or after a miss (1 = normal)
      missRecovery: 0.3, // RC: seconds you can only walk after hitting nothing at all
      damage: 80, // RC: damage to an enemy player hit by the swing
      knockback: 2200, // RC: how hard an enemy player is shoved away (starting speed; see player.knockFriction for how far that goes)
      structureDamage: 150, // RC: damage to enemy structures and furniture hit by the swing
      range: 80, // RC: reach of the swing, from the edge of the Builder's body
      arcDegrees: 120, // RC: how wide the swing is (degrees)
      flingSpeed: 1350, // RC: speed your furniture flies at when you hit it
      swingTime: 0.2, // RC: length of the swing animation (looks only)
      cooldown: 0.4, // RC: seconds after a swing before winding up the next
    },
    wall: {
      maxWalls: 2, // C: walls you can have at once (placing another removes your oldest)
      charges: 2, // C: walls stored up
      chargeTime: 6, // C: seconds for one stored wall to come back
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
      charges: 2, // V: pieces of furniture stored up (like walls)
      chargeTime: 5, // V: seconds for one stored piece to come back
      maxFurniture: 2, // V: furniture you can have at once (building more removes your oldest)
      pushShare: 0.7, // V: when a player shoves it, this share of the movement goes to the furniture (1 = slides like nothing, 0 = immovable)
      shotImpulse: 1.5, // V: speed added to it per point of damage of a shot that hits it (gunfire nudges it)
      hp: 200, // V: damage it takes from the enemy before it breaks
      size: 40, // V: radius of the furniture
      spawnDistance: 75, // V: how far in front of the Builder it appears
      life: 10, // V: seconds before it falls apart by itself
      flingDamage: 100, // V: damage when flung furniture hits the enemy (as long as it's faster than minFlingSpeed)
      friction: 3, // V: how quickly it stops sliding when standing around
      flungFriction: 0.6, // V: how quickly it slows down after being flung (lower = flies further)
      minFlingSpeed: 350, // V: slower than this, flung furniture has run out of steam and does nothing
      restitution: 0.4, // V: bounciness off walls and structures
    },
    dash: {
      distance: 220, // SPACE: how far the dash goes
      duration: 0.15, // SPACE: seconds the dash takes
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
    tie: {
      range: 640, // RC: how far the chain flies
      speed: 950, // RC: how fast it flies
      size: 9, // RC: radius of the loop
      damage: 15, // RC: damage when it catches someone
      pullSpeed: 1300, // RC: how fast they're yanked onto the track
      hold: 0.8, // RC: seconds they're tied to the rails
      holdNoTrack: 0.4, // RC: seconds they're tied up where they stand if you have no track
      cooldown: 6.5, // RC: seconds before using it again
    },
    track: {
      life: 14, // C: seconds a track lasts
      maxTracks: 1, // C: tracks you can have at once (laying another removes your oldest)
      charges: 1, // C: tracks stored up
      chargeTime: 4, // C: seconds for one stored track to come back
      width: 30, // C: how close to the middle of the track counts as "on it" (each side)
      dragMin: 60, // C: drag at least this far (while holding C) to aim the track with two points; less counts as a tap
      ownSpeedMult: 1.2, // C: your walking speed on your own track (1 = normal)
    },
    train: {
      warning: 0.3, // V: seconds of whistle and flashing rails before the train arrives
      speed: 2100, // V: how fast the train goes
      length: 330, // V: length of the train
      halfWidth: 46, // V: how far to each side of the rails it hits
      damage: 110, // V: damage to an enemy it hits
      knockback: 2300, // V: how hard it throws them sideways off the rails
      objectFling: 1300, // V: speed it throws physics objects at
      cooldown: 7.5, // V: seconds before calling it again
    },
    spark: { // dashing across your own track sends sparks down it, both ways
      speed: 2200, // how fast they run
      damage: 30, // damage to an enemy on the track
      hold: 0.35, // seconds they can't walk after it
    },
    dash: {
      distance: 200, // SPACE: how far the dash goes
      duration: 0.14, // SPACE: seconds the dash takes
    },
  },

  // ------------------------------------------------------------- SLUGGER ----
  slugger: {
    ball: {
      size: 14, // radius of the baseball
      damage: 72, // damage when it hits someone, per 1000 of its speed at that moment
      minSpeed: 380, // slower than this it's harmless and rolls to a stop
      hitSpeed: 900, // speed after the first bat hit
      speedPerHit: 250, // ...and every hit after that sends it off this much faster (a pop or a curveball starts over)
      maxHits: 5, // how many times it can get faster
      homeward: 0.78, // how much a bounce bends towards you (0 = an ordinary bounce, 1 = straight at you)
      hitKeep: 0.65, // share of its speed it keeps when it bounces off someone
      minReturn: 620, // ...but it always comes back at least this fast
      restitution: 0.88, // bounciness off walls and structures
      friction: 0.25, // how quickly it slows down while it's fast
      slowFriction: 2.5, // ...and once it's harmless
      respawn: 1.5, // seconds until you get a new ball after someone's glove caught it
    },
    bat: {
      damage: 50, // LC: damage of a swing
      knockback: 700, // LC: how hard a swing shoves them away
      range: 82, // LC: reach of a swing, from the edge of your body
      arcDegrees: 140, // LC: how wide a swing is (degrees)
      swingTime: 0.14, // LC: seconds the swing keeps hitting
      cooldown: 0.45, // LC: seconds between swings
      ballArc: 240, // LC: how wide a swing is for the ball (degrees): it only has to be roughly in front of you
      ballReach: 14, // LC: extra reach for hitting the ball (swung or thrown), so it's never a pixel off
      structureDamage: 60, // LC: damage to enemy structures and furniture
      holdTime: 0.33, // LC: hold at least this long, then let go, to throw it instead
      throwSpeed: 1100, // LC: speed of the thrown bat
      throwDistance: 440, // LC: how far it flies before it comes back
      throwSize: 26, // LC: radius of the spinning bat
      throwDamage: 40, // LC: damage of the thrown bat, once going out and once coming back
      throwKnockback: 350, // LC: how hard the thrown bat shoves them (the way it's flying)
      hang: 0.12, // LC: seconds it spins in place before coming back
      returnSpeed: 1250, // LC: speed it comes back at
      catchDelay: 0.1, // LC: seconds after catching it before you can swing
      lostTime: 1, // LC: seconds until you get it back after a glove caught it
    },
    pop: {
      time: 0.22, // RC: seconds the ball takes to fly back to you
      distance: 62, // RC: how far in front of you it lands
      cooldown: 1.2, // RC: seconds before popping it again
    },
    glove: {
      time: 3, // C: seconds the glove stays up
      range: 60, // C: how far from the edge of your body it catches things
      arcDegrees: 150, // C: how wide it covers the front (degrees)
      slow: 0.55, // C: your walking speed while it's up (1 = normal)
      giveBack: 0.8, // C: the throw does this share of all the damage it caught
      throwWarning: 0.35, // C: seconds it flashes before the throw
      throwSpeed: 1050, // C: speed of the throw
      minSize: 18, // C: radius of the throw when little was caught
      maxSize: 28, // C: ...and when a lot was
      fullSizeAt: 200, // C: damage at which it's that big
      cooldown: 9, // C: seconds before using it again
    },
    curve: {
      speed: 1150, // V: speed of the pitch
      angle: 68, // V: how far to the side it starts out (degrees)
      minReach: 200, // V: it crosses your line of aim at the crosshair, but never closer than this
      maxReach: 750, // V: ...and never further away
      cooldown: 4, // V: seconds before using it again
    },
    dash: {
      distance: 200, // SPACE: how far the dash goes
      duration: 0.14, // SPACE: seconds the dash takes
    },
  },

  // ------------------------------------------------------------- FENCER -----
  fencer: {
    cut: {
      damage: 34, // LC: damage when the blade itself reaches them
      range: 86, // LC: reach of the blade, from the edge of your body
      arcDegrees: 130, // LC: how wide the slash is (degrees)
      knockback: 180, // LC: how hard the blade shoves them
      interval: 0.26, // LC: seconds between cuts (hold to keep cutting)
      swingTime: 0.12, // LC: length of the slash animation (looks only)
      edgeDamage: 18, // LC: damage of the crescent that flies on when the blade doesn't reach them
      edgeSpeed: 1650, // LC: its starting speed
      edgeRange: 680, // LC: it slows down over this distance, then it's gone
      edgeSize: 23, // LC: its radius
      physics: 0.5, // LC: how hard it shoves tumbleweeds and furniture (1 = normal)
    },
    lunge: {
      minCharge: 0.12, // RC: seconds he always draws back for, even on a quick tap
      chargeTime: 0.6, // RC: seconds of holding for a full lunge
      slow: 0.6, // RC: walking speed while charging (1 = normal)
      minRange: 190, // RC: how far a quick one goes
      maxRange: 430, // RC: ...and a full one
      minDamage: 40, // RC: damage of a quick one
      maxDamage: 90, // RC: ...and a full one
      daggerBonus: 45, // RC: extra damage if his dagger is stuck in them
      daggerKnockback: 1800, // RC: ...and how hard they're thrown then
      feintRange: 115, // RC: how far a feint hops (left click while charging)
      speed: 2600, // RC: how fast he goes
      tip: 20, // RC: how far the blade sticks out in front of him
      knockback: 350, // RC: how hard they're shoved
      hang: 0.07, // RC: after a hit: seconds he stays there before springing back
      returnTime: 0.14, // RC: seconds the way back takes
      missTime: 0.75, // RC: after a miss: seconds he's dizzy and can only stagger around
      missSlow: 0.4, // RC: walking speed while he's dizzy
      structureDamage: 60, // RC: damage to a structure or furniture he runs into
      cooldown: 1.4, // RC: seconds before the next one
    },
    step: {
      distance: 130, // C: how far the sidestep goes
      duration: 0.12, // C: seconds it takes
      invincible: 0.2, // C: seconds nothing can hit him, from the start
      closeCall: 22, // C: something has to pass this close to where he stood to count as a perfect sidestep
      riposteTime: 2, // C: seconds to use the free full charge after a perfect one
      cooldown: 3.5, // C: seconds before using it again
    },
    dagger: {
      damage: 15, // V: damage
      speed: 1500, // V: how fast it flies
      range: 850, // V: how far it flies
      size: 12, // V: radius
      stuck: 3.5, // V: seconds it stays stuck in them
      cooldown: 5, // V: seconds before throwing another
    },
    dash: {
      distance: 200, // SPACE: how far the dash goes
      duration: 0.14, // SPACE: seconds the dash takes
    },
  },

  // ------------------------------------------------------------- DEALER -----
  dealer: {
    ace: {
      damage: 12, // LC: damage per ace
      interval: 0.34, // LC: seconds between throws (hold to keep throwing)
      speed: 1100, // LC: how fast aces fly
      range: 640, // LC: how far they fly before landing on the floor
      size: 11, // LC: radius
      physics: 0.4, // LC: how hard they shove tumbleweeds and furniture (1 = normal)
      stuckTime: 5, // seconds aces stay stuck in someone after the last one hit
      dropTime: 0.8, // ...then one more falls off every this many seconds
      floorTime: 9, // seconds an ace that missed stays on the floor
      maxFloor: 8, // aces on the floor at once (the oldest disappears)
    },
    flush: {
      fuse: 0.45, // seconds between the fifth ace and the explosion
      damage: 85, // damage of a flush
    },
    deal: {
      cards: 4, // RC: aces in the burst
      interval: 0.055, // RC: seconds between them
      damage: 8, // RC: damage per ace
      spread: 13, // RC: how scattered they are (degrees)
      cooldown: 5, // RC: seconds before dealing again
    },
    reshuffle: {
      damage: 10, // C: damage of an ace on its way back
      speed: 950, // C: how fast they come back
      cooldown: 5, // C: seconds before using it again
    },
    hole: {
      range: 420, // V: how far away he can put it
      radius: 34, // V: how close counts as stepping on it
      settle: 0.5, // V: seconds before it works
      life: 14, // V: seconds it lies there
      damage: 15, // V: damage when it turns over
      aces: 2, // V: aces that stick in them
      hold: 0.8, // V: seconds they can't walk
      cooldown: 9, // V: seconds before placing another
    },
    dash: {
      distance: 200, // SPACE: how far the dash goes
      duration: 0.14, // SPACE: seconds the dash takes
    },
  },

  // ------------------------------------------------------------ SHINOBI -----
  shinobi: {
    shuriken: {
      count: 3, // LC: stars per throw
      damage: 11, // LC: damage per star
      spread: 5, // LC: degrees between them
      interval: 0.45, // LC: seconds between throws (hold to keep throwing)
      speed: 1250, // LC: how fast they fly
      range: 800, // LC: how far they fly
      size: 9, // LC: radius
      physics: 0.3, // LC: how hard they shove tumbleweeds and furniture (1 = normal)
    },
    kusarigama: {
      windup: 0.14, // RC: seconds before the sickle starts moving
      swingTime: 0.42, // RC: seconds for the whole circle
      reach: 175, // RC: length of the chain
      slow: 0.7, // RC: walking speed while swinging (1 = normal)
      damage: 40, // RC: damage when it catches someone
      hold: 0.1, // RC: seconds the chain is tight before it swings back
      carryTime: 0.36, // RC: seconds a whole circle back would take with someone on it
      close: 0.5, // RC: this close to his crosshair (in radians) they go straight out
      flingDamage: 15, // RC: damage when they're let go
      fling: 2700, // RC: how hard they fly off towards his crosshair
      cooldown: 5, // RC: seconds before using it again
    },
    smoke: {
      range: 420, // C: how far away he can come back
      time: 0.55, // C: seconds he's gone
      warning: 0.22, // C: seconds before he's back that the second smoke goes up (and he can't change his mind any more)
      safe: 0.1, // C: seconds nothing can hit him after coming back
      cooldown: 7, // C: seconds before using it again
    },
    blade: {
      time: 2, // V: seconds the sword is out
      reach: 34, // V: how far from his body it knocks things away
      scatter: 26, // V: how scattered they fly back (degrees, from one side to the other)
      minSpeed: 900, // V: they fly back at least this fast
      cooldown: 10, // V: seconds before using it again
    },
    dash: {
      distance: 200, // SPACE: how far the dash goes
      duration: 0.14, // SPACE: seconds the dash takes
    },
  },

  // ------------------------------------------------------------ SHIFTER -----
  shifter: {
    swap: {
      cooldown: 1.6, // V: seconds after changing before he can change again
      buffer: 0.35, // V: a press this many seconds too early still counts
      rushTime: 1.2, // V in the middle of a roll: seconds until the Gorilla is back to walking speed
      rushMax: 3.6, // V in the middle of a roll: the most speed it can keep (times walking speed)
      rushDamage: 0.7, // V in the middle of a roll: how much harder the Gorilla's next hit is at that speed (0.7 = 70% more; less as it slows down)
    },
    grey: {
      share: 0.35, // part of the health an animal loses that comes back while he's another one (0..1)
      rate: 9, // health per second that comes back, for each of the other two
    },
    gorilla: {
      walk: 0.95, // walking speed (1 = normal)
      swing: {
        windup: 0.09, // LC: seconds from the click to the hit
        damage: 46, // LC: damage per swing
        range: 74, // LC: reach, from the edge of his body
        arcDegrees: 140, // LC: how wide a swing is (degrees)
        interval: 0.46, // LC: seconds between swings (hold to keep swinging)
        swingTime: 0.18, // LC: length of the swing animation (looks only)
        knockback: 260, // LC: how hard they're shoved
        structureDamage: 70, // LC: damage to enemy structures and furniture
        fling: 700, // LC: speed of tumbleweeds and baseballs he hits
      },
      clap: {
        windup: 0.45, // RC: seconds to hold before he can clap (let go earlier and nothing happens)
        slow: 0.55, // RC: walking speed while his arms go up (1 = normal)
        damage: 60, // RC: damage of the shockwave
        knockback: 1300, // RC: how hard it shoves people
        speed: 1500, // RC: how fast it rolls out
        range: 540, // RC: how far it goes
        arcDegrees: 70, // RC: how wide it is (degrees)
        structureDamage: 500, // RC: damage to enemy structures and furniture
        fling: 1000, // RC: speed of tumbleweeds and baseballs it hits
        cooldown: 5, // RC: seconds before the next one
      },
      leap: {
        range: 520, // C: how far he can jump (the arena is 1080 wide)
        rushRange: 2, // C: ...times up to this much, fresh out of a fast roll
        holeTime: 7, // C: seconds the hole he smashes into the floor stays open
        holeSize: 60, // C: how big it is (radius)
        time: 0.8, // C: seconds in the air
        height: 190, // C: how high it looks
        radius: 115, // C: everything this close to where he lands is hit
        damage: 45, // C: damage of the landing
        knockback: 1000, // C: how hard it shoves people
        structureDamage: 500, // C: damage to enemy structures and furniture
        fling: 900, // C: speed of tumbleweeds and baseballs it hits
        cooldown: 8, // C: seconds before the next one
      },
    },
    panda: {
      walk: 1, // walking speed (1 = normal)
      dart: {
        damage: 26, // LC: damage per dart
        interval: 0.36, // LC: seconds between darts (hold to keep blowing)
        speed: 1300, // LC: how fast they fly
        range: 950, // LC: how far they fly
        size: 8, // LC: radius
        physics: 0.5, // LC: how hard they shove tumbleweeds and furniture (1 = normal)
      },
      roll: {
        duration: 2.4, // RC: seconds of rolling
        speed: 620, // RC: how fast he starts rolling
        maxSpeed: 1500, // RC: the fastest he can get
        minSpeed: 320, // RC: the slowest, after sharp turns
        gain: 520, // RC: speed he gains per second, straight on or in smooth turns
        brake: 1300, // RC: speed he loses per second in sharp turns
        hitGain: 180, // RC: speed he gains by bowling someone over
        popDamage: 34, // RC: extra damage if they have the Cobra's venom in them (it's used up)
        popGain: 320, // RC: ...and extra speed for him
        smooth: 60, // RC: a key up to this many degrees away from where he's going is a smooth turn
        turn: 220, // RC: how fast the movement keys bend his path (degrees per second)
        maxPower: 2, // RC: speed stops adding damage and shoving at this many times what he starts with
        heal: 36, // RC: health he gets back over a whole roll
        damage: 30, // RC: damage to whoever he rolls into (at the speed he starts with; faster hurts more)
        knockback: 900, // RC: how hard they're shoved (same)
        ramDelay: 0.6, // RC: seconds before he can hit someone again
        dizzy: 0.35, // RC: seconds he can only walk after it
        cooldown: 9, // RC: seconds before the next one
      },
      bamboo: {
        range: 330, // C: how far away he can plant it
        radius: 22, // C: size
        hp: 90, // C: health
        life: 16, // C: seconds it stands
        max: 2, // C: how many at once (one more replaces the oldest)
        heal: 40, // C: health for rolling through it
        spears: 5, // C: spears it turns into when the Gorilla claps at it
        spread: 34, // C: degrees from the first spear to the last
        spearDamage: 16, // C: damage per spear
        spearSpeed: 1500, // C: how fast they fly
        spearRange: 700, // C: how far they fly
        spearSize: 8, // C: radius
        cooldown: 6, // C: seconds before the next one
      },
    },
    cobra: {
      walk: 1.12, // walking speed (1 = normal)
      bite: {
        damage: 24, // LC: damage of the bite itself
        range: 88, // LC: reach, from the edge of his body
        arcDegrees: 64, // LC: how wide it is (degrees)
        interval: 0.34, // LC: seconds between bites (hold to keep biting)
        biteTime: 0.14, // LC: length of the bite animation (looks only)
        structureDamage: 20, // LC: damage to enemy structures and furniture
        fling: 400, // LC: speed of tumbleweeds and baseballs he hits
      },
      venom: {
        time: 2.5, // seconds it lasts (a new bite starts it over)
        every: 0.5, // seconds between hits
        damage: 5, // damage per hit
      },
      coil: {
        windup: 0.16, // RC: seconds he draws back first
        distance: 270, // RC: how far he springs
        speed: 1500, // RC: how fast
        reach: 8, // RC: how close is close enough
        damage: 22, // RC: damage of the squeeze
        hold: 1.1, // RC: seconds they can't do anything
        missTime: 0.4, // RC: seconds he can only walk after hitting nobody
        holeReach: 70, // RC: this close to the Gorilla's hole he dives into it instead
        digRange: 640, // RC from the hole: how far away he can come up
        digSpeed: 1150, // RC from the hole: how fast he digs
        digMin: 0.32, // RC from the hole: seconds it takes at least
        digRadius: 85, // RC from the hole: he wraps around the closest enemy in this circle
        cooldown: 8, // RC: seconds before the next one
      },
      shed: {
        time: 1.3, // C: seconds he's fast
        speed: 1.45, // C: how much faster (times his walking speed)
        safe: 0.25, // C: seconds nothing can hit him
        size: 22, // C: size of the skin he leaves
        hp: 60, // C: its health
        life: 5, // C: seconds it stands
        cooldown: 9, // C: seconds before the next one
      },
    },
    dash: {
      distance: 200, // SPACE: how far the dash goes
      duration: 0.14, // SPACE: seconds the dash takes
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
    parryStop: 0.13, // seconds the game freezes on a parry (not online)
    parrySlowTime: 0.3, // then: seconds of slow motion (not online)
    parrySlowSpeed: 0.35, // how fast the game runs during it (1 = normal)
    comboWindow: 1.6, // seconds between hits before your combo counter starts again
    bloom: 0.45, // shader effects: how much bright colours glow (0 = off)
    ripple: 9, // shader effects: how far a ripple bends the picture (pixels, at its strongest)
    split: 4, // shader effects: how far the biggest hits pull the colours apart at the edges (pixels)
    particles: 1, // amount of spark particles (1 = normal, 0 = none, 2 = double)
  },
};

/** The shape of the tuning object. Code uses this type so typos are caught. */
export type Tuning = typeof TUNING;
