# Goals screens: look, feel and components (extracted from the "Goals redesign v2" mockup)

Source: Design canvas "Goals redesign v2" (https://claude.ai/artifact/1Brbi5GqkeGD7J7jJhvbLe), screens 1 to 6, reviewed 14 to 15 Dec 2026.
Rule: take the mockup's values, never invent new ones. Every colour below already exists in `src/ui/tokens.js` except the five marked NEW,
which are the text-safe and soft shades the mockup needed (all checked for 4.5:1 text contrast on their ground).

## Colours

| Role | Value | Where it is used |
|---|---|---|
| Page ground | `#ECE7DA` (paper) | behind everything |
| Card | `#F9F7F1` (card) | every panel; border 1px `#D3CAB5` (line); radius 14px; padding 20px |
| Ink | `#21262B` | body text, the dark Save bar |
| Soft ink | `#57616B` | helper text, labels, the "You put in" line |
| Teal | `#2E6659` | "Money you would have" line, selected button, positive figures |
| Ochre | `#A8703A` | the goal line, the retirement marker (lines and fills only, never text) |
| Ochre text | `#86571F` NEW | any ochre words ("Goal ₹25.94 lakh", "Changed from") |
| Teal deep | `#1F4A3F` NEW | text on the green tint, fix-button text |
| Good tint | `#E4EFEA` NEW | "On track" pill and banner |
| Warn tint | `#F3E9D8` NEW | "Behind" pill and the fixes panel; its text `#5E3D14` NEW |
| Readout tint | `#F1EDE0` | the "Look at a year" strip, undo banner |
| Gridline | `#E1D9C6` | chart gridlines and row dividers |
| Danger | `#8A2A1C` NEW | Delete only |

A colour never carries meaning alone: the pill says "Behind by ₹8.89 lakh", the chart lines differ in weight and dash.

## Type

- Headings, big figures, card titles: Fraunces 500, tight (-0.01em). Page title 34px; card title 20px; big figure 28px.
- Everything else: IBM Plex Sans 15px/1.45. Labels: 12px, upper case, 0.06em tracking, 500, soft ink. Helper text 13px soft ink.
- Figures use tabular numbers. Money is written in the app's words: ₹8.83 crore, ₹25.94 lakh, ₹10,008. Chart axes use 10 Cr, 5 L, 20k.

## Controls (all at least 44px tall)

- **Slider:** native range input, teal accent, label on the left, value on the right in 600 weight. Years 1 to 40; monthly amount in 500 steps; rates in 0.5 steps.
- **Button choice (segmented):** one rounded box, buttons divided by lines, selected one filled teal with white text, `aria-pressed`.
- **Money field:** white box, 12px radius, ₹ prefix in soft ink, numbers shown with Indian commas, 2px teal outline on focus.
- **Primary button:** teal fill, white text. **Plain button:** card fill, 1px strong line. **Fix button:** white fill, teal border, teal-deep text.
- **Changed value:** the label row shows "Changed from X" in ochre text under the control. Nothing is saved until the dark Save bar's "Save these numbers".
- **Save bar:** sticks to the bottom while something is changed: "You are trying different numbers. Nothing is saved yet." with Undo and Save.

## Chart ("Path to the goal")

- Plot area has a rupee axis on the left (0, 10 L, 20 L ...), a year axis along the bottom ("Now", then calendar years), light gridlines.
- Teal line 3.5px = money you would have, with a faint teal area under it. Grey line 2.5px = what you put in. Ochre dashed 2px = the goal, labelled "Goal ₹25.94 lakh on Dec 2036" on the line.
- Direct labels at the right end of each line ("Money", "You put in") with the end value; labels are kept 34px apart so they never overlap.
- Hover or touch moves a vertical rule and two dots; the "Look at a year" slider does the same from the keyboard. The readout shows money, what you put in, growth earned for that year.
- The retirement chart is the same chart by age: a shaded "Retire at 60" band, a dashed "Needed ₹8.8 Cr" level, a "Money ends at 72" marker, and a dashed grey "Your saved plan" line while something is being changed.
- Two sizes from one drawing: 720 wide on a desktop, 380 wide on a phone, so text stays 12px.

## Layout

- Goals home: title and New goal button; "Can you afford all of it?" bar; a grid of goal cards (min 300px) each with a small chart and a status pill; the card opens the goal.
- Goal page: breadcrumb "Goals / name"; title, type label and status pill; left column (flex 999 1 560px): figures and fixes, chart, split bar, Goal settings; right column (flex 1 1 340px): "Your plan" with every number editable in place. On a phone the columns stack.
- No ₹0 portfolio tiles on the Goals screen.

## Words (unchanged from the agreed design)

"Prices rise each year", "Your money grows each year", "Growth is a guess after fees and tax. It is not guaranteed.", "Price today / Price on the date", "Raise it every year", "Three ways to close the gap", "Nothing is saved yet".

## Create goal (built 16 Dec, `src/goals/WizardPlan.jsx`)

- Breadcrumb "Goals / New goal" with Cancel; title; three step chips (current teal, done pale green with "· done", next beige): "What it is for", "The numbers", "Money for this goal". Emergency, short-term and under-a-year goals have two or three steps and keep their earlier fields inside the same frame.
- "The numbers": left card (flex 999 1 440px): cost field with Price today / Price on the date and its plain line; the "describe it and get a rough estimate" helper; sliders for when, put in today, put in each month; yearly raise choices; prices rise and money grows sliders with the plain line and "our suggestions until you change them". Right card (flex 1 1 420px, sticky): "To reach it you need X a month" (or "On your plan you would have X" once something is planned), verdict pill, path chart with the year slider, cost / price-rise / goal / put in / growth rows, and the three one-tap fixes in a warm box (no fix box when covered).
- "Money for this goal": the holdings tagging card, a recap card (what will be saved, which rates are our suggestions, "The goal starts today"), and the same result on the right. For retirement the optional "put in today" and "each month" boxes sit here instead of a chart.

## Retirement planner page (built 16 Dec, `src/goals/RetirementPage.jsx`)

- Header: "Retirement goal", title, one line of spending / planning age / date, status pill. Four tiles: money needed at the retirement age (with the cushion and its share), what you would have, each month after retiring, how long the money lasts ("past 90", "to age N", or "Not enough"). A line says what is counted (tagged holdings or the typed amount). Warm box with fixes when short: "Save X a month", "Start at X, raise it 10% every year", "Keep X, retire at N instead"; a pale warm note if you have enough at the age but the money ends before the planning age; a green note when covered.
- Chart by age: shaded band from the retirement age, solid teal "Your savings", dashed grey "Your saved plan" only while numbers are changed, dashed ochre "Needed" level from the retirement age, ochre dot "Money ends at N" on the base line, grey dashed cursor with an age slider and the money at that age.
- Three cushion cards (selected one has a teal border and pale green fill) with share, pot and "Lasts until about age N" (and "before 90" when it does not). Then tagging, Goal settings (name, Active / Paused / Achieved / Archived, Delete). Right column "Your plan": age now, retire at (with years to go and the year), plan until, monthly spending, money already set aside, put in today, save each month, yearly raise, the three growth and price assumptions. Save / Undo bar when anything changed.

### Retirement goal without plan details (16 Dec, backlog 792)

- Every Retirement goal uses this page. Without age / retire age / monthly spending it shows a card "Turn this into a retirement plan", the earlier figure and a "Not planned yet" pill; chart and cushions appear once spending is typed; Save replaces the earlier amount by the worked-out pot.

### One retirement goal (16 Dec, backlog 793)

- Create goal: the Retirement type is greyed out while a non-archived retirement goal exists, with "You already have a retirement goal (name). Open it to change it. If you archive or delete it, you can start a new one."
