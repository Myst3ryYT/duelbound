# Duelbound

A top-down 1v1 (and 2v2 with friends) arena fighting game for keyboard and mouse, playable in the browser.
The full design spec is in [GAME_BRIEF.md](GAME_BRIEF.md).

Pixel art with a brutalist Y2K look, nine classes (Sheriff, Refractor, Builder, Conductor, Slugger, Fencer, Dealer, Shinobi, Shifter), a training yard, best-of-3 against
bots that trained themselves (Easy / Normal / Hard / Expert / Insane), a gauntlet with trophies, and online 1v1
by room code or link.

## Running the game

You need [Node.js](https://nodejs.org) installed (any recent version).

1. Open a terminal in this folder.
2. The first time only, run `npm install`
3. Run `npm run dev`
4. Open the address it prints (normally http://localhost:5173) in your browser.

Leave `npm run dev` running while you play. Any file you save is picked up straight away.

Other commands:

- `npm run build` checks the code and builds the finished site into `dist/`
- `npm run typecheck` only checks the code for mistakes
- `npm run bots:ladder` plays bots against each other and prints win rates (difficulties, and class against class)
- `npm run bots:train` trains the bots some more (see [The bots](#round-rules-and-the-bots))

## Playing online

Click **Friendly match**. Your room is open straight away. Nobody around? **Add bot**, then click the button under it to
choose how good it is and who it plays. In a 2v2 every bot has its own settings.

1. **Friends:** click your player icon (top right). Add someone by their account name; once they say yes you see each other online. Click **Invite** and they get a pop-up wherever they are in the game.
2. **No account:** send the link or the 5-letter code. They open the link, or type the code under *Got a code?*.
3. **Rules:** the host can change them, also between matches: rounds, time, health, damage, cooldowns, walking, dash, kick, and which abilities are allowed. There are ready-made mixes ("One fewer" takes one ability away from everybody). Changing them un-readies both players.
4. Both pick a class and click **Ready up**.

**2v2:** click *2v2* on the same screen. Up to three friends join with the same code (or an invite); anyone can move to a free seat, and the host can fill empty ones with bots and mix the teams. There is no friendly fire, and a round ends when both of a team are down. Everyone is connected to the host, so it runs best when the one with the best connection hosts. If someone drops out they have a few seconds to come back, then a bot plays on for them.

The rules are listed in `src/config/rules.ts`. They are ordinary numbers from `tuning.ts` (the `rules:`, `allow:`, `match:` and `player:` groups). Ranked always uses the normal ones.

Good to know:

- Matches go through our server (`server/room.ts` for friendly rooms), so players never see each other's internet address. It only passes the messages on. That costs a little delay, and some of the free hosting: Cloudflare counts every 20 messages as one request, 100,000 requests a day are free, and a 1v1 sends about 60 messages a second. So all matches together get about 9 hours a day (2v2 uses it up faster). Past that, the server stops until midnight UTC.
- With *Settings > Hide my address* switched off on both sides, the two computers talk directly instead (a free public service introduces them). If a strict network blocks that, it goes through the server after all.
- **Rollback netcode:** both computers run the whole game and only send each other their key presses. Your own moves answer within 17 to 50 ms (depending on the ping), on both sides. While the other player's newest presses are still on their way, the game guesses them ("still doing the same"); if that was wrong, it goes back and replays the last few moments with the real ones, and slides everything over so you hardly see it. Code: `src/net/rollback.ts` and `src/game/OnlineSession.ts`.
- Both computers must work out exactly the same thing, so `src/sim/` may not use `Math.random`, the clock, or `Math.sin` and friends (use `DMath` from `src/sim/dmath.ts`). The two games compare checksums twice a second.
- `npm run net:test` plays bot matches over pretend bad connections and checks that both sides end up the same. Run it after changing the rules or the netcode.
- `npm run sim:test` lets every pair of fighters mash random buttons and looks for things that should never happen. Run it after changing a fighter or the rules.
- Press **Enter** to chat. There's a mute button.
- Short hiccups don't matter. If the connection really drops, the game reconnects by itself and carries on where it was; after 12 seconds the other player wins.
- **Testing alone:** open the game in two separate browser *windows* side by side (a tab you aren't looking at keeps running, but stops drawing). Host in one, join with the code in the other.
- **Testing a bad connection:** open the dev panel (`) in one window. The **Network test** section at the top adds fake latency (0 to 200 ms), jitter and packet loss to that window, and can show a **network overlay** (ping, corrections, data use) during online matches.

## Ranked and accounts

- **Account:** a name and a password, no email. (So a forgotten password can't be reset.) Points and gauntlet wins are kept with it. Friend matches, bots and training work without one.
- **Ranked:** click **Find a duel**. It looks for someone close by with about as much skill, and gets less picky the longer you wait. You can fight bots or do anything else meanwhile.
- **Duel Points (DP) and skill:** DP are what everyone sees; a hidden skill number decides who you meet. A win gives about 22 DP and a loss costs about 16, more or less depending on who you played, and your DP move faster until they fit your skill. Win streaks pay a little extra. A loss can't push you out of your rank unless you're already at its very bottom. All ranks and formulas: `src/config/ranks.ts`.
- **Placements:** the first 5 matches of a season count double when you win and cost nothing when you lose.
- **The cards:** before round one both players' cards meet in the middle, with their records and what the match is worth (`src/render/intro.ts`; how long: `intro` in the `match` numbers).
- **Three fighters:** every round of a ranked match both players pick a new fighter, and nobody can play the same one twice. (`newFighters` in the `match` numbers, `src/ui/roundPick.ts`.)
- **Seasons:** it's Season 0 until the owner starts Season 1 in the admin panel. Then everyone gets coins for their rank and moves part of the way back down. Every rank also has cosmetics that can't be bought (items with a `rank` in `cosmetics.ts`); those stay yours.
- **Leaving** in the middle of a fight is a loss, 10 more DP, and a lock on ranked that gets longer every time (2 minutes up to an hour). If your connection drops you have 12 seconds to come back (it tries by itself).
- **Fair play:** both computers run the whole match and compare it twice a second. The server only gives points if both report the same result, or if the loser goes silent. If they disagree, nobody gets any, and someone it keeps happening to starts taking the losses. Playing the same person again and again is fine; the admin panel only points it out.
- **Your account:** the player icon, then *Account*: change the password or delete everything.

## Safety and the law

- Passwords are stored salted and hashed. The server decides everything that counts (points, coins, purchases) and limits how often anyone can try things. Messages from the other player are checked before the game uses them (`src/net/trust.ts`).
- Direct connections would show players each other's internet address, so they're off unless someone switches off *Settings > Hide my address*.
- `public/_headers` tells browsers to run only our own scripts. **Adding ads or another outside service means adding its address there.**
- `public/privacy.html`, `public/terms.html` and `public/licences.txt` are linked from the settings and the sign-up form. Keep the privacy page true: if the game starts storing or sharing something new, write it there.

The server is one small Cloudflare Worker with a database (`server/`, set up by `wrangler.jsonc`); it's deployed together with the website and fits in the free plan.
To run it on your own computer: `npm run build` once, then `npm run server` next to `npm run dev`. `npm run server:test` tries everything out with made-up players, on a server and database of its own. Local accounts are separate from the real ones.

## Coins, achievements, shop, admins

- **Coins:** `src/config/coins.ts` has every way to earn them: a daily gift (a random amount), ranked wins, reaching a new division, gauntlet trophies, all the stars on a trophy, and achievements. Friendly matches, bot matches and single gauntlet fights pay nothing. The server pays them and sends the reason along, so every notice says what it was for. There's no real money anywhere.
- **Achievements:** the list is `src/config/achievements.ts`. Each watches one number and is done when it reaches its goal. The numbers are counted in `src/game/feats.ts` (ranked, bots and gauntlet only); an ability reports its special moment with `emitFeat()`.
- **Shop and locker:** about 195 cosmetics in ten kinds, in two halves. Character: paint, trails, auras, pets, entrances, knock-outs, victories. Card: backgrounds, frames, titles, and the fighter on it. The shop has two of every kind plus two random deals, and changes at 6 AM and 6 PM US Central time (`shopOn` in `cosmetics.ts`); the locker is where you wear them. The card (`src/render/card.ts`) is also the profile picture. They only change looks. Items and prices: `src/config/cosmetics.ts`; the effects behind them: `src/render/fx/` (add an effect there, then name it in an item's `fx`). The server keeps the coins and checks every purchase.
- **Admins:** the account named **GARDNN** (`OWNER` in `server/hub.ts`) is the owner. It sees *Admin panel* and *Test lab* on the main menu. The panel has four tabs. *Players*: coins, ranked points, ranked breaks, a fresh start in ranked, bans. *Ranked*: the matches of the last 30 days (each can be taken back), things worth a look, and starting the next season (owner only). *Reports*: reports, bugs and crashes (kept for 90 days). *Tools*: a message to everyone online, and a log of everything admins did. Only the owner can make other people admins.
- **Test lab:** the match rules plus *Every number* (the dev panel), against the dummy, a bot or a friend. Nothing you change there touches ranked or the gauntlet.

**Ads, later:** the one natural break is after a match, when someone leaves the results screen. That spot is `src/platform/breaks.ts`; nothing else would need to change.

## The gauntlet

Beat every fighter on every difficulty: 30 fights, in any order, playing whoever you like. Beating everyone on a
difficulty wins its trophy. Win a fight without losing a round and it gets a star; a trophy with all its stars gets one too.
Your wins are saved in this browser, and with your account if you're logged in. (Trophies from the first version of the
gauntlet, one per class you played, were turned into wins.)
The code is in `src/game/gauntlet.ts`, its screen in `src/ui/gauntletScreen.ts`.

## Controls

| Key | Does |
| --- | --- |
| W A S D | move |
| Mouse | aim (the crosshair) |
| Tab | training: switch class |
| R | training: put the dummy back and refill its HP |
| G | training: make the dummy shoot at you (on / off) |
| F | kick, and fake your own heavy moves (every class, see below) |
| T | training: switch ability cooldowns on / off |
| ` (the key left of 1) | open the dev panel |
| Esc | pause menu (your moves, start over, settings, leave). In the menus it goes back. Online games keep running while it's open. |

**The kick** (F) is the one answer to everything that isn't a shot:
- Kick someone who is winding up a heavy move: it's off, and they're stunned.
- A heavy attack that lands just after you kick does nothing to you, and whoever did it up close is stunned.
- Anything big that's flying at you goes back where you aim, harder every time. Whatever stands around becomes yours and flies.
- Otherwise it shoves people away.

Touch anything with it (a player, a thing, a wall or pillar) and it's back in about half a second, sooner if it stopped something.
Only kicking air costs 3 seconds. The ring around everybody's feet is their kick: empty = they have none, and it fills up again like a clock. Shots, ropes, chains and trains can't be
stopped: dodge them. Code: `src/sim/kick.ts`; which moves are heavy: `src/sim/heavy.ts`.

**Wind-ups and fakes.** Heavy moves take about 0.4 seconds to wind up. You see it on the fighter (no markers): they draw back,
and the weapon glints once when it's ready. Press F during your own to call it off.

**Walls.** Shoved into one fast enough (`player.slam.bounceSpeed`), people bounce off it with half their speed. Thrown into one by the Shinobi it hurts and stuns instead. Code: `checkSlam` in `src/sim/status.ts`.

**Two stuns.** *Small* (0.35 s): you hit nobody with a heavy move (the hammer is let off), or took six shuriken in a row. White lines over the head, a hollow
bonk, a white flicker around your screen. *Big* (about 1 s): kicked out of a heavy move, thrown into a wall, tied up, wrapped by the Cobra,
hit by a tumbleweed. Yellow stars, a thud and ringing ears, yellow teeth around your screen. Code: `stun` in `src/sim/status.ts`,
`whiff` in `src/sim/heavy.ts`, and the look in `src/render/stun.ts`.

**Pace.** One number, `world.pace` in `src/config/tuning.ts` (0.85), slows down the whole fight: walking, shots, dashes, cooldowns, stuns.
So the seconds and speeds in that file are at pace 1. The wind-ups were shortened to make up for it, and the round clock doesn't change.

**The overlay.** Health (of people and things), the rings around the feet with the time left of a stun, and the ammo and charges around the crosshair are smooth lines on purpose, not pixel art: `src/render/tech.ts`.

**Dashes.** Everyone's Space dash is back after 0.8 seconds. It's a short burst and then a slide; you can attack while you slide.
An ability that comes back pops up over your head with a sound.

**Crates and barrels** come up out of the floor, two at a time and mirrored. They belong to nobody until someone sends them flying.
Code: `src/sim/props.ts`.

**Sheriff**

| Key | Does |
| --- | --- |
| Left click | Revolver: one shot per click (click as fast as you can), 6 shots then it reloads by itself. The same damage at every distance, more on stunned targets. |
| Right click | Lasso: catches the enemy and drags them to you (flies through tumbleweeds) |
| C | Bramble: throws a tumbleweed that stops and stuns the enemy who touches it (not you), and is used up. Shoot it to knock it around. 2 stored uses. |
| V | Horse: charges off in the direction you were facing for 3 seconds (can't steer), bounces off walls, smashes structures, tramples the enemy. The horse has its own 180 HP that takes hits first, but a stun, a rope or chain, or one really heavy hit knocks him off. While riding, left click fires a burst of 6 bullets, and nothing else works: no lasso, bramble, roll or kick. |
| Space | Roll in the direction you're walking, briefly invincible |

**Refractor**

| Key | Does |
| --- | --- |
| Left click | Mind Shotgun: 4 pellets. Pellets that bounce off your own mirror double (up to twice: 4 → 8 → 16). |
| Right click | Mind Ray: hold for a strong beam (bounces off mirrors). Uses the purple bar by the crosshair, which refills slowly. |
| C | Mirror: press C, then hold left click where the mirror starts, drag, and release where it ends. Then you're straight back to shooting. C again or right click cancels. (2 stored uses, shown as diamonds above the crosshair). Mirrors break after 8 seconds. |
| V | Phase: your own mirrors turn see-through for 3 seconds, and every shot flies straight through them (theirs too). V again makes them solid early. An enemy Refractor's mirrors aren't affected. |
| Space | Dash in the direction you're walking |

**Builder**

| Key | Does |
| --- | --- |
| Left click | Nail Gun: hold to spray fast, weak nails. 30 nails, then it reloads by itself. Nails barely push tumbleweeds and furniture. |
| Right click | Sledge Hammer: **hold** to raise it (0.25 s, you walk slower), **let go** to swing. Letting go too early does nothing. The floor shows what it will hit. Hurts the enemy and knocks them back, wrecks enemy structures, smashes your own brick walls into a volley of bricks (they fly straight out of the wall on the crosshair's side, slowing to a stop), and flings your own furniture. Missing everything leaves you open for a moment. |
| C | Brick wall: placed like a mirror (press C, then drag with left click). Lots of health, blocks everyone's shots (yours too). 2 stored uses. |
| V | Construction: hold V to see where it goes, let go to build a random piece of furniture in front of you (2 stored uses, 2 standing at once, they fall apart after 10 s). It's heavy, movable cover: players can shove it, shots nudge it, it blocks everyone's shots until it's broken. Hit it with the hammer to fling it: 100 damage, as long as it's still flying fast. Once it slows down it does nothing. |
| Space | Dash in the direction you're walking |

**Conductor**

| Key | Does |
| --- | --- |
| Left click | Hot Coal: hold to shovel coal at them. Coal that touches one of your own tracks catches fire: bigger, faster, 1.5x damage. |
| Right click | Tie Down: throw a chain. Whoever it catches is yanked onto your track and tied to the rails for a moment. No track: tied up on the spot, for a shorter time. |
| C | Lay Track: rails from wall to wall. Tap C: through you and the crosshair. Or hold C, drag the mouse and let go: exactly along the line you drew (the train runs the way you dragged). You see a preview while holding. You walk faster on them. One track at a time: a new one replaces it. |
| V | All Aboard!: a train runs down your track. The rails flash for a split second first. Huge damage, knocks them off the rails, smashes structures, blocks enemy shots. Never hurts you. |
| Space | Dash in the direction you're walking. Across your own track it sets him on fire: he walks and shovels faster until his next dash blows it out (`fire.ts`). |

The idea: lay a track, chain them to it, call the train.

**Fencer**

| Key | Does |
| --- | --- |
| Left click | Cut: a quick slash. If the blade doesn't reach them, its edge flies on for less damage. |
| Right click | Lunge: hold to charge, let go to shoot forward. Nothing can hit him on the way. Hit: he springs back to where he was. Miss: a small stun. Left click while charging: a feint. It looks like the real thing, but he only hops forward and is still charged. |
| C | Sidestep: a hop to the side, untouchable. If it dodged something, the next lunge is fully charged. During a dash or right after it: a flash step, very fast and far the way he's walking, untouchable. |
| V | Dagger: while it's stuck in them, the lunge goes straight at them from any distance, hurts more and sends them flying. |
| Space | Dash in the direction you're walking |

The idea: stick the dagger in them, run them through, and be back before they turn around.

**Dealer**

| Key | Does |
| --- | --- |
| Left click | Ace: hold to keep throwing. Every ace that hits stays stuck in them; the ones that miss stay on the floor. |
| Right click | Deal: four aces in a quick burst. |
| C | Reshuffle: every ace on the floor flies back to him, through anyone in between. |
| V | Hole Card: a face-down card. Whoever steps on it is held there with two aces in them. Hold to aim. |
| Space | Dash in the direction you're walking |

The idea: five aces in someone are a flush, and a flush blows up.

**Shinobi**

| Key | Does |
| --- | --- |
| Left click | Shuriken: hold to keep throwing three at once in a quick burst. They stay stuck in whoever they hit; six in a row without a miss are a small stun. |
| Right click | Kusarigama: a sickle on a chain, once around him. Whoever it catches is swung back the other way and thrown at his crosshair. If they hit a wall, a structure or furniture, that hurts and stuns them for a second. |
| C | Smoke: he's gone, untouchable, and steps out of a second cloud at the crosshair a moment later. |
| V | Blade: for two seconds everything thrown at him flies back towards his crosshair, a little scattered. Ropes and chains are cut. Beams, trains and melee get through. |
| Space | Dash in the direction you're walking |

The idea: smoke in, hook them, throw them into a wall, and fill them with shuriken.

**Shifter** (three animals, always in the same order: Panda, Gorilla, Cobra. Each keeps its own cooldowns)

| Key | Panda | Gorilla | Cobra |
| --- | --- | --- | --- |
| Left click | Blowdart: hold to keep blowing | Swing: big fists, hold to keep going | Bite: short, but the venom keeps hurting |
| Right click | Roll: bowls people over, bounces off walls. Smooth turns and hits speed it up, sharp turns slow it down | Thunder Clap: hold, then let go. A shockwave that shoves people and wrecks what they built | Coil: springs at the crosshair and holds whoever it hits. At the Gorilla's hole: dives in and comes up at the crosshair |
| C | Bamboo: cover to hide behind | Leap: jumps to the crosshair and leaves a hole there | Shed Skin: slips out of everything on him and runs. The skin stops shots |

| Key | Does |
| --- | --- |
| V | Swap: on to the next animal |
| Space | Dash in the direction you're walking |

The idea: every animal sets up the next. Swap in the middle of a roll and the Gorilla keeps the speed, and leaps up to twice as far. The hole his leap leaves takes the Cobra under the floor to someone far away. The Cobra's venom bursts when the Panda rolls into them: more damage, and a lot more speed. Bamboo is food when he rolls through it, and a spray of spears when he claps at it.
Eating bamboo is the only thing that heals him.

**Frog** (parked: hidden from the menus, set `hidden` to false in `frog/index.ts` to bring him back; the green bar by the crosshair is his slime pool; it refills after a short rest)

| Key | Does |
| --- | --- |
| Left click | Tongue: a whip towards the crosshair. Damage, no knockback: the target is stuck (slowed) for a moment. |
| Right click | Belch: hold to charge, let go to fire. Longer = faster and harder, but uses more slime. |
| C | Acid Goop on / off: fast gliding that leaves a slime trail. Uses slime while on. In your own slime you walk faster. An enemy that touches slime is **marked** for 3 s: slowed, burning, and your tongue and belch hit it for 1.5x. The longer it stands in slime the worse the slow and acid get. |
| V | Swallow: opens your mouth for 0.8 s and eats enemy shots and objects (brambles, furniture, not walls or beams) in front of you. Press V again to spit them back as one glob (1.5x the damage, capped). |
| Space | Hop the way you're moving (crosshair if standing still), over structures, objects and slime, and nothing can hit you in the air. Costs a little slime. In goop mode, landing splashes a big puddle. |

Anything that belongs to your **opponent** (shots, walls, mirrors, furniture, beams, rails) has a **red outline**.
In any placing mode (crystals, mirrors, walls) the crosshair turns into green corner brackets.
While your opponent is aiming something they're about to build, you see it as a blinking red outline. Everything built
takes a moment to go up (`build.time` in tuning.ts), and does nothing special until it's finished.

---

## Where to change things (no programming needed)

All the files you would normally touch are in **`src/config/`**. Save the file
while the game is running and the change shows up immediately.

### Numbers: damage, speed, cooldowns, HP, ranges, durations

**File: `src/config/tuning.ts`**

Every number in the game is here, grouped by topic, with a comment on each
line saying what it does. Change the number, save, done.

Keep the layout the same: one value per line, like `moveSpeed: 420, // ...`.

**Or tweak them while playing:** press ` to open the **dev panel**. Every number
has a slider and a box, tucked into folders (click a folder to open it, e.g. builder > hammer) so you don't have to scroll. The search box finds a value by name. Changes apply instantly. Values you changed turn yellow.

- **Save to tuning.ts** writes the current values into the file for you (only works with `npm run dev`).
- **Revert to file** throws away slider changes.
- **Damage dummy / Damage me / Heal all** are test buttons.

### Round rules and the bots

Also in `src/config/tuning.ts`: the `match:` group (countdown, round clock, rounds to win) and the
`bot:` group, with one block per difficulty: `easy:`, `normal:`, `hard:`, `expert:`, `insane:`.

A bot is two things working together:

- **Hand-written skills** (`src/sim/bot.ts`): aiming ahead of you, dodging, walking around walls, and each class's
  combos (bramble + lasso, build + hammer, mirror bank shots, track + chain + train, keeping the rally going...) and kicks. The brain is in
  `src/sim/bot.ts`, how it plays each class in `src/sim/bot/plays.ts`.
- **A small neural network per class** (`src/sim/botNet.ts`, weights in `src/sim/botWeights.ts`) that decides *when*:
  where to stand, when to rush in, which abilities to save. It learned by playing hundreds of thousands of rounds
  against the plain bots and against itself.

The difficulties share the same brain, plus `brain` = how much it listens to the network (0 on Easy, 1 on Expert and Insane).
And they all have human hands, never perfect ones:

- their eyes are a moment behind (`aimDelay`), and their crosshair lags, overshoots and wobbles (`handSpeed`, `aimJitter`)
- ricochets take time to line up (`bankTime`) and are a few degrees off (`bankError`); a shot that bounces has to be noticed all over again
- they shoot in bursts and use the breaks to set things up (`restTime`), and a big hit can rattle them (`nerves`)
- they press movement keys in 8 directions, and sometimes dodge the wrong way

**After a big balance change, train them again:** `npm run bots:train` (8 minutes by default; `npm run bots:train -- 20` for 20). Add class names to train only those (`npm run bots:train -- 8 builder`).
It carries on from the current weights and prints how each class does against the plain bot. Then `npm run bots:ladder` to check.

### Keys

**File: `src/config/keybinds.ts`** (the normal keys; players can change theirs in Settings)

Each action lists the key(s) for it. Key names are explained at the top of the file
(for example `KeyC`, `Space`, `Mouse0` for left click).

### Art

**File: `src/config/assets.ts`** lists every picture and its file name in **`public/art/`**. Replace a PNG there and
it shows up in the game (refresh the page).

Everything is drawn at **3 world units per pixel**, so pixels are always the same size (no mixels). The arena is 360 x 360
pixels, characters stand about 21 x 27. A character sheet has three rows (seen from the side, the front and the back) of 42
frames of 45 x 41: standing, walking, running, dashing, kicking, winding up, swinging, being hurt... Which column is what,
and where the hands are in it, is in `src/config/poses.ts` (written by the art script). Held weapons point **right**. The game adds the outlines itself. Ability icons are 24 x 24, white on nothing.

The art is made by a script: `python tools/art/make_art.py` (needs Python with Pillow and numpy); the characters are in
`tools/art/characters.py` and `animals.py`, and the poses they all share in `tools/art/rig.py`. How they stand and walk is hand-made pixels:
`tools/art/standing/<name>.png`, nine frames of 21 x 27 (front, side, back: one standing and two steps each). **It overwrites its PNGs**, so once you've redrawn one by hand, delete its line from the
script. The first hand-drawn Sheriff is kept in `tools/art/sheriff_original_16x20.png`. The two fonts (normal and wide) come from `tools/art/make_font.py`.

### Sounds and music

Sounds are made on the spot from the recipes in `src/audio/sfx.ts`. To use a recording instead, put a `.wav` with the name
listed in `src/config/assets.ts` into **`public/sfx/`**. The music is written out as notes in `src/audio/music.ts`.
Volumes are in the settings (also from the pause menu).

### Juice

Screen shake, hit-stop, slow motion, flashes, particles: the numbers are the `visuals:` group in `tuning.ts`, the code is
`src/render/juice.ts`. None of it changes the rules. Online, the game never freezes or slows down.

**Shader effects** (`src/render/post.ts`): bright colours glow a little, the heaviest hits send a ripple through the arena and pull the colours apart for a moment. How strong: `bloom`, `ripple` and `split` in the `visuals` numbers (0 = off). Players can switch them off with *Settings > Glow and ripples*, and the shaking slider turns down the ripples.

### Abilities and classes

The numbers for every ability are in `src/config/tuning.ts` (look for the `sheriff:`, `refractor:`, `builder:` `conductor:`, `slugger:`, `fencer:`, `dealer:`, `shinobi:` and `shifter:` groups; the kick is `kick:`).

How an ability *behaves* is in `src/sim/classes/<class>/`, one file per ability, for example
`src/sim/classes/slugger/bat.ts`. Each file starts with a short description. The class's
`index.ts` says which ability goes on which key slot.

To add a class (checklist):

1. Copy a class folder in `src/sim/classes/` (the `sheriff` one is the simplest), rename it, and write one file per ability.
   Shared building blocks are in `src/sim/classes/shared/` (dash, drag-placed walls).
2. In the class's `index.ts` set `id`, `name`, `sprite`, `ratings` (the 1-5 stars on the character select), and which ability goes on which key.
3. Add its id to `src/config/classIds.ts` and the class to `CLASSES` in `src/sim/classes/registry.ts` (use `hidden: true` to keep it out of the menus).
4. Add its numbers as a new group in `src/config/tuning.ts` (comment every line; the dev panel builds itself from this file).
5. Add its art and sounds to `src/config/assets.ts`, and its menu text to `src/ui/classInfo.ts`.
   Characters with a sprite sheet are listed in `SHEETS` (see the comment there).
6. Teach the bot to use it (a `play...` function in `src/sim/bot/plays.ts`), add it to `CLASSES` in `src/sim/botNet.ts` and `tools/bots/arena.ts`, and retrain. Run the headless tests in your scratch folder or `npm run build` (typechecks everything).

Things every class gets for free: the kick (F), hitstun, knockback (`src/sim/status.ts`), and some shared fighter variables:
`vars.absorbHp` (a health pool that takes damage first, like the Sheriff's horse), `vars.airT` (airborne: passes over
structures, objects and ground zones, like the Frog's hop) and `vars.speedMult` (walking speed, set each tick by ground zones).
A class can also have ground zones (`ClassDef.zones`, see `src/sim/zones.ts`) and a per-tick hook (`ClassDef.tick`) for
its own resource, like the Frog's slime.

### Menus

Every screen has its own file in `src/ui/`: `menus.ts` (main menu), `characterSelect.ts` (room for 20 fighters), `friendlyScreen.ts`,
`friendsPanel.ts` (the player icon), `rankedScreens.ts` (ranked, account), `rulesScreen.ts`, `shopScreen.ts` (shop and locker; the moving pictures are `stage.ts`), `settingsScreen.ts`, `helpScreen.ts`, `newsScreen.ts` (its text: `src/config/news.ts`, add an entry on top when you change something players notice), `reportBox.ts`, `adminScreen.ts`. The tutorial is `src/game/TutorialSession.ts` with `lessonBox.ts`. The animated logo is `logo.ts`; the little squares when you click are `menuFx.ts`, the rank emblems `src/render/emblem.ts`. The gauntlet's screen is `src/ui/gauntletScreen.ts`. The pause menu is `src/ui/pauseMenu.ts` and the
end-of-match screen is `src/ui/matchOverMenu.ts`. Their look is in `src/styles/`.

### Online settings

The `net:` group in `src/config/tuning.ts`: how often the host sends updates, how far behind
the guest draws, and how long to wait for a dropped player.

---

## How the code is organised (for programmers)

| Folder | What's in it |
| --- | --- |
| `src/config/` | Tuning numbers, keybinds, asset list. The things you tweak. |
| `src/sim/` | The game rules. No drawing, sound or browser code (checked by `npm run typecheck`), so it can run without a window: for training bots, testing the netcode, or on a server. |
| `src/input/` | Turns keyboard and mouse into a `PlayerInput` each tick. A controller would be another input source. |
| `src/render/` | Draws the world: `Renderer.ts` decides what comes when, `fighters.ts` draws the fighters (`animation.ts` picks their frame), `things.ts` everything else, `crosshair.ts` the crosshair. Also the HUD (`hud.ts`), effects (`juice.ts`), shader effects (`post.ts`), cosmetics (`fx/`), trains (`railway.ts`) and the menu background (`backdrop.ts`). |
| `src/audio/` | Sound effects and music. |
| `src/ui/` | HTML menus and the dev panel. |
| `src/game/` | Glue: runs a session (input → simulation → visuals/sound). |
| `src/platform/` | Browser-only services: saved settings, room links, PeerJS connections, crash reports, checking for a newer version. Swap these for a desktop build. |
| `src/net/` | Rollback netcode and the online messages. |
| `server/` | Accounts, matchmaking and Duel Points (runs at Cloudflare). |
| `src/dev/`, `tools/` | Dev-panel helpers, the dev-server hook that saves `tuning.ts`, the art scripts (`tools/art/`) and bot training (`tools/bots/`). |

The simulation runs at a fixed 60 ticks per second, independent of the screen's frame rate.

## The desktop client

`client/` is a small Electron app: the live site, full screen, in its own window (Chromium, so it runs the same for everyone).
It always shows the newest version of the game; a new installer is only needed when `client/` itself changes.

- `cd client`, `npm install`, then `npm start` to try it, or `npm run build` to make `client/dist/Duelbound-Setup.exe`.
- Behind the loading screen it draws every fighter's effects once (`src/game/warmup.ts`), so the first fight doesn't stutter.
- It isn't signed (that takes a paid certificate), so Windows warns the first time: *More info > Run anyway*.
