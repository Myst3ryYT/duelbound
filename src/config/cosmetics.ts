/**
 * ============================================================================
 *  DUELBOUND - COSMETICS (the shop and the locker)
 * ============================================================================
 *  Everything you can wear. It only changes how things look, never how anything plays.
 *
 *  To add something: add a line. The id must stay the same forever (it's written on people's accounts).
 *    fx      which effect draws it (src/render/fx/ has one function per name)
 *    shape   the little picture an effect throws around (src/render/shapes.ts)
 *    colors  what the effect is coloured with. Paint: dark to light
 *    ramps   animated paint: several sets of colours that move over the clothes
 *    rank    not for sale: yours for good once you reach that rank in ranked
 *
 *  The shop sells two of every kind, and changes twice a day (shopOn below). The server uses this file too, so
 *  prices, offers and rank rewards can't be faked. There is no real money anywhere.
 */
import { RANKS } from './ranks.ts';
import { CLASS_IDS } from './classIds.ts';

export type Slot = 'paint' | 'trail' | 'aura' | 'pet' | 'entrance' | 'ko' | 'win' | 'card' | 'frame' | 'title';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface Item {
  id: string;
  slot: Slot;
  name: string;
  rarity: Rarity;
  price: number;
  fx?: string;
  shape?: string;
  colors?: string[];
  ramps?: string[][];
  rank?: string;
}

/** `half`: what it belongs to. The locker and the shop are sorted by it. */
export const SLOTS: { id: Slot; half: 'character' | 'card'; name: string; about: string }[] = [
  { id: 'paint', half: 'character', name: 'Paint', about: 'Dyes the clothes of every fighter you play.' },
  { id: 'trail', half: 'character', name: 'Trail', about: 'What you leave behind when you dash.' },
  { id: 'aura', half: 'character', name: 'Aura', about: 'Something that is always going on around you.' },
  { id: 'pet', half: 'character', name: 'Pet', about: 'Follows you around. Does not help.' },
  { id: 'entrance', half: 'character', name: 'Entrance', about: 'How you show up at the start of a round.' },
  { id: 'ko', half: 'character', name: 'Knock-out', about: 'What happens when you finish someone.' },
  { id: 'win', half: 'character', name: 'Victory', about: 'What you do once you have won.' },
  { id: 'card', half: 'card', name: 'Background', about: 'What is behind you on your card and your profile picture.' },
  { id: 'frame', half: 'card', name: 'Frame', about: 'The edge of your card and your profile picture.' },
  { id: 'title', half: 'card', name: 'Title', about: 'A few words under your name on your card, and in every match.' },
];

export const RARITIES: Record<Rarity, { name: string; color: string; price: number }> = {
  common: { name: 'Common', color: '#a9aba9', price: 100 },
  rare: { name: 'Rare', color: '#43b4ff', price: 250 },
  epic: { name: 'Epic', color: '#ff5fb0', price: 500 },
  legendary: { name: 'Legendary', color: '#ffc82a', price: 1000 },
};

const C: Rarity = 'common', R: Rarity = 'rare', E: Rarity = 'epic', L: Rarity = 'legendary';
type More = Partial<Pick<Item, 'price' | 'fx' | 'shape' | 'colors' | 'ramps' | 'rank'>>;
const item = (slot: Slot) => (id: string, name: string, rarity: Rarity, more: More = {}): Item => ({ id: `${slot}.${id}`, slot, name, rarity, price: RARITIES[rarity].price, ...more });
const paint = item('paint'), trail = item('trail'), aura = item('aura'), pet = item('pet'), entrance = item('entrance'), ko = item('ko'), win = item('win'), card = item('card'), frame = item('frame');
const title = (id: string, name: string, price: number, rank?: string): Item => ({ id: `title.${id}`, slot: 'title', name, rarity: rank || price >= 300 ? E : price >= 140 ? R : C, price, rank });

const FIRE = ['#fff6b0', '#ffd34d', '#ff8a00', '#ff2a1a', '#6a1408'];
const RAINBOW = ['#ff2a4a', '#ff8a00', '#ffd800', '#3cd84a', '#43b4ff', '#a34dff'];
const PARTY = ['#ff5fb0', '#43b4ff', '#ffd800', '#ffffff'];
const GOLD = ['#fff6b0', '#ffc82a', '#b87814'];
const ICE = ['#ffffff', '#c8f4ff', '#5ac8f0', '#2a7ac0'];
const VOID = ['#e0a8ff', '#a34dff', '#4a1a8a', '#12081e'];

