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
      secondary: 'Catch them and drag them all the way to you. Goes right through a block.',
      ability1: 'A tumbleweed that stuns whoever it touches. Shoot it to steer it. Breaks a block.',
      ability2: 'Charge in a straight line, trample them, fire in bursts. Nothing else works up there, and a stun throws you off.',
      mobility: 'A long dodge. Nothing can hit you at the start of it.',
    },
  },
  refractor: {
    tagline: 'Every angle is a good angle.',
    color: '#a34dff',
    combo: 'Hide behind your mirror and shoot right through it. Then make it solid and bank your shotgun off it: every bounce doubles it.',
    moves: {
      primary: 'Four pellets. Each one splits in two off your mirrors.',
      secondary: 'Hold for a beam that bounces off mirrors. Runs on a pool. Melts a block.',
      ability1: 'Click and drag to place a mirror. You can have two.',
      ability2: 'Your mirrors turn see-through: every shot flies straight through them, theirs too. Press it again to make them solid.',
      mobility: 'A quick dash the way you are walking.',
    },
  },
  builder: {
    tagline: 'If it stands, it can be thrown.',
    color: '#ffd000',
    combo: 'Build a couch. Hit the couch with a hammer. Repeat.',
    moves: {
      primary: 'Hold to spray thirty nails, then reload.',
      secondary: 'Hold to wind up, let go to swing. Flings furniture and smashes walls into bricks. Both break a block.',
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
      secondary: 'Throw a chain. Whoever it catches is yanked onto your track and tied there. Goes right through a block.',
      ability1: 'Tap: rails through you and your crosshair. Hold and drag: rails exactly where you draw them.',
      ability2: 'A train runs down your track. Breaks a block.',
      mobility: 'A quick dash. Across your own track it sends sparks down the rails both ways: enemies on them are zapped and held.',
    },
  },
  slugger: {
    tagline: 'Three strikes. You are out.',
    color: '#e0203c',
    combo: 'Keep the rally going. Every time you hit the ball it flies faster, and faster hurts more.',
    moves: {
      primary: 'Tap: swing. Smash the ball at your crosshair. Hold, then let go: throw the bat. It comes back. The throw breaks a block.',
      secondary: 'A fresh, slow ball lands in front of you, ready to hit.',
      ability1: 'Catch everything thrown at you for three seconds, then throw 80% of it back in one go.',
      ability2: 'A fresh ball in your hand. Left or right click: a pitch that curves around that side to your crosshair.',
      mobility: 'A quick dash the way you are walking.',
    },
  },
  boxer: {
    tagline: 'He only needs one good one.',
    color: '#16c7c0',
    combo: 'Step in, ring up, and click like mad. Finish with a haymaker into the ropes.',
    moves: {
      primary: 'Hold to shoot a glove on a spring. It doesn\'t get far. Once someone is caught in your ring it\'s your fists instead: click as fast as you can.',
      secondary: 'Shoot forward and hit whoever is there. Nothing can touch you on the way. Press again to shoot back out.',
      ability1: 'Hold to wind up, let go to swing. The longer you hold, the further they fly. You can dash while you hold it. Breaks a block.',
      ability2: 'A boxing ring goes up around you. Enemies inside when the bell rings can only walk: no abilities, no dash, no kick. Nobody inside? It falls apart. The ropes hurt them, and throw you back in.',
      mobility: 'A quick dash the way you are walking.',
    },
  },
  fencer: {
    tagline: 'One touch is plenty.',
    color: '#2fbf5b',
    combo: 'Stick the dagger in them, charge, and feint. They dash. Now lunge for real, and watch them fly.',
    moves: {
      primary: 'A quick slash. Out of reach? The edge of it flies on, for less damage.',
      secondary: 'Hold to charge, let go to shoot forward, untouchable. Breaks a block. Miss and you are dizzy. Left click while charging: a feint, to bait out their dash.',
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
      ability2: 'A face-down card on the floor. Whoever steps on it is held there with two aces in them. A block doesn\'t help. Hold to aim it.',
      mobility: 'A quick dash the way you are walking.',
    },
  },
  shinobi: {
    tagline: 'Behind you. No, the other behind you.',
    color: '#c6f000',
    combo: 'Smoke in next to them, hook them, and point at a wall. They hit it, they are stunned, and here come the shuriken.',
    moves: {
      primary: 'Hold to throw three stars at once. Up close, they all hit.',
      secondary: 'Swing a sickle on a chain all the way around you. Whoever it catches is swung round and thrown at your crosshair. Even through a block. Hitting something hard hurts, and stuns them.',
      ability1: 'Vanish in smoke. Nothing can hit you. A moment later you step out at your crosshair.',
      ability2: 'Draw your sword for two seconds. Everything thrown at you flies back towards your crosshair, a little scattered.',
      mobility: 'A quick dash the way you are walking.',
    },
  },
  shifter: {
    tagline: 'Three animals. One bad mood.',
    color: '#ff7a5a',
    combo: 'Roll up some speed as the Panda, swap and hit them with all of it as the Gorilla. Leap, swap and dive into the hole as the Cobra. Then roll into them as the Panda: the venom bursts.',
    moves: {
      primary: 'Hold to blow darts through a bamboo pipe.',
      secondary: 'Curl up and roll, healing. Smooth turns and hitting people make you faster, sharp turns slow you down. Roll into someone with venom in them and it bursts. Swap while rolling and the Gorilla keeps the speed, and hits harder with it.',
      ability1: 'Plant bamboo as cover. Roll through it to eat it and heal, or clap at it as the Gorilla and it flies off as spears. Hold to aim.',
      ability2: 'On to the next animal: Panda, Gorilla, Cobra, and round again. Part of the health one of them loses comes back while you are the others.',
      mobility: 'A quick dash the way you are walking.',
    },
    forms: [
      { primary: 'Hold to blow darts through a bamboo pipe.', secondary: 'Curl up and roll, healing. Smooth turns and hitting people make you faster, sharp turns slow you down. Roll into someone with venom in them and it bursts. Swap while rolling and the Gorilla keeps the speed, and hits harder with it.', ability1: 'Plant bamboo as cover. Roll through it to eat it and heal, or clap at it as the Gorilla and it flies off as spears. Hold to aim.' },
      { primary: 'Hold to swing his arms, left and right. Hits everything in front of him.', secondary: 'Hold to raise his arms, let go to clap. The shockwave shoves people and wrecks everything they built. Breaks a block. It turns your bamboo into spears.', ability1: 'Jump to your crosshair, further out of a fast roll. Nothing can hit you in the air, but they see where you land. It leaves a hole for the Cobra.' },
      { primary: 'Hold to bite. The venom keeps hurting for a while.', secondary: 'Spring at your crosshair and wrap around whoever you hit. They stay stuck when you swap. At the Gorilla\'s hole you dive in instead, and come up under your crosshair, far away.', ability1: 'Slip out of anything that is on you and slither off fast. Your old skin stays behind and stops shots.' },
    ],
  },
};

const PLAIN: ClassInfo = { tagline: '', color: '#d0cec6', combo: '', moves: { primary: '', secondary: '', ability1: '', ability2: '', mobility: '' } };

export function classInfo(id: string): ClassInfo {
  return CLASS_INFO[id] ?? PLAIN;
}
