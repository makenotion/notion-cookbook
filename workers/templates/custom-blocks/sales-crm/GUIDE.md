# Sales CRM

Use this block to run a sales standup from a Deals database. The pipeline
shows the value of each stage, and the follow-up queue shows who owes the
next action. Totals update as you filter by owner or search. To keep
trends across sessions, [set up the Deal history automation](#set-up-the-deal-history-automation).

## Try the sample locally

Use Node.js 22.23.4 or newer, npm 10.9.9 or newer, and the
[Notion CLI](https://developers.notion.com/cli/get-started/installation).
From the template directory, run

```sh
npm install
ntn workers customblocks dev
```

Open the shell URL printed by the CLI. No environment variables, credentials,
or deployment are needed for the local sample. The shell starts with 54 fictional
deals, including 10 open opportunities worth $250,100 and 44 closed deals.
Refresh to reset the sample. The clock is fixed to December 18, 2026, so you
can repeat the same period comparisons. With real Deals pages the block uses your
local calendar date.

The dev shell connects both sample files. It reads the 112 example snapshots in
`data/worker_history.json` without running a workspace automation. The shell remembers
new closes until reload. To simulate a past close, edit the date of a stage
change in that file, keep its relation to the same deal, and reload the sample.

1. Choose **My deals** and open **Follow-ups**. Start with overdue deals,
   then check for missing dates or next steps.
2. Open **Fieldwork**, update the next step and follow-up date, and save.
   Switch back to **All owners** to plan handoffs.
3. Drag a deal to **Proposal** or open the deal and change **Stage** using
   the keyboard. Mark it **Won** and check the **Closed** tab.
4. Use **New deal** to enter a new account, contact, value, and owner.

### Navigate with the keyboard

- Use **Tab** to reach the active view. Use **Left** and **Right** to switch
  between **Pipeline**, **Follow-ups**, and **Closed**.
- Press **Enter** on a deal to edit it. Open **Stage** or **Owner**, type to
  find an option, then press **Enter** to select it. **Escape** closes the
  open menu first. Press it again to leave the editor without saving.
- In **Follow-ups**, open a calendar button and tab through the date to
  reach the shortcuts. Use the arrow keys to choose a date and **Save** to
  confirm. The confirmation appears briefly and is announced to screen readers.

## Read the three summary cards

**Open pipeline** sums open deal amounts. **Needs attention** counts open
deals that are overdue, due today, or missing a next step or date. The caption
counts each of those deals once. Overdue and due today take priority. The rest
are grouped by missing owner, date, or next step, in that order. **Closed
won** sums won deal amounts. Hover over a chart or focus it and use the arrow
keys to inspect earlier values. The large number always shows the current total.

For each of the last 13 local calendar days, the block uses each deal's most
recent snapshot by the end of that day. Follow-ups become due as the calendar
advances, even on days with no edits. Today's point always comes from Deals.
The owner filter uses the owner at each point in time. Search selects deals
by their current text. The chart only includes deals you can still read.

Without a connected history database or a complete day of records, the cards
show **Now**, then **This session** after a change. This fallback keeps up
to 30 observations in memory, uses current filters, and resets on reload.

## Set up the Deal history automation

This step is optional. Configure it once per team in Notion. The block has
read-only access to history, so opening extra copies cannot duplicate entries.
A workspace member on a paid plan needs full access to Deals and permission to
add pages to Deal history. See [Notion's database automation guide](https://www.notion.com/help/database-automations).

### Create the history database

Create **Deal history** alongside **Deals**. Limit access to people who may see
the copied values, including past amounts and owners. Sharing the history database
can expose those values independently of the original deal's permissions.

Rename the title column to **Stage**. Add the other columns below. The last
column shows what to set in the automation action. Select **Trigger page**
and its properties in the action picker or formula editor. The names in the
table stand for the editor's property tokens.

| History column | Notion type               | Value for the new row                                 |
| -------------- | ------------------------- | ----------------------------------------------------- |
| Stage          | Title                     | `format(Trigger page.Stage)`                          |
| Deal           | One-way relation to Deals | The trigger page itself                               |
| Captured       | Created time              | Set automatically by Notion                           |
| Amount         | Number, USD               | The trigger page's Amount                             |
| Owner          | People                    | All owners from the trigger page                      |
| Follow-up      | Date                      | The trigger page's Follow-up, including an empty date |
| Has next step  | Checkbox                  | `!empty(trim(Trigger page.Next step))`                |

Copy the values into the new row. A rollup would change old snapshots when a
deal changes. Only the checkbox is needed for the next step, so the history
doesn't store notes, contacts, or email addresses. See
[formula syntax](https://www.notion.com/help/formula-syntax) and
[handling empty dates](https://www.notion.com/help/common-formula-errors).

### Record each change

1. In **Deals**, open **⚡ → New automation**. Name it **Record deal history**
   and apply it to the entire database, including closed deals.
2. Choose **When any triggers occur**. Add **Page added**, then separate
   **is edited** triggers for **Stage**, **Amount**, **Owner**, **Follow-up**,
   and **Next step**. This catches changes in either direction, including clears.
3. Choose **Add page to → Deal history** and set the new page's properties
   using the table above. Leave **Captured** alone. Save the automation.
4. In the block's **Data access** settings, bind **Deals** and **Deal history**
   to their respective databases and map the columns. The history relation
   must point to the same Deals database the block reads.

### Seed existing deals and verify

New triggers only record future changes. For a database with existing deals,
add a temporary **Capture baseline** checkbox to Deals. Add another trigger
to the same automation for that checkbox becoming checked. Check it on one
existing deal and verify its history row. Then check it on the remaining deals
in batches, including won and lost deals. Once each deal has a row, remove
the temporary trigger, then the checkbox. This starts coverage today.

Create a test deal, change its amount in Deals, then move it to **Won** from
the block. Wait for a new history row after each action. Check that the first
amount stayed unchanged and each row points to the same deal. Also try clearing
a follow-up. Notion can group edits within about three seconds. Changes from
another automation do not trigger this one. If another automation changes
tracked fields, add the same history action there and verify the saved values.

### Coverage limits

The block reads the latest 999 history rows. It shortens the chart if an
existing deal lacks a snapshot for part of the period. A new deal contributes
only from its creation day onward. If a baseline has fallen outside the
query, repeat the baseline step to start coverage again. If a day has several
edits, only its final state contributes. Missing edits while an automation is
paused cannot be recovered from the current totals.

## Read the pipeline funnel

The thickness of each segment shows the number of open deals. The default
**In stage** view matches the deals in each board column. **At or beyond**
includes that stage and every later open stage. For example, Proposal includes
deals in Negotiation in this view.
Dollar totals follow the same rule. Both views use the current filters and
exclude won, lost, and unrecognized stages. The funnel is a snapshot of open
deals and does not measure historical conversion.

## Plan follow-ups

A red dot on **Follow-ups** means at least one open deal matching the current
owner and search filters is overdue. Select the overdue summary or a day in the
chart to narrow the list. Select it again to clear the filter. The overdue amount is the sum of
open deal values with past due follow-ups. The chart counts scheduled dates
from today through the next six days, including deals that still need a next step.

Use the calendar icon on a row to set a date, then choose **Save**. This updates
only the follow-up date. It does not log a completed activity or send a reminder.

## Compare closed deals

**Closed** lists won and lost deals together, most recent first. Select a row
to edit it. **All outcomes** filters just the list. Search and owner filters
apply to both the list and the chart.

The solid line shows cumulative won value through today. The dashed line
covers the same part of the previous period. **Month** is the default.
**Week** starts on Monday. **Quarter** and **Year** follow the calendar.
When months have different lengths, the comparison ends at the earlier
available day or at both month ends for a finished month. Hover or focus the
chart and use the arrow keys to inspect totals. Yearly comparisons use monthly
points. The win rate counts wins divided by all wins and losses in the period.

The report uses the current amount and owner of each closed deal. It finds the
most recent transition into the current outcome in **Deal history**. Corrections
to other fields preserve the date. Reopening a deal removes it from the report
until it closes again. A deal created as won or lost can use a snapshot from
its creation day. An already closed deal with only a later baseline has an unknown close
date and stays in the list, outside the comparison.

The chart uses the available history and omits the previous period when
recording started too late. Percentage change requires a positive previous
total. See [coverage limits](#coverage-limits) for the query window.

## How the team data works

Each opportunity is a page in the Deals data source. The block requests read,
insert, and update access to that source and workspace user read access for the
owner picker. It does not send email or request access to workspace member
email addresses. Contact emails are stored on the deals themselves.

| Property  | Notion type | Use                                                  |
| --------- | ----------- | ---------------------------------------------------- |
| Deal      | Title       | Account or opportunity name                          |
| Stage     | Select      | Lead, Qualified, Proposal, Negotiation, Won, or Lost |
| Amount    | Number      | Deal value in USD                                    |
| Owner     | People      | Responsible teammate                                 |
| Contact   | Text        | Customer name                                        |
| Email     | Email       | Customer email                                       |
| Next step | Text        | Concrete action to take                              |
| Follow-up | Date        | Due date for that action                             |

In Notion, use **Open in Notion** on a saved deal to keep meeting notes and
comments on its page or manage multiple owners. The editor saves only changed
fields. When a teammate changes the same field while the editor is open, the
block asks you to reopen the deal before overwriting their change. This check
uses the latest received update and does not lock the row.

The block reports when the query has more than 999 rows or when rows have
inaccessible fields. Totals and search cover the loaded, readable deals only.

## Adapt and check the template

- Change the database contract and grants in `src/index.ts` and the local
  fixtures in `data/worker_deals.json` and `data/worker_history.json` together.
- Change daily history in `blocks/sales-crm/src/dealHistory.ts`. Keep the
  automation's copied fields aligned with that reader.
- Adjust close dates and comparison periods in `blocks/sales-crm/src/closeHistory.ts`.
- The block uses Base UI for interactive controls. Adjust their appearance
  in `blocks/sales-crm/src/style.css`. Check the editor and date picker in a
  narrow block as well as a full-width page.
- Edit stages and follow-up grouping in `blocks/sales-crm/src/model.ts`.
  Keep the select options in the database aligned with the stage names.
- Change the currency display in `blocks/sales-crm/src/Crm.tsx` and update the
  amount label in `blocks/sales-crm/src/Editor.tsx` if your team uses another currency.

Run the offline checks and build both parts from the template directory.

```sh
npm run check
npm test
npm run build
(cd blocks/sales-crm && npx vite build)
```
