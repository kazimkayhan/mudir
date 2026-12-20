import type { AppNavHref } from "@/components/app-nav";
import { navIcons } from "@/components/nav-icons";
import { cn } from "@/lib/utils";

export function NavIcon({
  href,
  className,
}: {
  href: AppNavHref;
  className?: string;
}) {
  const Icon = navIcons[href];
  return (
    <Icon aria-hidden className={cn("size-4 shrink-0 opacity-80", className)} />
  );
}

export function PageTitle({
  href,
  children,
  className,
}: {
  href: AppNavHref;
  children: React.ReactNode;
  className?: string;
}) {
  const Icon = navIcons[href];
  return (
    <h1
      className={cn(
        "flex items-center gap-2.5 text-2xl font-semibold tracking-tight",
        className
      )}
    >
      <Icon aria-hidden className="text-primary/80 size-7 shrink-0" />
      <span>{children}</span>
    </h1>
  );
}
