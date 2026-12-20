import type { TranslationKey } from "@/i18n";

export type AppNavHref =
  | "/dashboard"
  | "/products"
  | "/inventory"
  | "/sales"
  | "/purchases"
  | "/customers"
  | "/suppliers"
  | "/finance"
  | "/reports"
  | "/settings";

export const appNav: {
  href: AppNavHref;
  labelKey: TranslationKey;
}[] = [
  { href: "/dashboard", labelKey: "nav.dashboard" },
  { href: "/products", labelKey: "nav.products" },
  { href: "/inventory", labelKey: "nav.inventory" },
  { href: "/sales", labelKey: "nav.sales" },
  { href: "/purchases", labelKey: "nav.purchases" },
  { href: "/suppliers", labelKey: "nav.suppliers" },
  { href: "/customers", labelKey: "nav.customers" },
  { href: "/finance", labelKey: "nav.finance" },
  { href: "/reports", labelKey: "nav.reports" },
  { href: "/settings", labelKey: "nav.settings" },
];
