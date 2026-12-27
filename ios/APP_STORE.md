# App Store Connect setup

Bundle ID: `com.rlichtenstein.grabtwo`. Copy each ID exactly; an ID can't be changed once it is saved.

## Before sending it to Apple

- [ ] Put a real contact address in `public/support.html` (it says `CONTACT_ADDRESS`).
- [ ] Merge this branch, so the privacy and help pages are live.
- [ ] Turn on the paywall: everything in `../PAYWALL.md`. Until then the app is free too, and Apple's reviewer won't see the shop.
- [ ] Buy a pack in TestFlight, on a real iPhone. The test copy (`.dev`) can't sell packs, because they belong to the real bundle ID.

## Battle packs (In-App Purchases)

A battle is one round scored by the AI judge. The first 5 are free (`FREE` in `../lib/purse.js`).

| Type | Reference name | Product ID | Price | Display name | Description |
|---|---|---|---|---|---|
| Consumable | 25 battles | `com.rlichtenstein.grabtwo.battles25` | $1.99 | 25 Battles | 25 rounds scored by the AI judge. |
| Consumable | 100 battles | `com.rlichtenstein.grabtwo.battles100` | $6.99 | 100 Battles | 100 rounds scored by the AI judge. |

The app shows whatever price is set here. Apple asks for a review screenshot of the shop screen. Send the first purchases for review together with an app version.

What a battle costs, from the site's own AI Gateway usage 12 to 26 December 2026: picture 3.4 cents, judge 0.8, computer opponent 0.05, so about 4.3 cents.

| | Costs you | You get at 30% commission | You get at 15% (Small Business Program, apply for it) |
|---|---|---|---|
| 5 free battles | $0.21 | | |
| 25 for $1.99 | $1.07 | $1.39 | $1.69 |
| 100 for $6.99 | $4.27 | $4.89 | $5.94 |

## App page

| Field | Value |
|---|---|
| Name | Grab Two and Fight! |
| Subtitle | Silly battles, judged by AI |
| Category | Games: Family, Word |
| Privacy policy | https://grab-two-fight.vercel.app/privacy.html |
| Support | https://grab-two-fight.vercel.app/support.html |

**Description**

> A random room. Thirty seconds to grab two things. One minute to describe the most creative, most deadly attack you can make with them.
>
> Launch a pineapple with a spatula. Cast Supersize on a rubber duck. An AI judge scores every attack for creativity and deadliness, tells the story of the battle, and gets it painted.
>
> - 20 rooms, from the kitchen to the candy volcano, each with its own battle music
> - Fight a friend on another phone, pass one phone back and forth, or take on the computer
> - 36 spells to mix with whatever you grabbed
> - Your first 5 judged battles are free. After that, buy more, or score rounds yourselves for free as often as you like

## App Privacy answers

- Data collected: **Other User Content** (the attacks), for **App Functionality**. Not linked to the user, not used for tracking.
- Data collected: **Purchase History** (which packs, kept with a random number that says nothing about who the player is), for **App Functionality**. Not linked to the user, not used for tracking.
- Everything else: not collected.

## Age rating and review

- Don't choose the Kids category. Its rules on sending data to other companies don't fit an AI judge.
- In the questionnaire, answer yes to infrequent or mild cartoon violence, and describe the AI-made text and pictures and the private two-player rooms where it asks about them.
- **Note for the reviewer:** "No account needed. Choose The computer, then Start the fight, to see a full round. The app asks permission before sending an attack to an AI. Two-device rooms are private and need a 4-letter code."
