"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function PosRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/sales?tab=checkout");
  }, [router]);

  return null;
}
