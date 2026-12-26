# Design

Every drawing the journal uses, one meaning each. Every rose is the app icon's flower, in the notification icon's wider-gapped version.

![The app icon and the eight icons, big and at their real sizes](sheet.png)

## Icons

In `icons/`. Each takes the text colour around it, so one file does light and dark.

| File               | Means                               | Where                                       | Size       |
| ------------------ | ----------------------------------- | ------------------------------------------- | ---------- |
| `seed.svg`         | a habit's day up to today, not done | the week's grid                             | 16 to 18px |
| `bud.svg`          | a habit's day, done                 | the week's grid                             | 16 to 18px |
| `bloom.svg`        | done, and the goal reached          | the week's grid                             | 16 to 18px |
| `petal.svg`        | this day has a page                 | under the number in the calendar            | 6 to 8px   |
| `rose.svg`         | a favourite day                     | the calendar and Week, alone, with no petal | 10 to 12px |
| `rose.svg`         | a favourite day, button on          | the day's favourite button                  | 20 to 24px |
| `rose-outline.svg` | not a favourite, button off         | the day's favourite button                  | 20 to 24px |
| `sprig.svg`        | a lesson the user has learned       | beside the day's lesson                     | 20px       |
| `sprout.svg`       | nothing here yet                    | an empty list                               | 48 to 64px |

- `rose` or `bloom`: leaves mean a habit, no leaves means a favourite day
- Anything ordinary (cog, plus, bell, bin) is lucide's, never drawn here

## App icon

In `app-icon/`. These are the originals. The app reads copies of them, so change one here, then copy it and run its command.

| File                     | Is                                        | Copy to                                                           | Then run                                        |
| ------------------------ | ----------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------- |
| `icon.svg`               | the app's icon, and the browser tab's     | `packages/client/public/icon.svg`                                 | `yarn workspace @journal/client generate-icons` |
| `icon.svg`               | the Android launcher icon, whole          | `packages/android/assets/icon-only.svg`                           | `yarn workspace @journal/android icons`         |
| `android-foreground.svg` | the launcher icon's flower                | `packages/android/assets/icon-foreground.svg`                     | `yarn workspace @journal/android icons`         |
| `android-background.svg` | the launcher icon's pink                  | `packages/android/assets/icon-background.svg`                     | `yarn workspace @journal/android icons`         |
| `notification.svg`       | the status bar icon: wider gaps, no swirl | its paths, into `ic_stat_journal.xml` in Android's `res/drawable` | nothing                                         |

Never edit a PNG in `packages/client/public` or Android's `res/mipmap-*`: the commands above write them.

## Colours

- Deep violet (`special`): a goal reached, or a favourite
  - A week that reached its goal is deep violet all along its row, seeds too
- Lavender (`flower`): every other drawing
  - But the favourite button's outline, off, is rose like other buttons
- Both are in `packages/ui-common/src/styles/_palette.scss`, light and dark

## Changing a drawing

- The shapes are in `drawing/icons.mjs`. The flower itself is read from `app-icon/notification.svg`
- `node drawing/draw.mjs` writes `icons/`
- The app reads copies in `packages/client/src/icons/`: after a change, run `draw.mjs`, then copy `icons/` there
- `node drawing/sheet.mjs` writes `sheet.png`
- Both need `rsvg-convert`: `brew install librsvg`
