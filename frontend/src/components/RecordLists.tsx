import type { Contact, Deal } from "@/api/types";
import { DateText, Money } from "@/components/Money";
import { LateLabel, StagePill, StatusPill } from "@/components/Pills";
import { RecordLink } from "@/components/RecordLink";
import { isLate, todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";

/** A compact list of deals on a record page: name, stage, value and close date. */
export function DealRows({ deals, empty }: { deals: Deal[]; empty: string }) {
  const today = todayISO();
  if (deals.length === 0) return <p className="text-ink-muted">{empty}</p>;
  const sorted = [...deals].sort(
    (a, b) => a.close_date.localeCompare(b.close_date) || a.name.localeCompare(b.name),
  );
  return (
    <ul className="grid gap-0.5">
      {sorted.map((deal) => {
        const late = isLate(deal, today);
        return (
          <li
            key={deal.id}
            className="-mx-2 grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 rounded-control px-2 py-2 hover:bg-hover"
          >
            <div className="min-w-0">
              <RecordLink kind="deal" record={deal} className="block truncate" />
              <div className="mt-1 flex items-center gap-1.5">
                <StagePill stage={deal.stage} />
                {late && <LateLabel />}
              </div>
            </div>
            <Money value={deal.value} className="text-right" />
            <DateText
              value={deal.close_date}
              className={cn(
                "w-[96px] text-right text-[13px]",
                late ? "font-medium text-rasp-ink" : "text-ink-muted",
              )}
            />
          </li>
        );
      })}
    </ul>
  );
}

/** A compact list of contacts on an organization's page: name, job title and status. */
export function ContactRows({ contacts, empty }: { contacts: Contact[]; empty: string }) {
  if (contacts.length === 0) return <p className="text-ink-muted">{empty}</p>;
  const sorted = [...contacts].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <ul className="grid gap-0.5">
      {sorted.map((contact) => (
        <li
          key={contact.id}
          className="-mx-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 rounded-control px-2 py-2 hover:bg-hover"
        >
          <div className="min-w-0">
            <RecordLink kind="contact" record={contact} className="block truncate" />
            {contact.job_title && (
              <p className="truncate text-[13px] text-ink-muted">{contact.job_title}</p>
            )}
          </div>
          <StatusPill status={contact.status} />
        </li>
      ))}
    </ul>
  );
}
