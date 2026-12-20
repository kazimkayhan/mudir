"use client";

import { cn } from "@/lib/utils";

interface PageHeaderProps {
  children: React.ReactNode;
  className?: string;
}

export function PageHeader({ children, className }: PageHeaderProps) {
  return (
    <div
      className={cn(
        "border-border bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-10 -mx-6 border-b px-6 py-4 backdrop-blur",
        className
      )}
    >
      {children}
    </div>
  );
}
