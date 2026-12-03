import type { ReactNode } from "react";
import { displayWebsite } from "@/lib/website";

/** A record's details as label and value pairs. Empty values show a muted "None". */
export function Details({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-6 gap-y-3">
      {items.map((item) => (
        <div key={item.label} className="contents">
          <dt className="text-[13px] text-ink-muted">{item.label}</dt>
          <dd className="min-w-0 break-words">
            {item.value === null || item.value === undefined || item.value === "" ? (
              <span className="text-ink-muted">None</span>
            ) : (
              item.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** An external website, opened in a new tab, shown without its https://. */
export function WebsiteLink({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      onClick={(event) => event.stopPropagation()}
      className="text-ceru-ink hover:underline"
    >
      {displayWebsite(url)}
    </a>
  );
}
