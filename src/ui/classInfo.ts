/**
 * What the menus and HUD say about each class: a tagline, a theme colour, and one line per ability.
 * (Names, icons and star ratings live with the class itself in src/sim/classes/.)
 */
import type { ActionName } from '../sim/types.ts';

export interface ClassInfo {
  tagline: string;
  color: string; // theme colour
  combo: string; // the signature move, shown on character select
  moves: Record<ActionName, string>;
  forms?: Pick<Record<ActionName, string>, 'primary' | 'secondary' | 'ability1'>[]; // the Shifter: these three, for each animal
}

export const CLASS_INFO: Record<string, ClassInfo> = {
  sheriff: {
    tagline: 'Fast hands, faster horse.',
    color: '#ff8a00',
    combo: 'Roll a tumbleweed at them, lasso them through it, unload.',
    moves: {
      primary: 'One shot per click, six shots, then a reload. Every bullet hits just as hard, near or far.',
      secondary: 'Catch them and drag them all the way to you.',
      ability1: 'A tumbleweed that stuns whoever it touches. Shoot it to steer it.',
      ability2: 'Charge in a straight line, trample them, fire in bursts.',
      mobility: 'A long dodge. Nothing can hit you at the start of it.',
    },
  },
  refractor: {
    tagline: 'Every angle is a good angle.',
    color: '#a34dff',
    combo: 'Place a mirror, make it vanish, and bank your shotgun off it. Every bounce doubles it.',
    moves: {
      primary: 'Four pellets. Each one splits in two off your mirrors.',
      secondary: 'Hold for a beam that bounces off mirrors. Runs on a pool.',
      ability1: 'Click and drag to place a mirror. You can have two.',
      ability2: 'Your mirrors slowly fade until only you know where they are.',
      mobility: 'A quick dash the way you are walking.',
    },
  },
  builder: {
    tagline: 'If it stands, it can be thrown.',
    color: '#ffd000',
    combo: 'Build a couch. Hit the couch with a hammer. Repeat.',
    moves: {
      primary: 'Hold to spray thirty nails, then reload.',
      secondary: 'Hold to wind up, let go to swing. Flings furniture and smashes walls into bricks.',
      ability1: 'Click and drag to build a brick wall.',
      ability2: 'Build a random piece of furniture as cover, or as ammo. Hold to aim it. You can store two.',
      mobility: 'A quick dash the way you are walking.',
    },
  },
  conductor: {
    tagline: 'Please mind the gap.',
    color: '#3d6bff',
    combo: 'Lay track, chain them to it, and call the train.',
    moves: {
      primary: 'Hold to shovel hot coal. It catches fire crossing your tracks.',
      secondary: 'Throw a chain. Whoever it catches is yanked onto your track and tied there.',
      ability1: 'Tap: rails through you and your crosshair. Hold and drag: rails exactly where you draw them.',
      ability2: 'A train runs down your track.',
      mobility: 'A quick dash the way you are walking.',
    },
  },
  slugger: {
    tagline: 'Three strikes. You are out.',
    color: '#e0203c',
    combo: 'Keep the rally going. Every time you hit the ball it flies faster, and faster hurts more.',
    moves: {
      primary: 'Tap: swing. Smash the ball at your crosshair. Hold, then let go: throw the bat. It comes back.',
      secondary: 'A fresh, slow ball lands in front of you, ready to hit.',
      ability1: 'Catch everything thrown at you for three seconds, then throw 80% of it back in one go.',
      ability2: 'A fresh ball in your hand. Left or right click: a pitch that curves around that side to your crosshair.',
      mobility: 'A quick dash the way you are walking.',
    },
  },
  mage: {
    tagline: 'She is already behind you.',
    color: '#16c7c0',
    combo: 'Banish them to a crystal, then light the lines. Every line crosses at the crystals.',
    moves: {
      primary: 'Hold to fire. Each of your crystals fires a shard at your crosshair too.',
      secondary: 'Burning lines light up between you and all your crystals. They move when you move.',
      ability1: 'Place a crystal. Hold to aim it. You can have three, and the enemy can break them.',
      ability2: 'A heavy charm. Whoever it hits is sent to the crystal nearest your crosshair, dazed.',
      mobility: 'Point at one of your crystals to shoot across the arena to it. Otherwise, a quick dash.',
    },
  },
  fencer: {
    tagline: 'One touch is plenty.',
    color: '#2fbf5b',
    combo: 'Stick the dagger in them, charge, and feint. They dash. Now lunge for real, and watch them fly.',
    moves: {
      primary: 'A quick slash. Out of reach? The edge of it flies on, for less damage.',
      secondary: 'Hold to charge, let go to shoot forward, untouchable. Miss and you are dizzy. Left click while charging: a feint, to bait out their dash.',
      ability1: 'Hop to the side. Nothing can hit you. Dodge something with it and your next lunge is fully charged.',
      ability2: 'Throw a dagger. While it is stuck in them, your lunge finds them from any distance, hurts more and sends them flying.',
      mobility: 'A quick dash the way you are walking.',
    },
  },
  dealer: {
    tagline: 'Every card is an ace.',
    color: '#f4f1e8',
    combo: 'Every ace that hits stays stuck in them. Five make a flush, and the flush blows up.',
    moves: {
      primary: 'Hold to throw aces. The ones that miss stay on the floor.',
      secondary: 'Deal four aces in one quick burst.',
      ability1: 'Every ace on the floor flies back to you, through anyone in between.',
      ability2: 'A face-down card on the floor. Whoever steps on it is held there with two aces in them. Hold to aim it.',
      mobility: 'A quick dash the way you are walking.',
    },
  },
  shinobi: {
    tagline: 'Behind you. No, the other behind you.',
    color: '#c6f000',
    combo: 'Smoke in next to them, look at the open floor, and hook them. They fly off behind you with a face full of shuriken.',
    moves: {
      primary: 'Hold to throw three stars at once. Up close, they all hit.',
      secondary: 'Swing a sickle on a chain all the way around you. Whoever it catches is thrown out behind your back.',
      ability1: 'Vanish in smoke. Nothing can hit you. A moment later you step out at your crosshair.',
      ability2: 'Draw your sword for two seconds. Everything thrown at you flies back towards your crosshair, a little scattered.',
      mobility: 'A quick dash the way you are walking.',
    },
  },
  shifter: {
    tagline: 'Three animals. One bad mood.',
    color: '#ff7a5a',
    combo: 'Coil around them as the Cobra, swap to the Gorilla while they are stuck, and clap. Hurt? Swap to the Panda and roll it off.',
    moves: {
      primary: 'Hold to swing his arms, left and right. Hits everything in front of him.',
      secondary: 'Hold to raise his arms, let go to clap. The shockwave shoves people and wrecks everything they built.',
      ability1: 'Jump to your crosshair, nearly anywhere on the map. Nothing can hit you in the air, but they see where you land.',
      ability2: 'Press it, then pick an animal: left click for the Gorilla, right click for the Panda, C for the Cobra.',
      mobility: 'A quick dash the way you are walking.',
    },
    forms: [
      { primary: 'Hold to swing his arms, left and right. Hits everything in front of him.', secondary: 'Hold to raise his arms, let go to clap. The shockwave shoves people and wrecks everything they built.', ability1: 'Jump to your crosshair, nearly anywhere on the map. Nothing can hit you in the air, but they see where you land.' },
      { primary: 'Hold to blow darts through a bamboo pipe.', secondary: 'Curl up and roll. You heal, bowl people over and bounce off walls. Steer with the movement keys.', ability1: 'Plant bamboo as cover. Roll through it to eat it and heal, or clap at it as the Gorilla and it flies off as spears. Hold to aim.' },
      { primary: 'Hold to bite. The venom keeps hurting for a while.', secondary: 'Spring at your crosshair and wrap around whoever you hit. They stay stuck even when you swap.', ability1: 'Slip out of anything that is on you and slither off fast. Your old skin stays behind and stops shots.' },
    ],
  },
};

const PLAIN: ClassInfo = { tagline: '', color: '#d0cec6', combo: '', moves: { primary: '', secondary: '', ability1: '', ability2: '', mobility: '' } };

export function classInfo(id: string): ClassInfo {
  return CLASS_INFO[id] ?? PLAIN;
}
