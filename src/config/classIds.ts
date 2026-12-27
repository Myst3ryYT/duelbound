/** Every class in the game, in menu order (the server needs to know them, but not how they work). */
export const CLASS_IDS = ['sheriff', 'refractor', 'builder', 'conductor', 'slugger', 'boxer', 'fencer', 'dealer', 'shinobi', 'shifter'] as const;
export type ClassId = (typeof CLASS_IDS)[number];
