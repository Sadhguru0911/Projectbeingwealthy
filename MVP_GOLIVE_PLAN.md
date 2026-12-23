# MVP go-live plan: what must be finished before real users (backlog 758; 10 Dec 2026)

Docs only on 10 Dec. No code was changed then. Built from V5_SCOPE.md, DATA_MODEL.md, backlog 599 (the 24 Nov umbrella) and a check of the code at 0.9.18.1. Step 1 (A1 and A2) was built on 11 Dec: see section 6.

**The rule behind this list (the person, 10 Dec):** once users have data, nothing may force them to move it to a new shape. So everything that changes what is stored goes first. Overarching goal stays: least friction for the person using the app.

**What "no migration" can and cannot mean.** We can promise that the stored shape is final for the MVP, so the first users never carry data from an older shape. We cannot promise the shape never changes again. So the plan also builds one safe path for the change we cannot foresee (section 3, item 1): the app opens an older book by itself, keeps a copy first, and can put it back. Without that, any later change is a migration the person has to live through.

## 1. Where the data model stands today (checked in the code)

| Area | State |
|---|---|
| Store (people, accounts, holders, documents, events, positions, holdings, instruments, goals, coverage, loan rows, loan terms, loan adjustments, policies, merchants, groups, rules, matches, changes) | Built and in use. Schema version is 1 |
| Bank, card, holdings, loans, other investments, rules and match model, merchant groups, necessity | Written through the store (V5.2 to V5.5, V5.3b to e, V5.7) |
| Loan model (anchor, plan on read, adjustments, EMI period) | Built 5 to 10 Dec |
| **Back up and Restore** | **Still writes a version 1 file** (`buildBackupPayload`, `version: 1`). The version 2 reader exists; the writer does not (backlog 437). **11 Dec: now writes version 2 and Restore keeps a copy first; see section 6** |
| **Old copy of the data** | **Still written beside the store on every save** (`appData`), as a rollback copy |
| **Settings and answers** | **Held whole in `store.app`, not as defined records:** budgets, cash buffer, chats, saved prompts, knowledge store (findings, dismissals, snoozes), household, priorities, profile answers, yearly answers, debt schedules, other investments, merchant links, match keys. Card answers sit under their own key |
| **`legacy` residue** | **Still on every migrated entity** (scaffolding for fields no model definition holds yet, 39 references in the projection) |
| Profile, family, holder link | `people` and `holders` collections and the holder roles exist in the schema; screens and the profile store are not built |
| Goals | The model has target date and plan fields; the goal records are not yet fully moved (V5.8a) |

## 2. The list, in three groups

### A. Must finish before any user: these change what is stored

| # | Item | Backlog | Size | Why it cannot wait |
|---|---|---|---|---|
| A1 | **Back up and Restore write version 2**, with card answers inside, and the file carries the schema version. **Built 11 Dec** | 437 | S | A user's backup is their only recovery (local-first). A version 1 file written to users means every later backup format change hits them |
| A2 | **Safe open of an older book:** a schema version check on load, a chain of small migrations (empty today), a copy of the book kept before any migration runs, one-tap restore of that copy, and a refusal (not a guess) for a book from a newer app. **Built 11 Dec** | 759 | M | This is the answer to "what if we still have to change something". It turns a future change from a migration the person sees into one they do not |
| A3 | **V5.8 Profile and answers store:** household, priorities, profile answers, yearly answers, card answers, knowledge store resolutions and accepted conflicts become defined records (a profile section of the store), not loose keys | 178, 402 | L | These are the person's own answers. Moving them after launch means rewriting every user's answers |
| A4 | **V5.8a Goals:** all goal writes through the store; stored target date, created-on date and plan fields; the card states its rates | 422, 423 | M | Goals are the most personal records. Their stored shape must be final |
| A5 | **(built 14 Dec, see status)** **V5.6 Policies and people:** the policy reader writes the Policy record; a policy's fund value creates the investment-side holding; a person's identifiers (UAN, PAN, date of birth) have a place | 390, 442 | M | Policies are already saved in the app's own shape. Check first what is left (the scope doc is out of date; see section 4) |
| A6 | **V5.9 Cleanup:** every field the `legacy` residue still carries gets a defined field or is deleted (rule library id, library version, edited-by-you, direction, match mode and remark: 555; group members by merchant id: 468; the old stored balance: 354; leftovers: 601, 602, 603), then the residue, the projection and the old copy of the data are deleted | 434, 555, 468, 354, 407, 601 to 603, 643 | M | The residue is stored on every entity. Deleting it later is a migration of every record. It must not be in what new users store |
| A7 | **Hosting address (369):** the address the app is served from, fixed before the first user | 369 | S, a decision | Browser storage belongs to the address. A new address means every user's data is stranded at the old one. The same applies to any later move |
| A8 | **Final check on the person's own book** and on the masked fixture: open each of the person's saved backups in the final build; every figure equal; version 2 backup round trip exact | all | S | The person's own book is the only old data in existence. The launch shape must open it without a tool |
| A9 | **Freeze:** set the schema version for launch, tag the build, record the frozen shape in DATA_MODEL.md | new | XS | After this, any stored-shape change goes through A2 |

