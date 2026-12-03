/* What happened, in order: one line through every event, tinted by its kind. */
import { createElement, type ReactNode } from "react";
import { GLYPHS } from "./story-glyphs";
import { stamp } from "./time";
import "./story.css";

export type Tone = "error" | "warning" | "good" | "ai" | "code" | "neutral";
export type Glyph = keyof typeof GLYPHS;

export interface Moment {
  at: Date;
  title: string;
  body?: ReactNode;
  tone: Tone;
  glyph: Glyph;
  /** A link or button under the text. Not for entries that are selectable. */
  action?: ReactNode;
  /** Chips at the end of the row. */
  end?: ReactNode;
  /** Makes the whole entry a button. */
  onSelect?: () => void;
  selected?: boolean;
  nested?: boolean;
}

export function Mark({ glyph, tone }: { glyph: Glyph; tone: Tone }) {
  return (
    <span className="story-node" data-tone={tone} aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        width="14"
        height="14"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {GLYPHS[glyph].map(([tag, attrs], part) =>
          createElement(tag as string, {
            ...(attrs as Record<string, string>),
            key: part,
          }),
        )}
      </svg>
    </span>
  );
}

/* The same words for a day as everywhere else: Today, or its date. */
const split = (at: Date) => {
  const text = stamp(at);
  const space = text.lastIndexOf(" ");
  return { day: text.slice(0, space), time: text.slice(space + 1) };
};

export function Story({ moments }: { moments: Moment[] }) {
  return (
    <ol className="story">
      {moments.map((moment, index) => {
        const { day, time } = split(moment.at);
        const newDay =
          day !== (index ? split(moments[index - 1]?.at as Date).day : "");
        const what = (
          <>
            <span className="story-what">
              <strong>{moment.title}</strong>
              {moment.body ? <span>{moment.body}</span> : null}
              {moment.action}
            </span>
            {moment.end ? (
              <span className="story-end">{moment.end}</span>
            ) : null}
          </>
        );
        return (
          <li
            key={`${moment.at.getTime()}${moment.title}`}
            data-tone={moment.tone}
            data-nested={moment.nested || undefined}
          >
            <span className="story-when">
              {newDay ? <strong>{day}</strong> : null}
              <time dateTime={moment.at.toISOString()}>{time}</time>
            </span>
            <Mark glyph={moment.glyph} tone={moment.tone} />
            {moment.onSelect ? (
              <button
                type="button"
                className="story-row"
                aria-pressed={moment.selected ?? false}
                onClick={moment.onSelect}
              >
                {what}
              </button>
            ) : (
              <span className="story-row">{what}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
