"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function OrdersRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/sales?tab=orders");
  }, [router]);

  return null;
}
