# Trippin redesign (December 2026)

Trippin is being rebuilt so a plan reads like somebody who knows the place made it, and the app feels like part of the holiday. This file records what was approved, what is built and what is still to come.

## What was approved

The owner approved an interactive prototype on 31 December 2026. Its source is in `prototype/`: `Main.dc.html` (phone), `Web.dc.html`, `PlanRules.dc.html` (how a day gets planned), `Notifications.dc.html` and `Brand.dc.html`. The readable sources are in `prototype/src` and `prototype/boards-src`. Every trip, person and price in them is an example.

Decisions taken with the prototype:

- **Logo:** option A, the Milestone. There is no logo picker in the app.
- **Looks:** three, chosen in Me: **Pop** (the default), Night and Clean, as in SpendLog.
- **The trip page comes first.** The complaint behind the redesign was that places and the itinerary "feel not at all planned properly", so the planner was rebuilt before the screens.
- **No snacks slot.** The planner adds breakfast, lunch and dinner only. A snack can still be added by hand.

## How a day gets planned

The planner lives in `apps/backend/src/modules/itinerary/planner`. It never saves anything itself; `services/itinerary.service.ts` does.

| File | What it does |
|---|---|
| `place-profile.ts` | What a place is (temple, beach, fort, night market…), how long it takes and when it is at its best. |
| `sun.ts` | Sunrise and sunset from the coordinates and the date, and today's date at the destination. |
| `schedule.ts` | `walkDay` gives a list of stops real times and a cost in minutes: driving, waiting, shut doors, late meals, a missed sunset. |
| `order.ts` | The best order for a day: candidates are walked for real, not measured on a map. |
| `allocate.ts` | Shares places over a city's days: places them one by one, then takes corners of the map off the plan and puts them back, up to 80 times, and keeps the best. Nothing is random, so the same trip gives the same plan. |
| `meals.ts` | Gives meals a real restaurant that is on the way and open. |
| `pace.ts` | The verdict: Easy, Comfortable, Full, Too much, or Needs a fix. |
| `change-day.ts` | "Change this day": best order, sleep in, less driving, fewer stops, more beach time, spend less. |
| `fits.ts` | Where an idea or a stop would fit, on every day, and why not. |
| `review.ts` | The plan check, with fixes that were tried before they are offered. |

Rules every generated day keeps:

- One area a day; sights within 1.5 km of each other share a day.
- Starts and ends at the stay. Back by midnight.
- Breakfast from 7, lunch from 12, dinner from 7 pm, at a real place when one is known.
- One stop is timed for the sunset when there is somewhere to see it. Everything else moves around it.
- Dinner comes before the bar. Forts, beaches and lanes are seen by daylight.
- The first day starts after a booked flight, train, bus or ferry gets in. The last day ends in time for the one home: 3 hours before a flight, 1 hour before a train or ferry, 45 minutes before a bus.
- Nothing on a day it is shut, or too late to see it properly.
- Times on the five minutes. Visit lengths by kind of place, not a flat 90 minutes.
- Night markets and bars wait for the evening and never move the rest of the day.
- "Plan by best times" may start a day earlier (never before 7) to reach a far-away first stop while it is at its best. It never starts a day later.

What a person did is kept: pinned stops, stops added by hand, booked times, chosen restaurants, chosen lengths. A restaurant the planner chose (`autoPicked`) may be replaced when the day changes and it is no longer on the way.

Plans made before this change are not touched until someone edits them or taps "Plan it again" in the plan check.

### API

Everything is additive. `GET /trips/:id/itinerary` and every change (`POST /trips/:id/itinerary`) now answer with `review` next to `itinerary`; the offline download has it too.

