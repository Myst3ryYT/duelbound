/**
 * PLATFORM LAYER: the natural pause after a match, once the player leaves the results screen.
 * Nothing happens here now. If the game ever gets ads, this is the one place to show them:
 * return a promise that resolves when the ad is done, and the game waits for it.
 * (Never called between rematches online, because the other player would have to wait too.)
 */
export async function matchBreak(): Promise<void> {}