export const ITEMS: Item[] = [
  // ---- Paint ----
  paint('blackout', 'Blackout', R, { price: 150, colors: ['#0b0b0e', '#24242c', '#3c3c48', '#6a6a78'] }),
  paint('bubblegum', 'Bubblegum', R, { price: 150, colors: ['#6a1a48', '#d0408c', '#ff5fb0', '#ffc0de'] }),
  paint('blueprint', 'Blueprint', R, { price: 150, colors: ['#0c2a52', '#1c62b0', '#43b4ff', '#c8ecff'] }),
  paint('hotwire', 'Hotwire', R, { price: 200, colors: ['#3a0808', '#a81408', '#ff2a1a', '#ff9a6a'] }),
  paint('toxic', 'Toxic', R, { price: 200, colors: ['#12240a', '#3c7a14', '#8ae01c', '#e8ffa0'] }),
  paint('bone', 'Bone', R, { colors: ['#66655f', '#a8a69e', '#e9e7df', '#ffffff'] }),
  paint('mint', 'Toothpaste', C, { colors: ['#0a4a40', '#1a9a80', '#5ae0b8', '#e0fff0'] }),
  paint('rust', 'Left in the rain', C, { colors: ['#2a120a', '#6a2e14', '#a85a2a', '#d89a5a'] }),
  paint('denim', 'All denim', C, { colors: ['#141c38', '#2a4070', '#4a6aa8', '#a0b8e0'] }),
  paint('grape', 'Grape soda', C, { colors: ['#240a3a', '#5a1e8a', '#9a4ad8', '#e0b0ff'] }),
  paint('mustard', 'Mustard stain', C, { colors: ['#4a3008', '#a07010', '#e0b020', '#fff0a0'] }),
  paint('concrete', 'Concrete', C, { colors: ['#3a3b3d', '#6e7070', '#a9aba9', '#d6d7d4'] }),
  paint('peach', 'Peach', C, { colors: ['#7a2a2a', '#d86a5a', '#ffa88a', '#ffe0c8'] }),
  paint('split', 'Two minds', E, { fx: 'halves', ramps: [['#6a1a48', '#d0408c', '#ff5fb0', '#ffc0de'], ['#0c2a52', '#1c62b0', '#43b4ff', '#c8ecff']] }),
  paint('zebra', 'Zebra crossing', E, { fx: 'diagonal', ramps: [['#0b0b0e', '#17171c', '#24242c', '#3c3c48'], ['#a8a69e', '#d0cec6', '#f4f2ea', '#ffffff']] }),
  paint('gold', 'Solid gold', E, { price: 600, colors: ['#5a3408', '#b87814', '#ffc82a', '#fff6b0'] }),
  paint('neon', 'Neon sign', E, { fx: 'pulse', ramps: [['#1a0a2a', '#8a1a6a', '#ff3da8', '#ffd0f0'], ['#1a0a2a', '#6a1450', '#d02a88', '#ffa0d8'], ['#1a0a2a', '#4a0e3a', '#8a1c5a', '#d86aa8'], ['#1a0a2a', '#6a1450', '#d02a88', '#ffa0d8']] }),
  paint('police', 'Pull over', E, { fx: 'halvesFlash', ramps: [['#4a0410', '#c01020', '#ff2a3a', '#ffb0b0'], ['#04104a', '#1038c0', '#2a6aff', '#b0d0ff']] }),
  paint('lava', 'Molten', L, { fx: 'flow', ramps: [['#1a0808', '#3a0c08', '#6a1a0c', '#a83010'], ['#3a0c08', '#8a1a08', '#e04a10', '#ff9a2a'], ['#6a1408', '#e04a10', '#ffb02a', '#fff6b0'], ['#3a0c08', '#8a1a08', '#e04a10', '#ff9a2a']] }),
  paint('ocean', 'Deep end', L, { fx: 'flow', ramps: [['#04142a', '#08305a', '#0c5a98', '#2a90d0'], ['#04142a', '#0c4a80', '#1a90d0', '#7ad8ff'], ['#08305a', '#1a90d0', '#7ad8ff', '#ffffff'], ['#04142a', '#0c4a80', '#1a90d0', '#7ad8ff']] }),
  paint('rainbow', 'Test pattern', L, { fx: 'flow', ramps: RAINBOW.map((c) => ['#17131f', c, c, '#ffffff']) }),
  paint('galaxy', 'Night shift', L, { fx: 'sparkle', ramps: [['#08061a', '#140e38', '#241a5a', '#3c2a80'], ['#08061a', '#140e38', '#241a5a', '#3c2a80'], ['#08061a', '#1c1248', '#3c2080', '#7a4ad0'], ['#140e38', '#241a5a', '#c8a8ff', '#ffffff']] }),
  paint('static', 'No signal', L, { fx: 'sparkle', ramps: [['#0b0b0e', '#24242c', '#3c3c48', '#6a6a78'], ['#24242c', '#6a6a78', '#a8a8b4', '#e0e0e8'], ['#0b0b0e', '#3c3c48', '#6a6a78', '#a8a8b4'], ['#3c3c48', '#a8a8b4', '#ffffff', '#ffffff']] }),
  paint('duelist', 'Undisputed', L, { rank: 'Duelist', fx: 'diagonal', ramps: [['#3a1408', '#b87814', '#ffc82a', '#fff6b0'], ['#3a0a28', '#b8307a', '#ff5fb0', '#ffe0f0'], ['#3a1408', '#d89a20', '#ffe27a', '#ffffff'], ['#0a203a', '#1c7ac0', '#43b4ff', '#e0f6ff']] }),

  // ---- Dash trails ----
  trail('pink', 'Pink slip', C, { price: 80, fx: 'ghosts', colors: ['#ff5fb0'] }),
  trail('blue', 'Blue shift', C, { price: 80, fx: 'ghosts', colors: ['#43b4ff'] }),
  trail('tyres', 'Skid marks', C, { fx: 'tyres', colors: ['#24242c', '#3a3a44'] }),
  trail('paper', 'Paperwork', C, { fx: 'shapes', shape: 'paper', colors: ['#ffffff', '#e0e4ee', '#c0c8d8'] }),
  trail('leaves', 'Leaf blower', C, { fx: 'shapes', shape: 'leaf', colors: ['#d87a1a', '#a83a14', '#d8a82a', '#7a8a1a'] }),
  trail('bubbles', 'Bubble bath', C, { fx: 'bubbles', shape: 'bubble', colors: ['#c8f4ff', '#ffc0de', '#ffffff'] }),
  trail('fire', 'Burning rubber', R, { price: 180, fx: 'fire', colors: FIRE }),
  trail('ghostfire', 'Gas leak', R, { fx: 'fire', colors: ['#ffffff', '#a8fbf0', '#43b4ff', '#1c3ac0', '#0a1440'] }),
  trail('hearts', 'Heartbreaker', R, { fx: 'bubbles', shape: 'heart', colors: ['#ff5fb0', '#ff2a4a', '#ffc0de'] }),
  trail('notes', 'Mixtape', R, { fx: 'bubbles', shape: 'note', colors: ['#43b4ff', '#ff5fb0', '#ffd800'] }),
  trail('petals', 'Hanami', R, { fx: 'shapes', shape: 'petal', colors: ['#ffc0de', '#ff8ac0', '#ffffff'] }),
  trail('snow', 'Cold shoulder', R, { fx: 'shapes', shape: 'flake', colors: ICE }),
  trail('cards', 'House of cards', R, { fx: 'shapes', shape: 'card', colors: ['#ffffff', '#e0203c', '#24242c'] }),
  trail('glitch', 'Signal loss', E, { price: 250, fx: 'glitch', colors: ['#ff5fb0', '#43b4ff', '#ffffff'] }),
  trail('gold', 'Gold rush', E, { price: 350, fx: 'coins', shape: 'coin', colors: GOLD }),
  trail('ink', 'Fountain pen', E, { fx: 'ink', colors: ['#0b0b0e', '#17132a', '#2a2050'] }),
  trail('slime', 'Slug life', E, { fx: 'ink', colors: ['#6ad81a', '#a8f02a', '#3c9a10'] }),
  trail('bats', 'Belfry', E, { fx: 'flock', shape: 'bat', colors: ['#17131f', '#3a1a4a'] }),
  trail('butterflies', 'Chrysalis', E, { fx: 'flock', shape: 'butterfly', colors: ['#43b4ff', '#ff5fb0', '#ffd800'] }),
  trail('matrix', 'Source code', E, { fx: 'digits', colors: ['#e8ffe0', '#4af05a', '#148a2a', '#0a3a14'] }),
  trail('vines', 'Overgrown', E, { fx: 'vines', shape: 'flower', colors: ['#2a7a2a', '#ff5fb0', '#ffd800', '#ffffff'] }),
  trail('lightning', 'Live wire', L, { fx: 'lightning', colors: ['#ffffff', '#ffe95a', '#43b4ff'] }),
  trail('rainbow', 'Double rainbow', L, { fx: 'rainbow', colors: RAINBOW }),
  trail('void', 'Mind the gap', L, { fx: 'void', colors: VOID }),
  trail('comet', 'Re-entry', L, { fx: 'comet', colors: ['#ffffff', '#fff6b0', '#ff8a00', '#ff2a1a', '#4a4a52'] }),
  trail('light', 'Speed of light', L, { fx: 'ribbon', colors: ['#43b4ff', '#a34dff', '#ff5fb0'] }),
  trail('champion', 'Gold standard', E, { rank: 'Gold', fx: 'comet', colors: ['#ffffff', '#fff6b0', '#ffc82a', '#b87814', '#5a3408'] }),

  // ---- Auras ----
  aura('dust', 'Needs a wash', C, { fx: 'flies', colors: ['#17131f', '#3a3a44'] }),
  aura('fireflies', 'Fireflies', R, { fx: 'fireflies', colors: ['#f0ffb0', '#a8f02a', '#ffd34d'] }),
  aura('embers', 'Smouldering', R, { fx: 'rise', colors: FIRE }),
  aura('hearts', 'Popular', R, { fx: 'riseShape', shape: 'heart', colors: ['#ff5fb0', '#ff2a4a', '#ffc0de'] }),
  aura('snow', 'Personal winter', R, { fx: 'snowfall', shape: 'flake', colors: ICE }),
  aura('music', 'Headphones on', R, { fx: 'riseShape', shape: 'note', colors: ['#43b4ff', '#ff5fb0', '#ffd800'] }),
  aura('stars', 'Seeing stars', E, { fx: 'orbit', shape: 'star', colors: GOLD }),
  aura('skulls', 'Bad company', E, { fx: 'orbit', shape: 'skull', colors: ['#ffffff', '#c8c6be'] }),
  aura('halo', 'Good intentions', E, { fx: 'halo', colors: GOLD }),
  aura('storm', 'Bad mood', E, { fx: 'storm', colors: ['#4a4a5a', '#6a6a7e', '#43b4ff', '#ffe95a'] }),
  aura('glitch', 'Corrupted', E, { fx: 'static', colors: ['#ff5fb0', '#43b4ff', '#ffffff'] }),
  aura('runes', 'Fine print', L, { fx: 'runes', colors: ['#a34dff', '#e0a8ff', '#ffffff'] }),
  aura('planets', 'Centre of the universe', L, { fx: 'planets', colors: ['#ff8a00', '#43b4ff', '#ff5fb0', '#ffd800'] }),
  aura('inferno', 'On fire', L, { fx: 'inferno', colors: FIRE }),
  aura('shadow', 'Second shadow', L, { fx: 'inferno', colors: ['#6a3a9a', '#3a1a5a', '#1c0c30', '#0b0b0e', '#0b0b0e'] }),
  aura('star', 'Main character', L, { fx: 'star', colors: ['#ffd34d', '#ff5fb0', '#43b4ff'] }),
  aura('platinum', 'Static charge', E, { rank: 'Platinum', fx: 'charge', colors: ['#ffffff', '#a8fbf0', '#43b4ff'] }),
  aura('crown', 'Heavy is the head', L, { rank: 'Duelist', fx: 'crown', colors: GOLD }),

  // ---- Pets ----
  pet('duck', 'Kevin', R, { shape: 'duck' }),
  pet('snail', 'Express delivery', R, { shape: 'snail' }),
  pet('slime', 'Goo', R, { shape: 'slime' }),
  pet('cat', 'Not your cat', E, { shape: 'cat' }),
  pet('ghost', 'Boo', E, { shape: 'ghost' }),
  pet('drone', 'Security camera', E, { shape: 'drone' }),
  pet('fish', 'Fish out of water', E, { shape: 'fish' }),
  pet('ufo', 'They found you', L, { shape: 'ufo' }),
  pet('dragon', 'Emotional support dragon', L, { shape: 'dragon' }),
  pet('sword', 'Sentient sword', L, { rank: 'Diamond', shape: 'sword' }),

  // ---- Entrances ----
  entrance('smoke', 'Smoke bomb', C, { fx: 'smoke', colors: ['#d6d7d4', '#a9aba9', '#6e7070'] }),
  entrance('bubble', 'Pop!', C, { fx: 'bubble', colors: ['#c8f4ff', '#ffc0de', '#ffffff'] }),
  entrance('drop', 'Dropped in', R, { fx: 'drop', colors: ['#ffffff', '#d6d7d4', '#0b0b0e'] }),
  entrance('petals', 'Whirlwind', R, { fx: 'whirl', shape: 'petal', colors: ['#ffc0de', '#ff8ac0', '#ffffff'] }),
  entrance('cards', 'Is this your card?', R, { fx: 'whirl', shape: 'card', colors: ['#ffffff', '#e0203c', '#24242c'] }),
  entrance('pixels', 'Loading...', E, { fx: 'assemble', colors: PARTY }),
  entrance('glitch', 'Buffering', E, { fx: 'glitch', colors: ['#ff5fb0', '#43b4ff', '#ffffff'] }),
  entrance('portal', 'Wrong floor', E, { fx: 'portal', colors: ['#ff8a00', '#ffd34d', '#ffffff'] }),
  entrance('ufo', 'Returned', L, { fx: 'ufo', colors: ['#a8f02a', '#f0ffb0', '#6a7088'] }),
  entrance('lightning', 'Struck twice', L, { fx: 'strike', colors: ['#ffffff', '#ffe95a', '#43b4ff'] }),
  entrance('meteor', 'Extinction event', L, { fx: 'meteor', colors: FIRE }),
  entrance('hologram', 'Special guest', L, { fx: 'hologram', colors: ['#43b4ff', '#c8f4ff'] }),
  entrance('silver', 'Under new management', R, { rank: 'Silver', fx: 'strike', colors: ['#ffffff', '#c8ccd8', '#8a8f9c'] }),

  // ---- Knock-outs ----
  ko('confetti', 'Party', R, { price: 150, fx: 'burst', colors: PARTY }),
  ko('ink', 'Ink bomb', R, { price: 200, fx: 'ink', colors: ['#0b0b0e', '#24242c'] }),
  ko('coins', 'Payday', R, { price: 300, fx: 'fountain', shape: 'coin', colors: GOLD }),
  ko('hearts', 'Killed with kindness', R, { fx: 'fountain', shape: 'heart', colors: ['#ff5fb0', '#ff2a4a', '#ffc0de'] }),
  ko('feathers', 'Pillow fight', R, { fx: 'fountain', shape: 'feather', colors: ['#ffffff', '#e0e4ee', '#c0c8d8'] }),
  ko('candy', 'Pinata', R, { fx: 'fountain', shape: 'candy', colors: PARTY }),
  ko('butterflies', 'Peaceful exit', E, { fx: 'flock', shape: 'butterfly', colors: ['#43b4ff', '#ff5fb0', '#ffd800'] }),
  ko('bats', 'Nightfall', E, { fx: 'flock', shape: 'bat', colors: ['#17131f', '#3a1a4a'] }),
  ko('ghost', 'Gave up the ghost', E, { fx: 'ghost', shape: 'ghost', colors: ['#ffffff', '#c8f4ff'] }),
  ko('tomb', 'Rest in pieces', E, { fx: 'tomb', shape: 'flower', colors: ['#8a8f9c', '#6a7088', '#ff5fb0', '#ffd800'] }),
  ko('garden', 'Pushing up daisies', E, { fx: 'garden', shape: 'flower', colors: ['#ffffff', '#ffd800', '#ff5fb0', '#43b4ff'] }),
  ko('deleted', 'Task ended', E, { fx: 'windows', colors: ['#2446cc', '#e9e7df', '#ff2a1a'] }),
  ko('anvil', 'Gravity', E, { fx: 'anvil', colors: ['#3a3a4a', '#6a7088', '#a8b0c4'] }),
  ko('strike', 'Act of God', L, { fx: 'strike', colors: ['#ffffff', '#ffe95a', '#43b4ff'] }),
  ko('fireworks', 'Grand finale', L, { fx: 'fireworks', colors: PARTY }),
  ko('blackhole', 'Event horizon', L, { fx: 'blackhole', colors: VOID }),
  ko('orbital', 'Orbital strike', L, { fx: 'orbital', colors: ['#ffffff', '#ff5fb0', '#ff2a1a'] }),
  ko('nuke', 'Overkill', L, { fx: 'nuke', colors: FIRE }),
  ko('nova', 'Supernova', L, { fx: 'nova', colors: ['#ffffff', '#ffd34d', '#ff5fb0', '#a34dff'] }),
  ko('diamond', 'Cut and polished', L, { rank: 'Diamond', fx: 'crystals', colors: ICE }),

  // ---- Victory ----
  win('jump', 'Can\'t sit still', C, { fx: 'jump', colors: ['#d6d7d4', '#a9aba9'] }),
  win('spin', 'Pirouette', C, { fx: 'spin', colors: PARTY }),
  win('spotlight', 'Curtain call', R, { fx: 'spotlight', shape: 'rose', colors: ['#fff6b0', '#e0203c', '#2a7a2a'] }),
  win('money', 'Make it rain', R, { fx: 'rain', shape: 'bill', colors: ['#4aa85a', '#8ad88a', '#2a7a3a'] }),
  win('campfire', 'Campfire', R, { fx: 'campfire', colors: FIRE }),
  win('float', 'Enlightened', E, { fx: 'float', colors: GOLD }),
  win('disco', 'Dance floor', E, { fx: 'disco', shape: 'note', colors: RAINBOW }),
  win('power', 'Final form', L, { fx: 'power', colors: ['#ffffff', '#ffe95a', '#ff8a00'] }),
  win('fireworks', 'Midnight', L, { fx: 'fireworks', colors: PARTY }),
  win('abducted', 'Beam me up', L, { fx: 'abducted', colors: ['#a8f02a', '#f0ffb0', '#6a7088'] }),
  win('stage', 'Headliner', L, { fx: 'stage', colors: ['#ff5fb0', '#43b4ff', '#ffd34d', '#a34dff'] }),
  win('gold', 'Podium', E, { rank: 'Gold', fx: 'podium', shape: 'star', colors: GOLD }),

  // ---- Portrait cards ----
  card('stripes', 'Barber shop', C, { fx: 'stripes', colors: ['#e0203c', '#ffffff'] }),
  card('dots', 'Polka', C, { fx: 'dots', colors: ['#ff5fb0', '#ffffff'] }),
  card('checker', 'Finish line', C, { fx: 'checker', colors: ['#0b0b0e', '#e9e7df'] }),
  card('hazard', 'Keep out', C, { fx: 'stripes', colors: ['#ffd800', '#0b0b0e'] }),
  card('hearts', 'Valentine', R, { fx: 'icons', shape: 'heart', colors: ['#ffc0de', '#ff5fb0'] }),
  card('skulls', 'Poison label', R, { fx: 'icons', shape: 'skull', colors: ['#24242c', '#e9e7df'] }),
  card('stars', 'Dressing room', R, { fx: 'icons', shape: 'star', colors: ['#2446cc', '#ffd800'] }),
  card('rain', 'Bad weather', R, { fx: 'rain', colors: ['#1c2750', '#43b4ff'] }),
  card('warp', 'Hyperspace', E, { fx: 'warp', colors: ['#0b0b1e', '#ffffff', '#43b4ff'] }),
  card('sunset', 'Drive time', E, { fx: 'sunset', colors: ['#2a0a4a', '#ff5fb0', '#ffd34d', '#43b4ff'] }),
  card('code', 'Mainframe', E, { fx: 'code', colors: ['#06140a', '#4af05a', '#148a2a'] }),
  card('fire', 'Heat haze', L, { fx: 'fire', colors: FIRE }),
  card('aurora', 'Northern lights', L, { fx: 'aurora', colors: ['#061a2a', '#16c7c0', '#5ae08a', '#a34dff'] }),
  card('lavalamp', 'Lava lamp', E, { fx: 'liquid', colors: ['#2a0a4a', '#a3207a', '#ff5fb0', '#ffb02a'] }),
  card('oil', 'Oil slick', L, { fx: 'liquid', colors: ['#0b0b1e', '#1c3ac0', '#16c7c0', '#a34dff', '#ff5fb0'] }),
  card('foil', 'First edition', L, { fx: 'foil', colors: ['#5a6070', '#a0a8b8'] }),
  card('bronze', 'Bronze plate', C, { rank: 'Bronze', fx: 'metal', colors: ['#6a3414', '#b0642c', '#e8a868'] }),
  card('silver', 'Silver plate', R, { rank: 'Silver', fx: 'metal', colors: ['#5a6070', '#a0a8b8', '#ffffff'] }),
  card('gold', 'Gold plate', E, { rank: 'Gold', fx: 'metal', colors: ['#8a5a10', '#ffc82a', '#fff6b0'] }),
  card('platinum', 'Platinum plate', E, { rank: 'Platinum', fx: 'metal', colors: ['#0c6a70', '#5ae0d8', '#ffffff'] }),
  card('diamond', 'Diamond plate', L, { rank: 'Diamond', fx: 'facets', colors: ['#1c4ac0', '#43b4ff', '#c8f4ff', '#ffffff'] }),
  card('duelist', 'The last one standing', L, { rank: 'Duelist', fx: 'facets', colors: ['#8a0a3a', '#ff2a6a', '#ff5fb0', '#ffc82a'] }),

  // ---- Card frames (render/fx/cards.ts, FRAMES) ----
  frame('ink', 'Black tie', C, { price: 60, fx: 'solid', colors: ['#0b0b0e', '#3c3c48', '#0b0b0e'] }),
  frame('pink', 'Highlighter', C, { price: 60, fx: 'solid', colors: ['#ff5fb0', '#ffc0de', '#ff5fb0'] }),
  frame('blue', 'Biro', C, { price: 60, fx: 'solid', colors: ['#1c62b0', '#43b4ff', '#1c62b0'] }),
  frame('hazard', 'Mind your head', C, { fx: 'stripes', colors: ['#ffd800', '#0b0b0e'] }),
  frame('candy', 'Candy cane', C, { fx: 'stripes', colors: ['#ffffff', '#e0203c'] }),
  frame('film', 'Directed by', R, { fx: 'film', colors: ['#0b0b0e', '#f4f2ea'] }),
  frame('chain', 'Off the chain', R, { fx: 'chain', colors: ['#24242c', '#c8ccd8', '#6a7088'] }),
  frame('teeth', 'Overbite', R, { fx: 'teeth', colors: ['#8a0a1a', '#ffffff'] }),
  frame('stitch', 'Handmade', R, { fx: 'stitch', colors: ['#6a2e14', '#ffd34d'] }),
  frame('flowers', 'Window box', R, { fx: 'flowers', shape: 'flower', colors: ['#2a7a2a', '#ff5fb0', '#ffd800', '#ffffff'] }),
  frame('ice', 'Freezer burn', E, { fx: 'ice', colors: ICE }),
  frame('chase', 'Open all night', E, { fx: 'chase', colors: ['#24242c', '#ff8a00', '#ffd34d', '#ffffff'] }),
  frame('circuit', 'Overclocked', E, { fx: 'circuit', colors: ['#06140a', '#148a2a', '#4af05a', '#e8ffe0'] }),
  frame('gold', 'Museum piece', E, { price: 600, fx: 'ornate', colors: ['#5a3408', '#b87814', '#ffc82a', '#fff6b0'] }),
  frame('glitch', 'Tracking error', E, { fx: 'glitch', colors: ['#ff5fb0', '#43b4ff', '#ffffff'] }),
  frame('rainbow', 'Full spectrum', L, { fx: 'flow', colors: RAINBOW }),
  frame('fire', 'Handle with care', L, { fx: 'fire', colors: FIRE }),
  frame('lightning', 'High voltage', L, { fx: 'bolt', colors: ['#17131f', '#ffe95a', '#ffffff', '#43b4ff'] }),
  frame('void', 'Do not enter', L, { fx: 'fire', colors: VOID }),
  frame('neon', 'Open late', L, { fx: 'neon', colors: ['#ff3da8', '#ffc0de'] }),
  frame('neonblue', 'Night drive', L, { fx: 'neon', colors: ['#1c8aff', '#c8f4ff'] }),
  frame('holo', 'Mint condition', L, { fx: 'holo', colors: ['#8a93a8'] }),
  frame('silver', 'Silver edge', R, { rank: 'Silver', fx: 'shine', colors: ['#5a6070', '#a0a8b8', '#ffffff'] }),
  frame('goldrank', 'Gold edge', E, { rank: 'Gold', fx: 'shine', colors: ['#8a5a10', '#ffc82a', '#fff6b0'] }),
  frame('diamond', 'Diamond edge', L, { rank: 'Diamond', fx: 'shine', colors: ['#1c4ac0', '#43b4ff', '#ffffff'] }),
  frame('duelist', 'Crown jewels', L, { rank: 'Duelist', fx: 'ornate', colors: ['#5a0828', '#d02a78', '#ff5fb0', '#ffc82a'] }),

  // ---- Titles ----
  title('nobody', 'Nobody special', 30),
  title('warmup', 'Just warming up', 50),
  title('snacks', 'Here for snacks', 50),
  title('menace', 'Menace', 80),
  title('tourist', 'Tourist', 80),
  title('intern', 'Unpaid intern', 80),
  title('couch', 'Killed by a couch', 100),
  title('lag', 'It was lag', 100),
  title('nice', 'Actually very nice', 100),
  title('mouse', 'New mouse', 100),
  title('friend', 'Your friend said hi', 100),
  title('kick', 'Kicks things', 120),
  title('glove', 'Butterfingers', 120),
  title('tumble', 'Tumbleweed enjoyer', 120),
  title('train', 'Mind the train', 140),
  title('mirror', 'Good side', 140),
  title('problem', 'Certified problem', 150),
  title('parry', 'Return to sender', 150),
  title('ladder', 'Fell off a ladder', 150),
  title('taxes', 'Does their taxes', 150),
  title('regular', 'The usual', 150),
  title('grass', 'Has touched grass', 180),
  title('villain', 'Villain arc', 200),
  title('calculated', 'Calculated', 200),
  title('insured', 'Fully insured', 200),
  title('nap', 'Overdue for a nap', 200),
  title('rent', 'Lives in your head', 300),
  title('legend', 'Local legend', 300),
  title('boss', 'Final boss', 400),
  title('error', '404', 500),
  title('bronze', 'Contender', 0, 'Bronze'),
  title('silver', 'Second look', 0, 'Silver'),
  title('goldrank', 'Heavy hitter', 0, 'Gold'),
  title('platinum', 'Problem solver', 0, 'Platinum'),
  title('diamond', 'Unbreakable', 0, 'Diamond'),
  title('duelist', 'Duelist', 0, 'Duelist'),
];

