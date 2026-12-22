import Link from "next/link";
import { ChevronRight, Home } from "lucide-react";
import { cn } from "@/lib/utils";

/** WAI-ARIA breadcrumb trail (WCAG 2.4.8) */
export function Breadcrumbs({
  items,
  className,
}: {
  items: { label: string; href?: string }[];
  className?: string;
}) {
  return (
    <nav aria-label="Breadcrumb" className={cn("min-w-0", className)}>
      <ol className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted">
        <li className="flex items-center">
          <Link href="/" className="flex size-5 items-center justify-center rounded text-faint transition-colors hover:text-accent" aria-label="Home">
            <Home className="size-3" />
          </Link>
        </li>
        {items.map((item, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${item.label}-${i}`} className="flex min-w-0 items-center gap-1.5">
              <ChevronRight className="size-3 shrink-0 text-faint" aria-hidden="true" />
              {item.href && !last ? (
                <Link href={item.href} className="truncate transition-colors hover:text-ink">
                  {item.label}
                </Link>
              ) : (
                <span className="truncate font-medium text-ink" aria-current={last ? "page" : undefined}>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
