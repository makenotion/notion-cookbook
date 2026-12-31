# Forecast sprint capacity

Can this team finish 60 points in three sprints? Read completed sprints once
and run the forecast locally. The snapshot keeps the point totals, target
and sprint count. Page IDs and titles stay out of the file.

## Try ten sample sprints

Use Node.js 22.23.4 or later and npm 10.9.9 or later. From this directory,
install the dependencies and run the offline example. No Notion account is
needed for this path.

```sh
npm install
npm run sample
npm run forecast
```

The sample writes `sprints.json` once. Repeat just `npm run forecast` to read
it again. Expect **5,235 of 10,000** trials to reach 60 points. At least 80%
of the trials delivered **47 points** or more.

Each trial draws three completed sprints with replacement and adds up the
points. This assumes comparable team size, sprint length and way of estimating.
A few unusual sprints can shift the answer. Treat it as a planning estimate.

## Read a Notion data source

Start in a fresh copy with no `sprints.json`. Install the same dependencies.
Use a test database with one row per sprint for a single team. Share it with
an integration that has **Read content** access. Give each row a **Completed**
checkbox and a **Points shipped** number. Check 6–100 completed sprints.
A zero counts. An empty value stops the import.

Copy `.env.example` to `.env`. Set `NOTION_API_KEY` and `NOTION_DATA_SOURCE_ID`
to the integration token and data source ID. Keep the token private.

```sh
npm run snapshot
npm run forecast
```

Only `snapshot` contacts Notion. It queries active completed pages with
`filter_properties` for just the number field and makes no workspace changes.
It rejects partial results. If a second page is needed, narrow the source
to comparable sprints before taking the snapshot. Keep the file private.

## Run a longer forecast in a separate process

Keep the small example inline. For a simulation that outlasts a request,
try saving and finishing one local job. This optional exercise uses only
the synthetic example. Use Node 24.24.0+ on 24.x or 26.15.1+ on 26.x, npm
11, Bash or Zsh, tar and shasum.

Already tried to save this exercise? Skip setup. In the original isolated
environment, check the same input and function first. Then
[finish the saved forecast](#finish-a-saved-forecast).

```sh
node first-job/worker.mjs confirm sprint-1 < sprints.json
```

### Save a fresh request

Use a separate disposable environment with a private disk, no credentials
and no access to your home directory or checkout. A new folder alone
doesn't isolate a program. Copy in only the reviewed `forecast.ts`. Never
bring in `.env`, a real snapshot or access to a Notion workspace.

Download the pinned First Worker package without running it. Check the
archive before unpacking. Stop on any error or digest mismatch.

```sh
npm pack --ignore-scripts @primitivesystemsdev/first-worker@0.85.0
file=primitivesystemsdev-first-worker-0.85.0.tgz
echo "961ad2590e6d13f4f21b85e995236fa7866b35753359ce1527afec980744bdf0  $file" | shasum -a 256 -c - &&
  tar -xzf "$file"
```

Disconnect the environment from the network. Review the unpacked code,
including `package/examples/first-worker.mjs` and its imports. Only if you
trust it, recreate the ten sample sprints and run the generator.

```sh
echo '{"shipped":[0,13,16,19,20,20,24,25,27,31],"target":60,"sprints":3}' > sprints.json
node package/examples/first-worker.mjs --init --from './forecast.ts#forecast'
```

Review `first-job/job.json` and the generated worker. Skip the generator's
demo. Save the sample once.

```sh
node first-job/worker.mjs request sprint-1 < sprints.json
```

### Finish a saved forecast

For `pending`, run the worker once. For `succeeded`, skip to the result.
Read the status even after a successful command. On `conflict` or an
error, stop and check the original files and queue.

```sh
node first-job/worker.mjs work-checked sprint-1 < sprints.json
```

Read the saved answer against the same snapshot.

```sh
node first-job/worker.mjs result-checked sprint-1 < sprints.json
```

The result should match the direct calculation. You can close the terminal
and repeat just the result command. Never resubmit to check progress.

## Adapt and test

`index.ts` selects the source. Change the target and horizon in `history.ts`
before saving a fresh snapshot. `forecast.ts` contains the seeded simulation.
Run `npm run check` and `npm test` to check the types, query boundaries and
forecast offline.
