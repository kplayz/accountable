import { Link } from "react-router";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" />
      <EmptyState line="There's nothing at this address.">
        <Link to="/" className="font-semibold text-ceru-ink hover:underline">
          Go to the dashboard
        </Link>
      </EmptyState>
    </>
  );
}
