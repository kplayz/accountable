/** Stages and statuses, their usual probabilities and their colors (R1, R2, spec 3.6). */

export const STAGE_KEYS = ["new", "qualified", "proposal", "negotiation", "won", "lost"] as const;
export type Stage = (typeof STAGE_KEYS)[number];

export const STATUS_KEYS = ["lead", "qualified", "customer"] as const;
export type Status = (typeof STATUS_KEYS)[number];

export type StageInfo = {
  key: Stage;
  name: string;
  probability: number;
  open: boolean;
  /** The stage color, for the funnel, as a token, so it follows dark mode. */
  color: string;
  /** Text on the column heading, as a token. */
  headingText: string;
  /** Column heading fill, as a token; New uses the darker Cerulean so its white text is readable. */
  headingFill: string;
  /** Pill classes: a tint of the color behind text in its text shade, light or dark by mode. */
  pill: string;
  /** Icon chip on timelines. */
  chip: string;
};

export const STAGES: StageInfo[] = [
  {
    key: "new",
    name: "New",
    probability: 10,
    open: true,
    color: "var(--color-ceru)",
    headingFill: "var(--color-new-heading)",
    headingText: "var(--color-white)",
    pill: "bg-ceru-tint text-ceru-ink",
    chip: "bg-ceru-tint text-ceru-ink",
  },
  {
    key: "qualified",
    name: "Qualified",
    probability: 25,
    open: true,
    color: "var(--color-mari)",
    headingFill: "var(--color-mari)",
    headingText: "var(--color-midnight)",
    pill: "bg-mari-tint text-mari-ink",
    chip: "bg-mari-tint text-mari-ink",
  },
  {
    key: "proposal",
    name: "Proposal",
    probability: 50,
    open: true,
    color: "var(--color-coral)",
    headingFill: "var(--color-coral)",
    headingText: "var(--color-midnight)",
    pill: "bg-coral-tint text-coral-ink",
    chip: "bg-coral-tint text-coral-ink",
  },
  {
    key: "negotiation",
    name: "Negotiation",
    probability: 75,
    open: true,
    color: "var(--color-negotiation)",
    headingFill: "var(--color-negotiation)",
    headingText: "var(--color-on-negotiation)",
    pill: "bg-night-tint text-ink",
    chip: "bg-night-tint text-ink",
  },
  {
    key: "won",
    name: "Won",
    probability: 100,
    open: false,
    color: "var(--color-sea)",
    headingFill: "var(--color-sea)",
    headingText: "var(--color-midnight)",
    pill: "bg-sea-tint text-sea-ink",
    chip: "bg-sea-tint text-sea-ink",
  },
  {
    key: "lost",
    name: "Lost",
    probability: 0,
    open: false,
    color: "var(--color-lost)",
    headingFill: "var(--color-lost)",
    headingText: "var(--color-on-lost)",
    pill: "bg-lost-tint text-ink-muted",
    chip: "bg-lost-tint text-ink-muted",
  },
];

const BY_KEY = Object.fromEntries(STAGES.map((s) => [s.key, s])) as Record<Stage, StageInfo>;

export function stageInfo(stage: Stage): StageInfo {
  return BY_KEY[stage];
}

export function stageName(stage: Stage): string {
  return BY_KEY[stage].name;
}

/** R2: each stage's usual probability. */
export function usualProbability(stage: Stage): number {
  return BY_KEY[stage].probability;
}

/** R1: the first four stages are open. */
export function isOpen(stage: Stage): boolean {
  return BY_KEY[stage].open;
}

export const OPEN_STAGES = STAGES.filter((s) => s.open).map((s) => s.key);

export type StatusInfo = { key: Status; name: string; plural: string; pill: string };

export const STATUSES: StatusInfo[] = [
  { key: "lead", name: "Lead", plural: "Leads", pill: "bg-ceru-tint text-ceru-ink" },
  { key: "qualified", name: "Qualified", plural: "Qualified", pill: "bg-mari-tint text-mari-ink" },
  { key: "customer", name: "Customer", plural: "Customers", pill: "bg-sea-tint text-sea-ink" },
];

export function statusInfo(status: Status): StatusInfo {
  return STATUSES.find((s) => s.key === status)!;
}
