# Horizon

Version 34 - Priority task progress and non-priority rollover (offline cache horizon-v37).

A private, offline life planner for iPhone. No accounts, analytics, AI or server.

## Put it online (free, once)
You can do this in Safari on your iPhone.
1. Unzip `Horizon_34.zip` in the Files app (tap it).
2. At github.com, make a free account, then create a new **public** repository called `horizon`.
3. In the repository choose "uploading an existing file", select **all the files** from the unzipped folder, and commit.
4. Repository **Settings → Pages → Build and deployment**: Source "Deploy from a branch", branch `main`, folder `/ (root)`. Save.
5. After a few minutes the page shows your address, like `https://YOURNAME.github.io/horizon/`.

Only the app's code is public. Nothing you type into the app is ever uploaded.
Free GitHub Pages has usage limits (far above one person's use):
https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits

## Update your existing Horizon installation (recommended)

If you already have Horizon on GitHub Pages, do NOT make a new repository, delete
the old Home Screen icon, or change the site address. Open the installed app and
export a backup to Files first. Unzip this release, upload/replace the files in the
same repository and branch, then commit. After Pages finishes deploying, open
Horizon online, close all open copies (including Safari tabs), and reopen from your
existing icon. The new service worker activates as soon as all updated assets are cached, even if an old copy is still open. Reopen the existing app once more. Go to Settings and verify Horizon version 34; use Check for updates when online for later releases. If it reports an update ready, save unfinished edits and tap Reload Horizon.
If the previous design persists, check GitHub Pages has finished deploying and confirm that app.js, sw.js, lake-boat.png, couple-boat.png and couple-boat-night.png are present at the repository root (not nested inside another folder). Do not delete the Home Screen icon or clear website data. Check the new dashboard and that your records are still present. Keep the backup
private; never upload JSON backups or Apple Calendar files to GitHub.

The IndexedDB database name and schema (version 1), manual record IDs, and backup format
(version 1) were retained. The previous release added a one-time calendar migration (also included here for users upgrading from older releases): prior
Apple Calendar imports are removed from the active calendar, existing imported birthdays
are converted to annual events, and public holidays are seeded. Manual records and saved
coaching notes are kept. Back up before updating.

## Home Screen icon

This release darkens the source Home Screen icon to true black with the established white sunrise mark. iOS controls the final appearance in Clear Light mode, so the result may vary by wallpaper and device.
The app itself keeps its existing day/night colors. iOS may retain the old icon
on an already installed app. Do not remove the existing app just to refresh its
icon unless you have first exported and verified a private backup; deleting an
installed web app can erase its local records. On a fresh installation the new
icon is used.

## Living Horizon: day and night

The sky, body of the app, cards, navigation, icons and accent colors transition
through sunrise, daylight, sunset, blue hour and night using the phone's
local clock. The sun and moon travel along opposite arcs, stars emerge at night,
and the lake reflections follow the visible celestial body. The lake and glass
still fill independently according to the logged daily hydration progress.

The atmosphere updates about every 15 seconds and immediately when reopened,
without rerendering the page or interrupting typed entries. It works entirely
offline. The sunrise/sunset times are a stylized 6am/6pm cycle, not astronomical
or location-based sunrise/set calculations. No GPS or internet is needed.
Reduced-motion preferences disable movement transitions.

## What's changed

- A compact home overview: one-tap water and Log, today's agenda and priorities,
  gym status, upcoming trip, and an all-sections jump menu.
- The landscape and water-glass animations are preserved and refined, with a
  cohesive glass treatment, matching navigation icons, refreshed soccer art,
  and front/back muscle illustrations.
- The full Horizon year-end recap has 12 swipeable, button-navigable cards across all tracking sections; the detailed Log Wrapped retains its 11 cards when logs exist. Both unlock at local midnight on December 31, starting in 2027. They appear on the Home and Log pages on December 31 only; previously unlocked years stay available in the collapsed Settings archive. No locked recap cards or totals appear earlier. December 31 totals reflect records saved so far and update as entries change.
  No annual recap is available for 2026 or older years; individual historical
  log entries and closed-month totals are unchanged.
- Water presets on an earlier day now open a prefilled date/time form; the
  home presets still log today immediately.
- Calendar imports convert common IANA TZID and UTC event times into the
  device's local time, expanding common recurrences in the source time zone
  across daylight-saving changes. Complex RFC 5545 recurrence rules, custom
  VTIMEZONEs and exact ambiguous DST instants are not fully supported.
- Backup validation checks basic settings as well as records.

## Trips and Log
- Tap the small + in Trips to add a place and dates. Compact trip rows show
  whole calendar days until departure, Today or On trip. Tap a row to expand
  dates and edit the trip. Older trips are folded under Past trips.
- Trip countdowns use the device's calendar date and refresh at local midnight
  or when the app resumes; they work offline. Trips still appear in Calendar.
- Journal has been removed from the home page, tabs and section menu. Old
  mood and journal records remain hidden and preserved. Existing sleep scores appear in Sleep.
- Sleep has a dedicated swipeable page just before Settings. The quick button
  above All sections opens Sleep and selects today. Enter a score from 0–100
  and drag the time-slept slider (0–24 hours, one-minute increments). Logs are
  assigned to the wake-up date; the date picker and history allow editing.
  Existing score-only records have no invented duration. Backups include sleep.
  The top backup reminder was removed; backup controls remain in Settings.
- Before using a quick location or typing a location, toggle NS if
  applicable. The option resets after a successful log. It is also available
  when adding a missed entry or editing an individual log. Existing logs without
  a flag are not counted as marked Not solid. Individual flagged entries are
  highlighted in amber without a text label; unflagged entries look normal.
- Monthly totals still include all logs; there is no separate monthly consistency
  count. The number marked Not solid appears only in an additional annual
  Wrapped card, starting December 31, 2027.
  Backups contain the underlying flags, so reading them can spoil the reveal.

## Gym, steps and weight

- Check off exercises in Gym to highlight their trained muscle groups on the
  front/back body map immediately. Switch between the selected day and the
  last seven days ending on that date.
- Daily steps default to 10,000 on every day, including rest days. Enter your
  total steps from your phone or watch manually; saving again updates that
  day's total. Change an individual day's goal or the default goal in Gym.
  Horizon does not connect automatically to Apple Health.
- The weight card displays the latest saved measurement, history, change from
  starting weight and progress toward your target. Set your own starting weight
  and target using Edit goals; your private numbers are stored on the device,
  not in the public source. Tap Log weight to save a dated measurement.
- Snoopy and Woodstock now ride in the boat; the lake and glass continue
  responding to hydration and the time-of-day appearance remains automatic.
  The boat art is included in the offline cache.

## Manual calendar and personal birthdays

Calendar shows dated events, tasks, work shifts, trips and manually scheduled coaching sessions. The home
Checklist is separate: only explicitly created tasks have checkboxes. Quick add
uses the prefix "task" for a checklist item; untimed calendar entries remain events.

The public holidays supplied in the calendar export are stored as ordinary
calendar events on first use. The supplied dates cover 2026-12-31 through 2029-12-31;
nonrecurring holiday dates in the source were only supplied for 2027. No new dates
were invented for variable-date holidays after the supplied year.

Apple Calendar file upload has been removed. Previously imported birthdays are
converted into yearly calendar events; other previously imported events are removed.
If birthdays were not already imported, use the separately supplied private
birthday setup JSON: Settings > Restore from a backup > select the private JSON
> Add birthdays. The setup only merges new birthday events and does not replace
your other data. Existing migrated birthdays are not duplicated. Personal names
and dates must never be put in the public GitHub repository. You can also enter
individual birthdays as manual events and turn on Repeat every year.

Add practices and games directly in Coaching for either U11 Premier or U13
Premier. These appear in Calendar and today's schedule, never in the checklist.
Previous coaching notes tied to removed imports remain in Previously saved
coaching notes, rather than being treated as currently scheduled practices or matches.

## Install on iPhone
1. Open your address in **Safari**.
2. Share → **Add to Home Screen** → Add.
3. Open Horizon **from the icon** while online, and only then do the setup. Safari and the icon may keep separate data.
4. Close it fully, turn on Airplane Mode, reopen.

## Backups
Settings → Export backup → **Save to Files** (iCloud Drive is a good place).
Deleting the icon or clearing website data erases your entries. Back up every week or two.
The backup is a plain, unencrypted file. It contains all entries, so opening it can spoil your Wrapped.

## Phone checklist
This release passed Node unit and simulated screen/action tests; actual Safari/iPhone layout and offline installation still need the real-device check below.
- [ ] Icon opens full screen, nothing hidden under the notch or home bar
- [ ] Log each water size, then Undo; select an earlier day and confirm a backdated entry
- [ ] Jump via the dock and All sections; check calendar and gym on the home overview
- [ ] Check the scene/theme at different local times, including night, and after reopening
- [ ] Log both quick places and a typed one; the typed one is suggested next time
- [ ] Verify holidays and birthdays show as all-day events, never as checklist tasks.
- [ ] Add a manual coaching session and a manual checklist task; verify both appear in Calendar, but only the task appears in the checklist.
- [ ] Check off a gym exercise and confirm its muscles highlight; uncheck it and confirm the highlight clears; switch dates and the seven-day view.
- [ ] Save and update daily steps; verify a 10,000-step default and independent totals/goals on other dates.
- [ ] Save a weight and verify it appears immediately in the weight card and history.
- [ ] Confirm the boat illustration is visible offline and the lake still fills.
- [ ] Airplane Mode: fully close, reopen, add an entry
- [ ] Export to Files, then Restore → Merge: nothing is duplicated

## Changing the app
Plain HTML, CSS and JavaScript, no build step. `app.js` screens, `logic.js` dates, `recap.js` annual recaps and daily completion calculations,
`db.js` storage, `plan.js` gym plan, `art.js` scenery, `styles.css` look.
After **any** change, raise `VERSION` in `sw.js`, and add new files to its list. The update appears
after you close and reopen the app (sometimes twice). Test with `node --test tests.mjs`.
Do not put personal details in the code, because the repository is public.

## Living lake
- The original Snoopy and Woodstock red canoe sits beside a blue canoe
  featuring the approved cartoon couple. The adult-sized characters are visually
  balanced by seated height; Woodstock stays small. Each boat gently rocks
  independently at a fixed horizontal position, and both rise with the lake.
- Both boats automatically switch to sleeping poses from 8 PM to 6 AM local
  time, even when the app stays open. The couple closes their eyes and lowers
  their paddles; the original Snoopy and Woodstock artwork uses lowered heads
  and relaxed closed eyelids during the night. Daytime art is untouched.
- No turning, paddling, flying, tapping, waving, hearts or special reactions.
  The sun, moon, time-based colors and water cup work as before.
- Both illustrations are local offline assets. The app includes the cartoon
  artwork only, not the source photograph. Reduced motion disables rocking.
- All other features, IndexedDB storage and backup format remain unchanged.

## Swipeable pages and Calories
- Swipe left/right on the page (not on inputs) to move one section at a time.
  The upper glass tabs are independently scrollable; tap a tab or use the
  bottom arrows. Home keeps its quick hub. The canoe, lake and atmosphere
  appear on each main tab. The Wrapped story keeps its own navigation.
- Calories: choose a meal or Add food, enter the food name, calories, date and
  time. The selected day displays its total and meal subtotals. Tap a food
  entry to edit or delete it. Browse prior dates and see today's total in the
  Home hub. Tap Set daily target to enter your own flexible calorie reference.
  The current daily total, target and difference stay visible on today's page.
  Edit or remove the reference at any time. It does not block any meal,
  reduce later days' targets, or recalculate automatically from weight.
  Past days show recorded intake only. No external tracking or estimates.
  The optional target is saved in local settings and included in backups.
- Calories are ordinary local records and included in JSON backups. Existing
  records, database identity, and data format version are retained.

## Daily completion bar
The slim segmented bar beneath the lake displays a faint Day Progress label and overall percentage. Water and each priority checklist task scheduled today have one segment even before January 4, 2027. From January 4 onward, steps, the entire scheduled workout, and Monday weigh-in (Monday only) also have separate equal-sized segments. Non-priority tasks do not count toward progress. Adding an unfinished priority task today adds an empty segment and recalculates the percentage immediately; future priorities only count on their scheduled date. Rest days omit the workout segment; optional extra workouts are not required. Water, steps and workout segments fill proportionally, while checklist tasks and Monday weigh-in fill when logged/completed. Events, work, birthdays and holidays are never counted as tasks. When a calorie reference is configured, food logging has one segment; completion never depends on calorie restriction or the amount eaten. Weight logging completion never depends on the weight measured. The percentage is the mean of the applicable segment fractions and updates with records and local dates.
Annual totals are calculated only after unlock and only from locally saved records. Averages use logged days/nights, not assumed missing values. Historical goal changes are not reconstructed; step goals are counted where a goal was saved with that record. Trip days are scheduled calendar days, not evidence of actual travel. Weigh-in change is descriptive. No data migration or new storage is required.

## Weekly Calendar
- Calendar displays Monday through Sunday as a single compact vertical agenda, with previous/next-week navigation and a Today shortcut. Select a date or use its plus button, then add an Event, Work shift, Soccer session, or Task.
- Drag an item's six-dot handle to another day. Tapping the handle instead opens a date picker. Multi-day events and trips preserve their duration when moved. Recurring events, public holidays and birthdays are fixed (edit the series directly if needed).
- Work is an event with optional start/end times and location, never a checklist task. Calendar soccer entries are the same U11 or U13 coaching practice/game records shown in Coaching; moving or editing one updates both views, not a copy.
- Overdue unfinished non-priority checklist tasks appear on today's date automatically, even if Horizon was closed for days. Priority tasks remain on their scheduled date unless manually rescheduled; they do not roll over. Completing a task records its effective date; only Home's checklist changes completion. Pending items can be moved to today or a future date. Calendar events do not get checked off.
- The old Calendar goals panel is hidden; previously saved goal records remain in backups. No database migration or deletion is required.
