# Working on a dbt project

Read before writing: `dbt_project.yml`, the model you touch, its neighbours,
their YAML and the sources they use. Follow the naming, layering and
materialisation already there.

## Plan from the result
- Sketch the output first: the key, the grain (one row per what), the columns
  with their names, and two or three example rows. Write the query backwards
  from that sketch; if you cannot, the shape is not settled yet.
- A new model needs a reason. If another model has the same grain, adding a
  column to it is often the smaller change.

## Before the change
- Know what depends on it: `dbt ls --select <model>+`.
- Note what the affected models return now: row count, whether the key is
  unique, and the sums or counts that matter. This is what you compare against.

## Conventions that are easy to miss
- A new version of an existing model is a dbt model version: a `versions:`
  block with `latest_version` in the YAML and a `<model>_v<n>.sql` file, not an
  unrelated model. Keep the current version as latest unless asked to switch.
- Removing or renaming a variable, column or model means every reference:
  models, macros, seeds, tests, YAML and `dbt_project.yml`. Search again after
  the edit. Leave installed packages alone.
- A change that renames or retypes a column other models or reports read is a
  breaking change. Check every consumer first, and prefer a model version
  (above) over editing it in place.
- When the same logic exists in several models, change all of them or say why
  not.
- After adding a join, check the grain: a row count that grew usually means a
  fan-out.
- Incremental models and snapshots keep old rows. Say when a full refresh is
  needed, and do not run one against shared data without being asked.

## Check the change
- Where the target is yours to write to (a sandbox or a development schema),
  `dbt build --select <changed>+` builds and tests what you changed and what
  depends on it. Build into that target itself, not a copy of it, so it is left
  matching the change; an incremental model that gained or changed a column
  needs `--full-refresh` there. Never build into production to check a change.
- Without such a target, `dbt parse` or `dbt compile` is as far as you can go.
  They only prove that it renders, so say that the build is still to be run.
- Take one key and trace it by hand: look up its source rows, work out the
  value yourself and compare with what the model returned.
- Compare with what you noted before. Every difference should be one the task
  asked for.
- A refactor that should not change results is checked row by row: compare what
  the model returned before with what it returns now, both ways, and expect no
  differences.
- Tests of a model's logic are dbt unit tests (`unit_tests:` in YAML, dbt 1.8
  or newer): given rows, expected rows, including the edge cases. Data tests
  check what is in the warehouse, not whether the SQL is right.
- A failing test is a finding. Fix the cause; never weaken or delete a test to
  get a pass.
