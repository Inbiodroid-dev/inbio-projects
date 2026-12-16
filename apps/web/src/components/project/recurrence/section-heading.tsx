import type { ReactNode } from "react";

/** A numbered step title, so a long form reads as a short sequence. */
export default function SectionHeading({
  step,
  children,
}: {
  step: number;
  children: ReactNode;
}) {
  return (
    <h3 className="flex items-center gap-2 text-sm font-semibold">
      <span
        aria-hidden="true"
        className="flex size-5 items-center justify-center rounded-full bg-primary/10 text-xs text-primary"
      >
        {step}
      </span>
      {children}
    </h3>
  );
}