- `review.days[]`: `verdict`, `visits`, `driveMinutes`, `km`, `startMin`, `endMin`, `sunrise`, `sunset`, `issues[]`, `gaps[]` (free time, with an idea that fits), `arrival` (`title`, `type`, `at`, `ready`) and `home` (`title`, `type`, `at`, `leaveBy`) when a ride is booked, `changes[]` (which ready-made changes to offer).
- `review.checks[]`: `title`, `detail`, `level` (`bad`, `warn`, `note`) and maybe `fix`. A fix is sent back as it is to `POST /trips/:id/itinerary`, except `action: "open"`, which names a screen.
- `GET /trips/:id/itinerary/fits` (all ideas), `?placeId=` or `?stopId=`: the days each fits, best first. `?insteadOf=<stopId>`: ideas that could take that stop's place.
- `GET /trips/:id/itinerary/change-preview?dayNumber=&change=`: before and after, nothing saved.
- New actions: `changeDay` (`dayNumber`, `change`), `setDayStart` (`dayNumber`, `time` or null) and `swapStop` (`dayNumber`, `stopId`, `placeId`).
- `GET /trips/:id/itinerary/late-preview?dayNumber=&time=HH:mm&fromStopId=&skipStopId=`: the rest of a day when you set off for a stop at that time. `lines[]` has each stop's time before and after and what goes wrong; `skip` names the one stop worth leaving out, and whether that saves the sunset. Nothing is saved.
- `replanFromNow` (`dayNumber`, `time`, `fromStopId`, `skipStopId`) applies it. What came before `fromStopId` stays as it was, and it can be undone.
- `GET /passport?today=yyyy-mm-dd`: every place ticked off, a page for each trip, and totals (places, km on foot, meals out).
- `PUT /profile/notifications` (`voice`, `crewPush`): how the server's notifications talk, and whether news from the crew reaches the phone.
- `leaveDate` on a city is worked out from the next city's dates and never stored; nights are counted with it.
- The offline download also has `people` (`id`, `name`, `avatar`, `role`), and `photoName`, `kind` and `minutes` on each place.
- New fields: `autoPicked` and `forSunset` on a stop, `startTime` on a day.
- Successful answers now also carry `message` when there is one.

Planning a trip may search Google for restaurants near meals that have none (at most 8 searches each time, on the trip owner's key).

## Travelling

- **Today** (`/trip/:id/today`): the next stop, how long until you leave or have to be there, and one button. "We're here" is kept on the phone only and forgotten when the app closes. Leaving a place stamps it; a meal is just ticked off.
- **Running late** counts from when the plan had you leaving, never earlier than now, and needs a connection.
- **The clock is `clockNow`** in `shared/widgets.dart`, so tests can put themselves on a trip's own day.

### Notifications

The phone plans its own (`data/reminders.dart`, words in `data/voices.dart`), so they arrive with no signal. They cover trips saved on the phone. The server words the crew's news (`notify.service.ts`). Both know the same voices: Mix, Cheeky, Hinglish and Coach. Mix picks a voice for each kind of news, and the same news always gets the same line.

| Kind | When | Switch in Me |
|---|---|---|
| Time to leave | 0 to 30 minutes before, as set in Me; an hour before you leave for a booked ride | Time to leave |
| Morning plan | 45 minutes before the first stop, or 8:30 pm the evening before an early start | Morning plan |
| Sunset | An hour before, on days with a sunset stop | Sunset nudge |
| Countdown | 30, 7, 3 and 1 days before, at 10 am | Countdown |
| Crew news | When it happens | News from the crew |

Between 10 pm and 8 am only "time to leave" may sound. Reminders use the phone's own time zone.

## Build stages

1. **The planner and its API (built).**
2. **The phone's new look (built):** the three looks, fonts, logo and icon, shared widgets, Home and Me.
3. **The phone's trip page (built):** Plan (whole trip, and a day with its map, sky bar, timeline, dragging and "Change this day"), Places, the stop sheet, Booked, Crew and Pack.
4. **Travelling (built):** Today, "running late", passport stamps, and notifications with voices.
5. **The web app.**
