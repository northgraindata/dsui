/*
 * Original logos, as their owners or the CC0 logo set publish them. See
 * SOURCE.md. A technology without one here keeps Dagster's icon.
 */
import airbyte from "./airbyte.svg";
import airflow from "./airflow.svg";
import bash from "./bash.svg";
import dbt from "./dbt.svg";
import github from "./github.svg";
import gitlab from "./gitlab.svg";
import hex from "./hex.svg";
import hubspot from "./hubspot.png";
import looker from "./looker.svg";
import postgres from "./postgres.svg";
import python from "./python.svg";
import pytorch from "./pytorch.svg";
import salesforce from "./salesforce.svg";
import segment from "./segment.svg";
import shopify from "./shopify.svg";
import slack from "./slack.svg";
import snowflake from "./snowflake.svg";
import stripe from "./stripe.svg";
import tableau from "./tableau.svg";

/** By Dagster's kind key. "shell" is shown with the Bash logo. */
export const originalLogos: Partial<Record<string, string>> = {
  airbyte,
  airflow,
  dbt,
  github,
  gitlab,
  hex,
  looker,
  postgres,
  python,
  pytorch,
  salesforce,
  segment,
  shopify,
  slack,
  snowflake,
  stripe,
  tableau,
  hubspot,
  postgresql: postgres,
  shell: bash,
};
