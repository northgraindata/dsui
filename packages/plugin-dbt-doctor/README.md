# dbt Doctor plugin

Scores dbt projects with [dbt Doctor](https://dbt-doctor.northgraindata.com).
Each project gets a health score, a list of the rules that fired, the files with the most findings and a history of scores.
Scans start by hand or on a schedule.
DSUI never changes dbt files.

## Set up

1. Install dbt Doctor on the machine that runs DSUI.

   ```sh
   npm install --global dbt-doctor
   ```

2. Add the plugin to `dsui.yaml`, using absolute paths:

   ```yaml
   plugins:
     dbt-doctor:
       source: local
       path: /absolute/path/to/dsui/packages/plugin-dbt-doctor
       config:
         executable: /absolute/path/to/dbt-doctor # `which dbt-doctor`
         projects:
           - id: analytics
             name: Analytics
             path: /absolute/path/to/your/dbt/project
   ```

   In the DSUI repository you can instead use the workspace package.
   Build its browser bundle first with `bun run build` in this folder.

## Configuration

| Option | Default | Meaning |
| --- | --- | --- |
| `executable` | Required | Absolute path of `dbt-doctor` |
| `projects` | None | Projects with an `id`, a `name` and an absolute `path` that holds `dbt_project.yml` |
| `allowedRoots` | None | Folders under which people may add projects in the UI |
| `offline` | `true` | Runs scans with `--offline`, so nothing leaves the machine |
| `passEnv` | None | Names of environment variables to pass to dbt Doctor |
| `commandTimeoutMs` | `180000` | How long one scan may run, from 1 second to 15 minutes |

## Connected dbt projects

If DSUI already has a dbt connection with the `local` method, Add project lists it under "Connected to DSUI".
Press Use and dbt Doctor follows the folder of that connection.
DSUI reads the folder from the connection before every scan, so a project that moves is followed.
dbt Cloud and push connections have no project files on this host, so they are listed with the reason and cannot be used.

## Scans

A scan runs `dbt-doctor <folder> --json --full --fail-on none`, plus `--offline` by default.
One scan runs at a time for each project.
DSUI keeps the report of the last 60 scans of every project.
A scan that takes longer than `commandTimeoutMs` is stopped with its whole process group.

The score comes from dbt Doctor.
Coverage appears only when the project has a `target/manifest.json`, because dbt Doctor skips the manifest rules without it.

## Automatic scans

Choose Off, every 15 minutes, hourly, every 6 hours or daily on the project page.
If the host was off, DSUI runs one scan when it starts again and does not replay the ones it missed.
Only a person sets a schedule.
The AI agent and other plugins cannot.

## Security

- DSUI starts only the executable named in `executable`, with no shell.
- The scan gets a small environment: `PATH`, `HOME`, `LANG`, `LC_*` and `TMPDIR`, plus the names in `passEnv`.
- A folder added in the UI must be inside `allowedRoots` after symbolic links are resolved, and must hold `dbt_project.yml`.
- A failed scan shows a fixed message, except when dbt Doctor itself reports an error, which is shown as it printed it.
- The `scan` action only reads the project, so it is open to the AI agent and other plugins.