### B. Decide now, so a field is defined even if its screen comes later (small)

| # | Decision | My recommendation | Cost now | Cost if left |
|---|---|---|---|---|
| B1 | **Change log of label edits (V5.10, 432, 425)** before or after launch (**DONE 17 Dec**: log and drawer built, backlog 432/425/466/794) | **Before.** The `changes` collection already exists, so it is not a migration, but history cannot be filled in later: every edit before it ships is missing from the Source drawer | M | History gap for every user |
| B2 | **One person, defined as "me"** from first run: a person record, accounts linked to it as holder, so Family (457) and the holder check (454 to 456) are additive later | **Yes, define it now; build the screens later** | S | Every account and policy of every user needs a holder assigned afterwards |
| B3 | **Account status** (active, closed, declared by the person) defined in the schema now for 399, default active | **Yes** | XS | New status later means a default must be set on every account |
| B4 | **Old copy of the data (rollback)**: stop writing it at the end of A6 | **Yes**, after A8 passes. Keeping it doubles what is saved on every change and keeps a second shape alive | included in A6 | Two shapes for ever |

### C. Needed for launch but not data-shaped (can run alongside A)

| # | Item | Backlog | Size | Note |
|---|---|---|---|---|
| C1 | Hosted PDF reading through Google's gateway, so people need no key; every AI call off the person's own key | 37, 600 | XL | The biggest item and not started. Without it a new person must create a key before the first statement is read |
| C2 | Privacy wording and a consent step before the first send to the AI | 595 | S | The header says every number stays on the device; PDF reading sends pages |
| C3 | Feedback: in-app "Tell us" and an opt-in error report | 596 | M | Without it the launch brings no feedback |
| C4 | Read real statements from the common banks and cards; record failures by bank | 598, 505, 461 | M | Several readers (loan summary, statement, EPF, policy, FD, gold bond, brokerage, dividend names) have never run on a live key |
| C5 | First-run failure states; the untested PDF password prompt | 40, 111 | M | Not designed yet |
| C6 | Phone and browser pass: Safari, iOS, Android Chrome (IndexedDB, persistent storage, file picker, backup download) | 597, 357 | M | Safari can clear a site's storage after a spell of not using it; the backup is the protection, so A1 matters most here |
| C7 | What happens when the free reading allowance runs out; what the licence gives | 600, 3, 4 | M | A decision first |
| C8 | **Goals and retirement screens:** the plain-words goal flow, the goal card with status and what-ifs, the retirement planner, the all-goals affordability line (the data fields they need are in A3 to A5) | 761, 762, 765 | L | Designed 11 Dec (GOALS_AND_PROFILES_DESIGN.md). Decisions D1 to D9 answered 13 Dec |