/** What someone is wearing: an item id per slot. `face` = the fighter on their card and profile picture. */
export type Look = Partial<Record<Slot | 'face', string>>;
/** The fighter on someone's card. */
export const faceOf = (look: Look | undefined, otherwise: string = CLASS_IDS[0]): string => look?.face ?? otherwise;

const BY_ID = new Map(ITEMS.map((i) => [i.id, i]));
export const itemOf = (id: string | undefined): Item | undefined => (id ? BY_ID.get(id) : undefined);

/** Is this theirs? Bought, or earned: `best` = the most Duel Points they ever had. */
export function owns(i: Item, owned: readonly string[], best: number, placed = true): boolean {
  return i.rank ? placed && best >= (RANKS.find((r) => r.name === i.rank)?.from ?? Infinity) : owned.includes(i.id);
}

/** Keep only real items in the right slot (looks arrive from other people's computers). */
export function cleanLook(look: unknown): Look {
  const out: Look = {};
  for (const { id } of SLOTS) {
    const item = itemOf(String((look as Look | null | undefined)?.[id] ?? ''));
    if (item?.slot === id) out[id] = item.id;
  }
  const face = (look as Look | null | undefined)?.face;
  if (CLASS_IDS.some((c) => c === face)) out.face = face;
  return out;
}

