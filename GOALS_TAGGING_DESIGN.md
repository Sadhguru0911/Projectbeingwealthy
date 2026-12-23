# Goals follow real money: tagged holdings (backlog 787)

Status: BUILT 16 Dec 2026 on the goal page. Agreed with the person the same day. Create goal step 2 and the Retirement page are still to move (backlog 782, 788).

## 1. The idea in one paragraph
A goal's progress is the value of the holdings tagged to it, not an estimate from the whole portfolio and not a promise of monthly instalments. The goal starts the day it is made. Tag what you already hold; if you hold nothing yet, the goal says what you need to put in (a monthly amount, a lumpsum today, or a mix) and you tag the new investment once it shows up in your next statement. When a newer statement arrives the tagged holdings change value and the goal shows ahead, on track or behind, and by how much, from today.

## 2. Decisions (16 Dec)
1. A holding can be split between goals by percentage; the whole holding is the default. The shares of one holding across goals never exceed 100%.
2. Achieved or Archived releases the goal's tags (and its old set-aside amount). The page says so before Save. Investments are not touched.
3. "Monthly amount you plan" stays as an optional intention. It is the plan the chart draws; the verdict starts from the tagged value.
4. Archived is a fourth status (Active, Paused, Achieved, Archived). Archived goals show under a toggle at the bottom of Goals and are left out of "Can you afford all of it?".
5. Everything the app tracks can be tagged: market holdings, and every Other Investment account (deposit, PF, gold, property) as one line.

## 3. Data (all additive and optional; no migration)
- Allocation (DATA_MODEL.md 3.5): new optional `share`, a number above 0 and up to 100 (percent). Absent means the whole holding. The allocation's `accountId` is the holding's key, as before; an Other Investment account is keyed `acct:<account id>`.
- The screens' goal reads allocations as `assignedInstrumentKeys` (the keys) and `assignedShares` ({key: percent}, only for a part of a holding).
- Goal state gains `archived`. Goal gains `lumpsumPlanned` (money the person plans to put in today; a plan, never counted as money held).
- The version 2 backup carries all of it as it is. `sipStartDate` is no longer written by the goal page; goals that have one keep it.

## 4. Reading a goal
- Tagged goal: money today = sum over its tags of (holding's current value x share). Those market holdings come out of the pool the untagged goals draw from, so nothing is counted twice.
- Goal with no tags that was made before this change: keeps its earlier estimate from the whole portfolio and says "Nothing is tagged yet, so the figure is an estimate"; it is never changed silently.
- New goal with no tags: nothing counted except the lumpsum planned for today.
- Achieved or archived goal: counts nothing (it has let go).
- Path, verdict and fixes are worked out from today's money: `projectedValue` with the monthly amount, `monthlyUnder` (monthly needed), `lumpsumUnder` (lumpsum needed alone, or on top of the monthly amount).
- It is a rolling reading: no history or start date is needed; each new statement resets "today".

## 5. Screens
Goal page: "Money for this goal" (tagged list, share slider, remove, picker), a line saying exactly what is being counted, "Put in today (new money)" slider beside "You put in each month", fix "Put in ₹X today, nothing monthly", status choices incl. Archived with the release note. Older cards (emergency, short-term, retirement, no-plan) have Archive too.

## 6. Not done (backlog 788)
Tagging on Create goal and the Retirement page; Ask bundles read Other Investment tags; near-term picker is whole-holding only; Home prompt "is this new holding for a goal?"; a planned-vs-actual comparison; DATA_MODEL.md 3.5 to be updated with the allocation share (the doc is too large to patch in place from here; this note holds the change until then).