### D. After launch, no migration needed (additive)
389 movements from two holdings snapshots; 392 an uncovered month is not a missed payment; 454 to 457 holder names, the holder check, Family (Premium); 443 hidden fields; 744, 745, 747 help and upload warnings; 751 to 756 Debt tidy-ups; ESOPs (654); 660 money owed to a person; the live-run follow-ups on each reader.

## 3. Order

0. **Reconcile the docs with the code** (S, section 4) and take the four decisions in B.
1. **A1 and A2** first (version 2 backup, safe open). Everything after relies on them, and they protect the person's own book while the rest is built. **Done 11 Dec.**
2. **A3 profile and answers store**, then **A4 goals**, then **A5 policies and people** (each ends with the same check: figures identical, version 2 round trip exact).
3. **B1 change log** and **B2, B3** (if you agree).
4. **A6 cleanup**, last of the data work, because it deletes what the earlier steps replaced. Then **A8**, **B4**, **A9**.
5. **Alongside, from today:** A7 (the address), C1 to C7. C1 has the longest lead time; the rest of the list should not wait for it, but launch does.

## 4. Things I found that need correcting in the docs (not done; each is a docs change)
- Backlog 620 says "no code yet" and 693 and 703 say "not built"; the build history shows 620's steps 1 to 4 built and the loan anchor, plan, adjustments and ties built (5 to 10 Dec). V5_SCOPE's V5.5 row says "nothing of it is built".
- Backlog 662 (coverage view) says in progress; the view is built (C1 to C4).
- The go-live list in claude.ai is stale (backlog 644); 599 is the live list and this doc replaces its order.
- I did not re-verify V5.6 and V5.8a against the code beyond the facts in section 1. Sizes for A4 and A5 are provisional until step 0 is done.

