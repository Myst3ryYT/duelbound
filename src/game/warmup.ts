/**
 * The desktop client, behind the loading screen: a few seconds of bots fighting that nobody sees or hears. The graphics
 * card prepares an effect the first time it's drawn (and the client keeps that on disk), so the first real fight
 * would stutter. The first start, and the first after an update, goes through every fighter; after that one quick fight will do.
 */
import type { Keybinds } from '../config/keybinds.ts';
import type { Tuning } from '../config/tuning.ts';
import type { InputSource } from '../input/InputSource.ts';
import type { Renderer } from '../render/Renderer.ts';
import type { GameEvent, PlayerInput, World } from '../sim/types.ts';
import { CLASS_IDS } from '../config/classIds.ts';
import { loadSetting, saveSetting } from '../platform/storage.ts';
import { BotBrain } from '../sim/bot.ts';
import { spawnProp } from '../sim/props.ts';
import { BotMatchSession } from './BotMatchSession.ts';

const FRAMES = 45; // drawn for each fight
const STEPS = 4; // ticks between two of them

class Rehearsal extends BotMatchSession {
  private brains = this.world.fighters.map((f, i) => new BotBrain(f.id, i + 1, 'insane'));
  protected gatherInputs(): Map<number, PlayerInput> {
    return new Map(this.world.fighters.map((f, i) => [f.id, this.brains[i].think(this.world, this.tuning)]));
  }
  protected playEvents(events: GameEvent[], world: World): void {
    for (const e of events) this.renderer.onEvent(e, world); // (no sounds)
  }
}

/** The next frame. (Or a moment, if the window isn't being drawn.) */
const frame = () => new Promise<void>((next) => {
  const t = setTimeout(next, 100);
  requestAnimationFrame(() => (clearTimeout(t), next()));
});

export async function warmUp(tuning: Tuning, keybinds: Keybinds, input: InputSource, renderer: Renderer): Promise<void> {
  const all = loadSetting('warmed', '') !== __BUILD__;
  const label = document.getElementById('loading');
  try {
    const fights = all ? CLASS_IDS.map((c, i) => [c, CLASS_IDS[(i + 1) % CLASS_IDS.length]]).filter((_, i) => i % 2 === 0) : [['builder', 'sheriff']];
    for (const [n, [a, b]] of fights.entries()) {
      if (label && all) label.textContent = `GETTING THE GRAPHICS READY ${Math.round((n / fights.length) * 100)}%`;
      const s = new Rehearsal(tuning, keybinds, input, renderer, a, b, 'insane');
      s.world.match!.phase = 'fight';
      s.world.match!.phaseT = 0;
      spawnProp(s.world, tuning, 1 + (n % 2), 540, 300);
      for (const f of s.world.fighters) f.x += (540 - f.x) * 0.5; // (closer, so they use everything)
      for (let i = 0; i < FRAMES; i++) {
        for (let j = 0; j < STEPS; j++) s.step();
        renderer.render(s.world, tuning, s.prev, 1, 1 / 60, { playerId: s.player.id, aim: null, preview: null, keyHint: { now: i % 2 > 0, key: 'F' } }, s.hud(), { x: 0, y: 0 });
        await frame();
      }
    }
    saveSetting('warmed', __BUILD__);
  } catch (err) {
    console.warn('Could not warm up:', err); // (nothing lost: it just may stutter once)
  }
  renderer.reset();
  if (label) label.textContent = 'LOADING';
}