// ------------------------------------------------------------------- the shop ----

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Days since 1970, UTC (the daily gift). */
export const today = (now = Date.now()): number => Math.floor(now / DAY);

/** Hours US Central time is behind UTC: 5 in summer (second Sunday of March to first Sunday of November), otherwise 6. */
function centralBehind(now: number): number {
  const year = new Date(now).getUTCFullYear();
  const sunday = (month: number, nth: number) => 1 + ((7 - new Date(Date.UTC(year, month, 1)).getUTCDay()) % 7) + (nth - 1) * 7;
  return now >= Date.UTC(year, 2, sunday(2, 2), 8) && now < Date.UTC(year, 10, sunday(10, 1), 7) ? 5 : 6;
}
/** The shop changes at 6 in the morning and 6 in the evening, US Central time: the same moment for everyone. */
const sinceSix = (now: number): number => now - (centralBehind(now) + 6) * HOUR;
/** The number of the current shop. */
export const shopNow = (now = Date.now()): number => Math.floor(sinceSix(now) / (12 * HOUR));
/** Milliseconds until the shop changes. */
export const untilRestock = (now = Date.now()): number => 12 * HOUR - (sinceSix(now) % (12 * HOUR));

/** The next number of a row that looks random, but is the same everywhere. */
const next = (r: number): number => (r * 16807) % 2147483647;
const start = (seed: number): number => next(next((seed * 48271 + 11) % 2147483647));

