/**
 * The tutorial: the training yard with the Sheriff, one thing to try at a time. Each lesson watches the
 * fight and is done when you did it. Nothing has a cooldown until the last one, so you can keep trying.
 * The box with the words: ui/lessonBox.ts.
 */
import type { Tuning } from '../config/tuning.ts';
import type { BindName, Keybinds } from '../config/keybinds.ts';
import type { InputSource } from '../input/InputSource.ts';
import type { Renderer } from '../render/Renderer.ts';
import type { GameEvent, World } from '../sim/types.ts';
import { spawnObject } from '../sim/objects.ts';
import { CRATE, spawnProp } from '../sim/props.ts';
import { resetHp } from '../sim/world.ts';
import { playSound } from '../audio/sfx.ts';
import { TrainingSession } from './TrainingSession.ts';

export interface Lesson {
  title: string;
  /** {name} becomes the key for it. */
  text: string;
  /** How far along (done at 1). Called every tick. */
  progress: (s: TutorialSession) => number;
  start?: (s: TutorialSession) => void;
  tick?: (s: TutorialSession) => void;
}

const REST = 0.9; // seconds between a finished lesson and the next one
const THROW_EVERY = 2.6; // seconds between tumbleweeds in the parry lesson

export const LESSONS: Lesson[] = [
  { title: 'Walk', text: 'Walk around with {moveUp} {moveLeft} {moveDown} {moveRight}.', progress: (s) => s.walked / 400 },
  { title: 'Shoot', text: 'Aim with the mouse and hit the dummy with {primary}. Six shots, then you reload.', progress: (s) => s.hits / 4 },
  { title: 'Lasso', text: 'Aim at the dummy and press {secondary}. It drags them to you.', progress: (s) => (s.lassoed ? 1 : 0) },
  { title: 'Bramble', text: 'Throw a tumbleweed at the dummy with {ability1}. It stuns.', progress: (s) => (s.heard('bramble_hit') ? 1 : 0) },
  { title: 'Horse', text: 'Aim, then press {ability2}. You charge in a straight line and trample whoever is there.', progress: (s) => (s.heard('horse_leave') ? 1 : 0) },
  { title: 'Dash', text: 'Press {mobility} while walking. For everyone it is the way out of trouble.', progress: (s) => (s.heard('roll') ? 1 : 0) },
  { title: 'Kick', text: 'Get close to the dummy and press {kick}. It gives you room, stops wind-ups, and every fighter has it.', progress: (s) => (s.kicked ? 1 : 0) },
  {
    title: 'Crates',
    text: 'Stand behind the crate, aim at the dummy, and {kick} it. Things that stand around belong to whoever kicks them.',
    progress: (s) => (s.heard('furniture_hit') ? 1 : 0),
    start: (s) => s.stepBack(),
    tick: (s) => s.keepCrate(),
  },
  {
    title: 'Parry',
    text: 'Now one is coming at you. Press {parry} just before it hits, when you see four pink corners, and it flies back. Too early and you are stunned.',
    progress: (s) => (s.parried ? 1 : 0),
    start: (s) => {
      s.stepBack();
      s.throwIn(1.4);
    },
    tick: (s) => s.throwAtMe(),
  },
  {
    title: 'Fake',
    text: 'Press {secondary} to swing your lasso, then {parry} before it leaves. Nothing comes, but they may have parried already.',
    progress: (s) => (s.player.vars.fakedT > 0 ? 1 : 0),
  },
  {
    title: 'All together',
    text: 'Knock the dummy out. Good fighters chain things: tumbleweed at them, lasso them through it, then unload.',
    progress: (s) => (s.knockedOut ? 1 : Math.min(0.99, 1 - s.opponent.hp / s.opponent.maxHp)),
    start: (s) => (s.world.options.cooldownsDisabled = false),
  },
];

export class TutorialSession extends TrainingSession {
  lesson = 0;
  /** Seconds since this lesson was finished (-1 = still busy with it). */
  doneFor = -1;
  skipped = 0; // lessons skipped
  onDone: () => void = () => {};

  // What happened during this lesson
  walked = 0;
  hits = 0;
  lassoed = false;
  kicked = false;
  parried = false;
  knockedOut = false;
  private sounds = new Set<string>();
  private nextThrow = 0;

  constructor(tuning: Tuning, keybinds: Keybinds, input: InputSource, renderer: Renderer) {
    super(tuning, keybinds, input, renderer, 'sheriff');
    this.begin();
  }

