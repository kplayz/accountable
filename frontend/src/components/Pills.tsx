import { type Stage, type Status, stageInfo, statusInfo } from "@/lib/stages";
import { cn } from "@/lib/utils";

const pill =
  "inline-flex h-[22px] items-center rounded-full px-[9px] text-small font-semibold whitespace-nowrap";

/** A stage on a light tint of its color, with text in the color's darker shade. */
export function StagePill({ stage, className }: { stage: Stage; className?: string }) {
  const info = stageInfo(stage);
  return <span className={cn(pill, info.pill, className)}>{info.name}</span>;
}

export function StatusPill({ status, className }: { status: Status; className?: string }) {
  const info = statusInfo(status);
  return <span className={cn(pill, info.pill, className)}>{info.name}</span>;
}

/** R7: the label on a late deal, in the alert color. */
export function LateLabel({ className }: { className?: string }) {
  return <span className={cn(pill, "bg-rasp-tint text-rasp-ink", className)}>Late</span>;
}
