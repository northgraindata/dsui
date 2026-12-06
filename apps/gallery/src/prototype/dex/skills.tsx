/* Dex ships agent skills; the AI chat can use them while the switch is on. */
import { Button } from "@northgraindata/dsui-ui";
import { type CSSProperties, useState } from "react";
import banner from "./banner.webp";
import { type Chat, SKILLS_DOCS } from "./data";

const KEY = "dsui-prototype-dex-skills";

function stored() {
  try {
    return sessionStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
}

export function SkillsBanner({
  chat,
  side = "right",
}: {
  chat: Chat;
  /** Which edge the picture sits on. */
  side?: "left" | "right";
}) {
  const [on, setOn] = useState(chat === "enabled" || stored());
  const missing = chat === "missing";
  return (
    <section
      className="dxp-banner"
      data-side={side}
      aria-label="Dex skills for the AI chat"
      style={{ "--dxp-art": `url(${banner})` } as CSSProperties}
    >
      <div>
        <h2>Dex skills in the AI chat</h2>
        <p>
          {missing
            ? "Explore, transform and maintain teach an AI agent to check, diagnose and fix your data. Turn on the AI chat plugin to use them in DSUI."
            : "With these on, the AI chat can run checks, read drift and propose fixes for your Dex projects. Changes still wait for your approval."}
        </p>
      </div>
      <div className="dxp-banner-art" aria-hidden="true" />
      {missing ? (
        <Button variant="secondary" asChild>
          <a href={SKILLS_DOCS} target="_blank" rel="noreferrer">
            How to enable
          </a>
        </Button>
      ) : (
        <label className="dxp-switch">
          <span>{on ? "On" : "Off"}</span>
          <input
            type="checkbox"
            role="switch"
            checked={on}
            aria-checked={on}
            aria-label="Dex skills in the AI chat"
            onChange={(event) => {
              setOn(event.target.checked);
              try {
                sessionStorage.setItem(
                  KEY,
                  event.target.checked ? "on" : "off",
                );
              } catch {
                // Without storage the switch only lasts until the page closes.
              }
            }}
          />
        </label>
      )}
    </section>
  );
}
