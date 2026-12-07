/*
 * How CI sends artifacts to a push service. The address is the adapter route
 * DSUI serves: /adapters/v1/services/<service>/artifacts/<name>.
 *
 * Two things every approach has to get right: send after a failed build too,
 * or DSUI never sees the failure, and send only production builds, or a pull
 * request changes what DSUI says about the project.
 */
export const pushScript = (serviceId: string) => `#!/bin/sh
# ci/dsui-push.sh. Needs DSUI_URL and DSUI_PUSH_TOKEN.
set -eu

send() {
  [ -f "target/$1" ] || return 0
  curl --fail --silent --show-error --request PUT \\
    --header "Authorization: Bearer $DSUI_PUSH_TOKEN" \\
    --data-binary "@target/$1" \\
    "$DSUI_URL/adapters/v1/services/${serviceId}/artifacts/$1"
}

# The build's results first: dbt docs generate overwrites run_results.json.
send run_results.json

dbt source freshness || true   # exits with an error when a source is stale
send sources.json

dbt docs generate
send manifest.json
send catalog.json
send semantic_manifest.json
`;

export type Approach = "github" | "gitlab" | "airflow" | "shell";

export const approaches: Record<
  Approach,
  { label: string; kind: string; file: string; code: string; note: string }
> = {
  github: {
    label: "GitHub Actions",
    kind: "github",
    file: ".github/workflows/dbt.yml",
    note: "always() sends results after a failed build. The branch condition keeps pull requests out.",
    code: `- name: Build
  run: dbt build --target prod

- name: Send results to DSUI
  if: \${{ always() && github.ref == 'refs/heads/main' }}
  env:
    DSUI_URL: \${{ vars.DSUI_URL }}
    DSUI_PUSH_TOKEN: \${{ secrets.DSUI_PUSH_TOKEN }}
  run: sh ci/dsui-push.sh
`,
  },
  gitlab: {
    label: "GitLab CI",
    kind: "gitlab",
    file: ".gitlab-ci.yml",
    note: "after_script runs when the build fails too. Add DSUI_URL and a masked DSUI_PUSH_TOKEN as CI/CD variables.",
    code: `dbt_build:
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
  script:
    - dbt build --target prod
  after_script:
    - sh ci/dsui-push.sh
`,
  },
  airflow: {
    label: "Airflow",
    kind: "airflow",
    file: "dags/dbt_build.py",
    note: "One task keeps the build's exit status. A separate push task with trigger_rule all_done would end the DAG run as a success after a failed build.",
    code: `# Airflow 3: from airflow.providers.standard.operators.bash
from airflow.operators.bash import BashOperator

BashOperator(
    task_id="dbt_build",
    cwd="/opt/dbt",
    bash_command=(
        "{ dbt build --target prod; status=$?; "
        "sh ci/dsui-push.sh; exit $status; }"
    ),
)
`,
  },
  shell: {
    label: "Any shell",
    kind: "shell",
    file: "ci/build.sh",
    note: "Keeps the build's exit status, so a failed build still fails the pipeline.",
    code: `dbt build --target prod
status=$?

sh ci/dsui-push.sh

exit $status
`,
  },
};
