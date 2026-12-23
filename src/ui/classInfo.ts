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
}

export const CLASS_INFO: Record<string, ClassInfo> = {
  sheriff: {
    tagline: 'Fast hands, faster horse.',
    color: '#ff8a00',
    combo: 'Roll a tumbleweed at them, lasso them through it, unload.',
    moves: {
      primary: 'One shot per click, six shots, then a reload. Hits harder up close.',
      secondary: 'Catch them and drag them all the way to you.',
      ability1: 'A tumbleweed that stuns whoever it touches. Shoot it to steer it.',
      ability2: 'Charge in a straight line, trample them, fire in bursts.',
      mobility: 'A long dodge. Nothing can hit you at the start of it.',
    },
  },
  refractor: {
    tagline: 'Every angle is a good angle.',
    color: '#a34dff',
    combo: 'Bank your shotgun off your own mirrors: every bounce doubles it.',
    moves: {
      primary: 'Four pellets. Each one splits in two off your mirrors.',
      secondary: 'Hold for a beam that bounces off mirrors. Runs on a pool.',
      ability1: 'Click and drag to place a mirror. You can have three.',
      ability2: 'Shatter every mirror, hurting anyone standing near them.',
      mobility: 'A quick dash the way you are walking.',
    },
  },
  builder: {
    tagline: 'If it stands, it can be thrown.',
    color: '#ffd000',
    combo: 'Build a couch. Hit the couch with a hammer. Repeat.',
    moves: {
      primary: 'Hold to spray thirty nails, then reload.',
      secondary: 'A huge swing. Flings furniture and smashes walls into bricks.',
      ability1: 'Click and drag to build a brick wall.',
      ability2: 'Build a random piece of furniture as cover, or as ammo. Hold to aim it.',
      mobility: 'A quick dash the way you are walking.',
    },
  },
  conductor: {
    tagline: 'Please mind the gap.',
    color: '#3d6bff',
    combo: 'Lay track, call the train, then steam-blast them onto the rails.',
    moves: {
      primary: 'Hold to shovel hot coal. It catches fire crossing your tracks.',
      secondary: 'Blow them away, along with their shots and loose objects.',
      ability1: 'Tap: rails through you and your crosshair. Hold and drag: rails exactly where you draw them.',
      ability2: 'A train runs down the track nearest your crosshair.',
      mobility: 'Grind along a nearby track, or a short hop without one.',
    },
  },
  dj: {
    tagline: 'Everything here is a speaker problem.',
    color: '#ff3d9a',
    combo: 'Speakers either side of them, throw a rhythm, drop the bass, hit playback.',
    moves: {
      primary: 'Hold to throw records. Into your own speaker, they get blasted at the enemy, amped.',
      secondary: 'A beat later, a shockwave hits around you and every speaker you own.',
      ability1: 'Put a speaker down at the crosshair. Hold to aim it. You can have three.',
      ability2: 'Every speaker replays your last five throws, in the rhythm you threw them.',
      mobility: 'Swap places with the speaker nearest your crosshair, or dash if you have none.',
    },
  },
};

const PLAIN: ClassInfo = { tagline: '', color: '#d0cec6', combo: '', moves: { primary: '', secondary: '', ability1: '', ability2: '', mobility: '' } };

export function classInfo(id: string): ClassInfo {
  return CLASS_INFO[id] ?? PLAIN;
}
