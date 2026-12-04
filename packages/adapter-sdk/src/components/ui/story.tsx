/* What happened, in order: one line through every event, tinted by its kind. */
import type {
  StoryGlyph,
  StoryProps,
  StoryTone,
} from "@northgraindata/dsui-ui/kit";
import { createElement } from "react";
import { GLYPHS } from "./story-glyphs";

export function StoryMark({
  glyph,
  tone,
}: {
  glyph: StoryGlyph;
  tone: StoryTone;
}) {
  return (
    <span className="dsui-story-node" data-tone={tone} aria-hidden="true">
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

/** "Today", "Yesterday" or "Nov 3". */
function dayOf(at: Date, now: Date): string {
  if (at.toDateString() === now.toDateString()) return "Today";
  const yesterday = new Date(now.getTime() - 86_400_000);
  if (at.toDateString() === yesterday.toDateString()) return "Yesterday";
  return at.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function Story({ moments, now = new Date() }: StoryProps) {
  return (
    <ol className="dsui-story">
      {moments.map((moment, index) => {
        const day = dayOf(moment.at, now);
        const previous = moments[index - 1];
        const what = (
          <>
            <span className="dsui-story-what">
              <strong>{moment.title}</strong>
              {moment.body ? <span>{moment.body}</span> : null}
              {moment.action}
            </span>
            {moment.end ? (
              <span className="dsui-story-end">{moment.end}</span>
            ) : null}
          </>
        );
        return (
          <li
            key={moment.id ?? `${moment.at.getTime()}${moment.title}`}
            data-nested={moment.nested || undefined}
          >
            <span className="dsui-story-when">
              {!previous || dayOf(previous.at, now) !== day ? (
                <strong>{day}</strong>
              ) : null}
              <time dateTime={moment.at.toISOString()}>
                {moment.at.toLocaleTimeString("en-GB", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </time>
            </span>
            <StoryMark glyph={moment.glyph} tone={moment.tone} />
            {moment.onSelect ? (
              <button
                type="button"
                className="dsui-story-row"
                aria-pressed={moment.selected ?? false}
                onClick={moment.onSelect}
              >
                {what}
              </button>
            ) : (
              <span className="dsui-story-row">{what}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