## 5. Risks
1. **A3 is the largest data change left** (the person's answers). It is built on the same translator and the same round-trip test as V5.1, which has held on every real book so far.
2. **Deleting the residue and the old copy (A6, B4)** removes the rollback. It is done last and only after A8 passes on every saved book.
3. **C1 is outside the app** (Google project, billing, rate limits). It sets the launch date, not the data work.
4. A reader run on a live key can still reveal a missing field (for example an identifier a statement prints that no record holds). C4 is placed so any such field is added before the freeze (A9), not after.

## 6. Step 1 as agreed and built (11 Dec; backlog 437, 759, 760)

**Order agreed 11 Dec:** safe open first (it does not depend on the shape of the data and protects the book while the later steps rewrite how it is stored), then the version 2 backup written as a straight copy of the store (so fields added in later steps travel in it without rework), the missing pieces (the card answers) added as they move in at A3, and one full check at the end (A8).

**The five design answers (approved 11 Dec, "go with your recommendations"):**
1. **Where the safety copy lives:** inside the browser's own store beside the book, one copy, replaced by the next. No download is asked for. The catch, stated to the person where it matters: if the browser's site data is cleared, the copy goes too, which is why the backup reminder stays.
2. **What the person sees when an update changes their data:** a notice on opening that says what was done, why, and how to go back (backlog 759).
3. **How to go back:** one button, "Go back to earlier copy" (under Settings in the new view, in the top strip in the classic view). It asks once, puts the copy back, and keeps what it replaced so going back can be undone.
4. **Restoring a backup file:** replaces everything, after keeping what was there. The question says so; afterwards a notice offers Undo restore. If the copy cannot be kept, nothing is replaced.
5. **A book from a newer version of the app:** not opened, nothing saved over it; a plain screen says what happened and offers a reload.

**Two further decisions (11 Dec, 'keep both'):** the do-nothing 0 to 1 link in the migration chain stays (it lets the whole update path be tested before a real change exists); the Go back button stays as built after an update (going back to a copy kept before an update brings the data up to date again as it opens, so it undoes only what was changed since; its real use is an older build of the app).

**How it was built:** `src/model/migrate.js` (version check and the chain of migrations, 0 to 1 the first link), `src/model/safetyCopy.js` (the one copy), the version 2 writer in `buildBackupPayload`, the load path, Restore and the Go back button in `App.jsx`. Taking a backup is unchanged for the person (same buttons, same auto-backup in Chrome and Edge, same reminders); only the file inside is version 2. Version 1 files are still read.

**Checked:** unit tests (migrate 6, safetyCopy 7, backupV2 11), the new browser test browser-safeopen, the six existing backup browser tests, and the person's six saved backups (13, 16, 26, 27 Oct, 13, 18 Nov): version 1 in, version 2 out, version 2 back in, lists exactly equal. Follow-ups in backlog 760.

## 7. Goals and profiles design (11 Dec; backlog 761 to 765)

GOALS_AND_PROFILES_DESIGN.md and the six-screen mockup answer Step 2 points 6 to 9. What it changes in this plan:
- **A3 status, 13 Dec: built** (data format 2; backlog 767). Done: the 'me' person, primary holder, `ownerId` on goals, `policyholderId` on policies, the eight answer keys held per owner (budgets, cash buffer, profile answers, household, priorities). The family and names answers (768) and the other loose keys (769), first moved to A5 and A6, were done 13 Dec as A3b (data format 3), after the person ruled that everything answered or learned from the profile belongs to the person.
- **A3 (profile and answers store):** every profile answer gets a `personId` (empty means the household); the Person record gains relation, tracked, confirmed, names, ages and identifiers.
- **A3b status, 13 Dec: built** (data format 3; backlog 768, 769, 775, 776). The person's rule, set 13 Dec: what the user answers and what the app learns from the profile belongs to the person; Everyone only adds people up. Done: family and names answers are Person records (the 'me' person is named from the person's own answer); card answers, yearly answers, the knowledge store, chat threads, saved prompts and the snooze are held per person; card answers moved into the book. The two items parked at A3 (768, 769) are closed. Loans, investments and policies are owned through the account's holder, and merchant links and match keys stay app-level (776, to confirm).
- **C8 status, 13 Dec: built** (backlog 761, 762, 772; leftovers 773). The goal flow, the card (verdict, Change, yearly increase, what-if, achieved or paused), the all-goals line and the retirement planner are built and tested; screens use the real arithmetic.
- **A4 status, 13 Dec: built** (backlog 771). Done: the goal's defined fields (amountBasis, rate flags, returnChoice, sipStepUpPct, state, reviewedOn, the retirement block, and the short-goal choices that rode in the residue), goals written through the store with them, true annual rate (764), new goals store target date and flags, the card states its rates and how the figure is worked out. The screens for these are the C8 line above. `forPersonId` was dropped by D7 (the goal belongs where it is created).
- **A4 (goals):** the goal gains ownerId, forPersonId, amountBasis, the two "assumed rate" flags, returnChoice, sipStepUpPct, state, reviewedOn and the retirement block. The arithmetic convention (764) is decided before A4 is built.
- **A5 status, 14 Dec: built** (backlog 454, 455 partly, 777, 778). Done: decisions D10 to D14 recorded; the name matcher (full / partial / no match); the upload asks whose name it is BEFORE importing (own name: filed quietly; partial: "Is that you?"; no match: "not yours, not added"; no name printed: filed under you); a policy goes through the same check on its policyholder; other holders of a joint account kept as text on the account; a person's identifiers have a place; `canAddAnotherPerson()` is false on every plan. 14 Dec, later: the policy is linked to its ULIP fund account (780). Not done: a policy-only fund value (no fund statement) does not create a holding (390); the check covers the single drop zone and the policy reader, not the specific-type upload tabs (778).
- **A5 (policies and people):** the policy gains policyholderId; the holder link gains `primary`.
- **B2 (one person, "me"):** now specified: created by one `ensureSelf` step in the load path; existing books get it in the first real migration link (data format 1 to 2). `cashBuffer` and `budgets` become per owner, a profile or the household (decided 13 Dec, backlog 766).
- **New C8:** the goal and retirement screens, launch quality, not data-shaped.
- The switcher, scope in every calculation and the holder check stay after launch (D5).

