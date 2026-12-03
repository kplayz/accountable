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
  /** The brand color, for the funnel and column headings. */
  color: string;
  /** Text on the column heading. */
  headingText: string;
  /** Column heading fill; New uses the darker Cerulean so its white text is readable. */
  headingFill: string;
  /** Pill classes: a light tint behind text in the color's darker shade. */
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
    color: "#118AB2",
    headingFill: "#0B6E8F",
    headingText: "#FFFFFF",
    pill: "bg-ceru-tint text-ceru-ink",
    chip: "bg-ceru-tint text-ceru-ink",
  },
  {
    key: "qualified",
    name: "Qualified",
    probability: 25,
    open: true,
    color: "#FFC145",
    headingFill: "#FFC145",
    headingText: "#073B4C",
    pill: "bg-mari-tint text-mari-ink",
    chip: "bg-mari-tint text-mari-ink",
  },
  {
    key: "proposal",
    name: "Proposal",
    probability: 50,
    open: true,
    color: "#F78C6B",
    headingFill: "#F78C6B",
    headingText: "#073B4C",
    pill: "bg-coral-tint text-coral-ink",
    chip: "bg-coral-tint text-coral-ink",
  },
  {
    key: "negotiation",
    name: "Negotiation",
    probability: 75,
    open: true,
    color: "#073B4C",
    headingFill: "#073B4C",
    headingText: "#FFFFFF",
    pill: "bg-night-tint text-ink",
    chip: "bg-night-tint text-ink",
  },
  {
    key: "won",
    name: "Won",
    probability: 100,
    open: false,
    color: "#06D6A0",
    headingFill: "#06D6A0",
    headingText: "#073B4C",
    pill: "bg-sea-tint text-sea-ink",
    chip: "bg-sea-tint text-sea-ink",
  },
  {
    key: "lost",
    name: "Lost",
    probability: 0,
    open: false,
    color: "#9DB0B6",
    headingFill: "#9DB0B6",
    headingText: "#073B4C",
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