  get current(): Lesson {
    return LESSONS[Math.min(this.lesson, LESSONS.length - 1)];
  }
  get finished(): boolean {
    return this.lesson >= LESSONS.length;
  }
  heard(sound: string): boolean {
    return this.sounds.has(sound);
  }

  private begin(): void {
    this.world.options.cooldownsDisabled = true;
    this.world.options.dummyFires = false;
    this.world.projectiles = [];
    this.walked = this.hits = 0;
    this.lassoed = this.kicked = this.parried = this.knockedOut = false;
    this.doneFor = -1;
    this.sounds.clear();
    this.world.objects = [];
    // Everyone fresh, and the dummy back in its place.
    const d = this.opponent;
    d.x = d.vars.homeX;
    d.y = d.vars.homeY;
    d.stunT = d.vars.fallT = d.kbVx = d.kbVy = d.pullById = 0;
    for (const f of this.world.fighters) resetHp(this.world, f);
    this.world.events.length = 0;
    if (!this.finished) this.current.start?.(this);
  }

  step(): void {
    const before = { x: this.player.x, y: this.player.y };
    super.step();
    if (this.finished) return;
    const me = this.player;
    const dt = 1 / this.tuning.world.tickRate;
    this.walked += Math.hypot(me.x - before.x, me.y - before.y);
    if (this.opponent.pullById === me.id) this.lassoed = true;
    if (me.hp < me.maxHp * 0.3) me.hp = me.maxHp; // nobody loses the tutorial
    if (this.doneFor >= 0) {
      this.doneFor += dt;
      if (this.doneFor < REST) return;
      this.lesson++;
      this.begin();
      if (this.finished) this.onDone();
      return;
    }
    this.current.tick?.(this);
    if (this.current.progress(this) >= 1) {
      this.doneFor = 0;
      playSound('coins');
    }
  }

  /** Skip the lesson we're on. */
  skip(): void {
    this.skipped++;
    this.lesson++;
    this.begin();
    if (this.finished) this.onDone();
  }

  /** Back to our own side, so there's time to see something coming. */
  stepBack(): void {
    const [me, d] = [this.player, this.opponent];
    if (Math.hypot(me.x - d.x, me.y - d.y) > 350) return;
    me.x = this.tuning.world.arenaSize - d.x;
    me.y = d.y;
  }

  /** The crate lesson: there's always one between us and the dummy. */
  keepCrate(): void {
    if (this.world.objects.some((o) => o.kind === CRATE)) return;
    const [me, d] = [this.player, this.opponent];
    spawnProp(this.world, this.tuning, 1, me.x + (d.x - me.x) * 0.35, me.y + (d.y - me.y) * 0.35);
  }

  throwIn(seconds: number): void {
    this.nextThrow = seconds;
  }
  /** The parry lesson: a tumbleweed from the dummy, again and again. */
  throwAtMe(): void {
    this.nextThrow -= 1 / this.tuning.world.tickRate;
    if (this.nextThrow > 0) return;
    this.nextThrow = THROW_EVERY;
    const [me, d, b] = [this.player, this.opponent, this.tuning.sheriff.bramble];
    const far = Math.hypot(me.x - d.x, me.y - d.y) || 1;
    const [dx, dy] = [(me.x - d.x) / far, (me.y - d.y) / far];
    this.world.objects = [];
    spawnObject(this.world, { ownerId: d.id, kind: 'sheriff_bramble', x: d.x + dx * b.spawnDistance, y: d.y + dy * b.spawnDistance, vx: dx * 520, vy: dy * 520, radius: b.size, life: 3 });
    playSound('bramble_spawn', { x: d.x });
  }

  protected playEvents(events: GameEvent[], world: World): void {
    super.playEvents(events, world);
    const me = this.player.id;
    for (const e of events) {
      if (e.type === 'damage' && e.sourceId === me) this.hits++;
      if (e.type === 'hpReset' && this.hits) this.knockedOut = true;
      if (e.type === 'parry' && e.fighterId === me) this.parried = true;
      if (e.type === 'sound') {
        this.sounds.add(e.sound);
        if (e.sound === 'hammer_hit' && this.player.kickCd > 0) this.kicked = true;
      }
    }
  }

  /** The words of the lesson, with the player's own keys in them. */
  words(html: (key: string) => string): string {
    return this.current.text.replace(/\{(\w+)\}/g, (_, name: BindName) => html(this.key(name)));
  }

  handleMenuKeys(): void {}
  protected helpLines(): string[] {
    return ['TUTORIAL', `${this.key('pause')}  pause`];
  }
}
