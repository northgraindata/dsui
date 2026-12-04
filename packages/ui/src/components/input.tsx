import type { ComponentProps } from "react";
import { cn } from "./cn";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "min-h-[34px] w-full rounded-[8px] border border-border-strong bg-surface px-2.5 text-[12px] text-primary outline-none placeholder:text-muted transition-colors hover:border-focus focus:border-accent focus:ring-1 focus:ring-accent/25",
        className,
      )}
      {...props}
    />
  );
}
