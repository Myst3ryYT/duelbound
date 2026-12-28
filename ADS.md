# Ads: the plan

Nothing here is built yet. Looked up on 28 December 2026; check the linked pages again before starting, these rules change.

## The short version
1. Buy a domain and move the game to it.
2. Apply for AdSense, then for its "H5 Games Ads" (ads made for browser games).
3. Start with **ads people choose**: "Watch an ad, get 40 coins", a few times a day.
4. Later, and only if needed: one short ad after a match, at most every few minutes.
5. Game portals (CrazyGames) are a second step. They bring players, but want changes to our accounts.

## Where an ad may go

| Spot | Kind | Rule |
| --- | --- | --- |
| Shop and "How to earn coins" | Chosen, pays coins | 3 a day. The coins come only after the ad was really watched |
| Leaving the results screen (`matchBreak()` in `src/platform/breaks.ts`) | Short full-screen ad | Never in someone's first 3 matches, at least 4 minutes apart |

Never: during a fight, between rounds, between online rematches (the other player would wait), while looking for an opponent, on the Back button, or as banners around the arena. Google also forbids full-screen ads in the middle of play and after every click.

Coins are fine as a reward: Google wants rewards that are worth nothing outside the game, and ours can't be bought or sold.

## The network: Google H5 Games Ads
- By application. You need an approved AdSense account first, then a second form for the games product. No minimum number of players is stated, and approval isn't guaranteed.
- The account holder has to be 18 or older. Younger: a parent or guardian signs up and gets the payments.
- AdSense takes whole domains, or addresses under hosts on the "public suffix list". `workers.dev` is on that list, but the game sits one level deeper (`duelbound.<account>.workers.dev`) and the site needs an `ads.txt` at its root. Don't fight that: your own domain is cheap, looks better, and doesn't show your account name.
- It has a test mode with fake ads (`data-adbreak-test="on"`), so everything can be built and tried before approval.

## Privacy and age (do this before the first ad)
- Players in the EU, the UK and Switzerland must be asked for consent, with a tool that Google has certified. Google's own ("Privacy & messaging" in AdSense) counts.
- Accounts are for 13 and up. Pixel art can still look "made for children", which has much stricter rules in the US (COPPA, tightened in April 2026). Simplest safe choice: ask for **non-personalised ads only**, for everyone. They pay less. Get advice on this one.
- Google replaced its two older age tags with a single one in May 2026. Use the new one.
- The privacy page says "there are no ads and no trackers". That has to change on the same day.

## What has to be built (about in this order)
1. `src/platform/breaks.ts`: load Google's script, `showBreak()` and `showReward()`. Only this file knows which network we use. When an ad doesn't come (blocked, none available, offline), the game simply goes on.
2. Sound off when an ad starts, back on after. Keys released.
3. Server (`server/hub.ts`): `POST /api/ad-coins`, at most 3 a day per account and some minutes apart. The browser can't prove that an ad was watched, so the daily limit is the real protection. That is also why the reward stays small: 40 coins, like a ranked win.
4. Shop: the "Watch an ad" button. Hidden when no ad is ready. It never says "click the ad", Google forbids that.
5. `public/_headers`: allow Google's addresses for scripts, pictures, connections and frames. This loosens the page's protection, so only what's needed.
6. `public/ads.txt`, the consent message, privacy page and terms.
7. Settings: "No ads", for people who support the game (needs payments, so much later).

People with an ad blocker play as normal. No begging pop-ups.

## Game portals
**CrazyGames**: ads through their SDK only, at most one between matches every 3 minutes. No exclusivity stated. But: no login of our own (their accounts or guests), chat filtered and possible to switch off, and new players should land in the game right away. That means a separate build with their login. Worth it once the game has been polished with real players.

**Poki**: prefers to be the only website with the game (5 years by default), wants phones and tablets supported, and no requests to outside servers. That doesn't fit: we have our own site, our own server, and need a mouse.

## What it might earn
Unknown, and nobody can promise a number. It depends on how many people play and from where. Decide with real figures: get players first, turn on the coin ads, look after a month.

## Sources
- [Sign up for H5 Games Ads](https://support.google.com/adsense/answer/1705831?hl=en), [AdSense eligibility](https://support.google.com/adsense/answer/9724?hl=en), [which sites can be added](https://support.google.com/adsense/answer/12170421?hl=en)
- [Kinds of ad breaks](https://developers.google.com/ad-placement/docs/placement-types), [setup and test mode](https://support.google.com/adsense/answer/9955214), [where ads may not go](https://support.google.com/adsense/answer/9959170?hl=en)
- [Consent in Europe](https://support.google.com/adsense/answer/13554116), [the new age tag (news article)](https://ppc.land/googles-new-tfat-signal-kills-tfcd-and-tfua-and-finally-adds-a-teen-tier/), [COPPA rule](https://www.federalregister.gov/documents/2025/04/22/2025-05904/childrens-online-privacy-protection-rule)
- [CrazyGames: ads](https://docs.crazygames.com/requirements/ads/), [accounts](https://docs.crazygames.com/requirements/account-integration/), [Poki: deals](https://developers.poki.com/guide/revenue-deal-types), [Poki: requirements](https://developers.poki.com/guide/requirements-quality)
