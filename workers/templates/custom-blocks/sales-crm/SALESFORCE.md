# Salesforce CRM

The Sales CRM custom block can display the Opportunities database created by
the [Salesforce sync](../../salesforce-sync/README.md). Bind that database to
`syncedDeals` to use the read-only view. With `syncedDeals` unbound, the template
continues to use its editable Deals and optional Deal history databases.

## Prerequisites

Use a Salesforce org with API access and a connected app configured for the
OAuth client credentials flow. Its integration user needs read access to
Accounts, Opportunities, and the fields queried by the sync. Follow the
Salesforce sync guide to configure its My Domain URL, client ID, and client
secret as Worker secrets. Do not put secrets in the custom block or database.

The combined setup uses five capabilities: the Salesforce template's two
incremental syncs and two daily reconciliation syncs, plus the CRM custom block.
It requires sufficient capability allowance in the workspace.

## Connect the database

Deploy the Salesforce sync and complete Accounts before Opportunities so account
relations can resolve. Deploy this CRM template, then bind the Opportunities
database to `syncedDeals`. Map the fields by their names and types:

| Key         | Salesforce database property | Type     |
| ----------- | ---------------------------- | -------- |
| `name`      | Name                         | Title    |
| `stage`     | Stage                        | Select   |
| `amount`    | Amount                       | Number   |
| `owner`     | Owner                        | Text     |
| `closed`    | Is Closed                    | Checkbox |
| `closeDate` | Close Date                   | Date     |
| `won`       | Is Won                       | Checkbox |
| `link`      | Opportunity Link             | URL      |

The Notion gallery MVP automates those installations and mappings after the
user supplies Salesforce credentials. It depends on this version of the CRM
template being available to the template installer.

## Behavior and limits

The view preserves Salesforce stage names and uses Is Closed and Is Won for
filters and totals. Make edits in Salesforce; the block grants only page reads
for `syncedDeals`. The sync imports changes every five minutes and reconciles
deletions daily. This is a one-way import, not writeback.

Use a single-currency org for this MVP. The imported Amount has no currency
code, and the view does not convert currencies. The view displays at most 999
opportunities and warns when more results exist. Rows with inaccessible or
incorrectly mapped fields are omitted with a warning. Links open only HTTPS
Salesforce My Domain URLs.

## Verification

Run `npm run check`, `npm test`, and `npm run build` from this recipe directory.
Offline tests cover Salesforce field conversion, restricted properties, and
external opportunity links. A live import additionally requires Salesforce
credentials and an org containing Accounts and Opportunities.