function shuffled(list: Item[], seed: number): Item[] {
  const out = [...list];
  let r = start(seed);
  for (let i = out.length - 1; i > 0; i--) {
    r = next(r);
    const j = r % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Two items of a pool for this shop. Goes through (nearly) the whole pool before anything comes back. */
function pair(pool: Item[], shop: number, salt: number): Item[] {
  const rounds = Math.floor(pool.length / 2);
  const all = shuffled(pool, Math.floor(shop / rounds) * 31 + salt);
  return all.slice((shop % rounds) * 2, (shop % rounds) * 2 + 2);
}

const FOR_SALE = ITEMS.filter((i) => !i.rank);
const DEALS = [30, 40, 50]; // percent off
export interface Deal {
  item: Item;
  off: number; // percent
  price: number;
}
/** What's for sale in shop number `shop`: two deals (anything at all, cheaper), and two of every kind. */
export function shopOn(shop: number): { deals: Deal[]; shelves: { slot: Slot; items: Item[] }[] } {
  const shelves = SLOTS.map((s, i) => ({ slot: s.id, items: pair(FOR_SALE.filter((x) => x.slot === s.id), shop, 10 + i) }));
  const rest = shuffled(FOR_SALE.filter((x) => !shelves.some((s) => s.items.includes(x))), shop + 7);
  const deals = rest.slice(0, 2).map((item, i) => {
    const off = DEALS[start(shop * 2 + i) % DEALS.length];
    return { item, off, price: Math.max(10, Math.round((item.price * (100 - off)) / 500) * 5) };
  });
  return { deals, shelves };
}

/** What an item costs in this shop. null = it isn't there. */
export function priceIn(shop: number, item: Item): number | null {
  const { deals, shelves } = shopOn(shop);
  return deals.find((d) => d.item === item)?.price ?? (shelves.some((s) => s.items.includes(item)) ? item.price : null);
}
