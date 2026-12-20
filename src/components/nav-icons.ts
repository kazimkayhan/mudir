import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  LayoutDashboard,
  Package,
  Settings,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
  Warehouse,
} from "lucide-react";
import type { AppNavHref } from "@/components/app-nav";

export const navIcons: Record<AppNavHref, LucideIcon> = {
  "/customers": Users,
  "/dashboard": LayoutDashboard,
  "/finance": Wallet,
  "/inventory": Warehouse,
  "/products": Package,
  "/purchases": Truck,
  "/reports": BarChart3,
  "/sales": ShoppingCart,
  "/settings": Settings,
  "/suppliers": Truck,
};
