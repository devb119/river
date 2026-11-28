# The River · Poker Club Analytics

The River is a private poker club ledger. It uses the session worksheet as the source of truth and recalculates the standings, player records, comparisons and insights from individual results.

## Run locally

Use Node.js 22 or later and npm.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open the loopback URL printed by Vite. The first visit loads the verified local seed if `history.private.json` is available. Subsequent edits are stored in this browser. The application also starts with an empty ledger when the seed is absent.

The River is the default club name. Settings can change the club name, logo, theme, display unit, accounting tolerance and default date range. Profiles support initials or custom images, nicknames, per-player colours and manually recorded observations.

## Import and export

Use **Data management → Browse files** or drag a workbook, CSV or JSON backup onto the upload area. Preview the records, select the worksheet and map the date and player columns. The original workbook is recognized by the **Daily Input** worksheet and **Ngày chơi** heading. CSV dates use YYYY-MM-DD and player columns contain signed amounts. Empty cells are skipped and an explicit 0 records a break-even appearance.

Merge preserves existing records, recognizes matching session IDs and matches equivalent rows by occurrence count. An incoming ID with different results blocks the merge. Replace requires explicit confirmation. Use the complete JSON backup to preserve profile information, notes and settings. Excel and CSV carry the raw session ledger, session order, stable session IDs and source accounting metadata.

To seed local development directly from the original workbook:

```powershell
npm.cmd run import:workbook -- "C:\path\to\poker_win_loss_tracker_by_person.xlsx"
```

The command prints a reconciliation and writes the ignored `history.private.json` file at project root. The development server provides the seed only on loopback. The production bundle contains no club results. In a browser that already has a saved ledger, use Data management to restore the generated JSON when you intend to replace the saved data.

Verification details are in [Migration verification](docs/migration.md).

## Statistics

| Measure | Definition |
| --- | --- |
| Participation | Any numeric entry, including zero. A blank cell creates no result. |
| Win rate | Wins divided by wins plus losses. Undefined when every recorded result is break-even or the sample is empty. |
| Average and median | Calculated from all recorded appearances, including break-even. |
| Average winning and losing results | Mean of strictly positive or strictly negative session results, respectively. |
| Profit factor | Sum of wins divided by absolute sum of losses. With wins and zero losses, the display is infinity. With no wins or losses, the ratio is undefined. |
| Maximum drawdown | Greatest cumulative decline from a previous peak, with the initial balance set to zero. |
| Volatility | Population standard deviation across recorded results. |
| Streaks | Consecutive wins or losses in a player's own history. Break-even resets the streak and missing appearances are skipped. |
| Recent windows | Last 5, 10 or 20 recorded appearances within the selected period. The rolling chart uses only full windows. |
| Financial movement | Sum of absolute results. Measures recorded financial movement rather than buy-in or Pot size. |
| Accounting | Positive plus negative results. A row balances when the absolute difference is within the configured tolerance. Default tolerance is 0.0001. |
| Radar | Six observed measures min–max normalized to the club cohort for the selected scope. Equal values across the cohort score 50. Missing values have no score. |

Sessions sort by date, then session order, then stable ID. Date ranges are inclusive. Month-to-date and year-to-date use the device's calendar, and trailing 3- and 6-month ranges roll back from today, clamped to the final valid day of the starting month. Financial results are preserved as numeric values and rounded for display. Shared-session comparisons report whole-table outcomes for the selected players. Player observations are manual. Financial results alone cannot establish playing style or poker skill.

## Architecture

- `src/domain/` contains the raw data model, statistics, insight rules, formatting and workbook transfer.
- `src/data/` provides local persistence and the Supabase adapter.
- `src/ui/` contains Radix-backed UI primitives and Recharts visualizations.
- `src/pages/` contains React Router pages for club, profiles, comparisons, sessions, import/export and settings.
- `supabase/migrations/` defines a single private club, membership roles, relational data and access policies.
- `scripts/` contains workbook migration and browser checks.

The insight engine consumes a player's calculated statistics and returns labeled evidence blocks. The `InsightEngine` interface can support an optional summarizer while retaining the raw statistics as its input.

## Supabase and deployment

1. Create or choose a Supabase project. Run [001_club.sql](supabase/migrations/001_club.sql) using the SQL editor or the Supabase CLI.
2. Invite account holders in Supabase Auth and grant each account a role using its Auth UUID. For example, run this as the project owner with the actual UUID:

   ```sql
   insert into public.club_members (user_id, role) values ('<auth-user-uuid>', 'admin');
   ```

   Use `member` for read access. Authenticated accounts without membership receive no club data. Only administrators can modify club data. The write RPC makes related changes in one transaction and rejects stale revisions.
3. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the project URL and the publishable or anon key. Use `VITE_REQUIRE_SUPABASE=true` for deployments that should require cloud configuration.
4. Configure the deployed origin in the Supabase Auth Site URL and redirect allowlist. Deploy the output of `npm run build` from `dist/` with SPA history fallback to `index.html`.
5. Sign in as an administrator and import the source workbook or restore the verified local JSON. Confirm member and administrator access with separate accounts.

Keep the service role key out of Vite variables. The local seed and source workbook are ignored by Git and excluded from the hosting bundle. A static deployment built without Supabase settings starts with an empty browser-local ledger.

## Tests and browser checks

```powershell
npm.cmd test
npm.cmd run build
$env:RIVER_SOURCE_WORKBOOK = "C:\path\to\poker_win_loss_tracker_by_person.xlsx"
npm.cmd test
```

The workbook environment variable enables the baseline reconciliation test. To repeat the desktop and mobile checks, seed local development, start Vite and run:

```powershell
$env:CHROME_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
node scripts/visual-qa.mjs
```

Screenshots are written to the ignored `.qa/` directory because they contain private financial history.

