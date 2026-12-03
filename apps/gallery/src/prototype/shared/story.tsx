/* The shared story, told at the fixtures' time. */
import {
  Story as SdkStory,
  StoryMark,
} from "@northgraindata/dsui-adapter-sdk/components/ui/story";
import type { StoryProps } from "@northgraindata/dsui-ui/kit";
import { NOW } from "./time";

export type {
  StoryGlyph as Glyph,
  StoryMoment as Moment,
  StoryTone as Tone,
} from "@northgraindata/dsui-ui/kit";
export const Mark = StoryMark;
export const Story = (props: StoryProps) => <SdkStory {...props} now={NOW} />;
