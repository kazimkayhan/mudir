// biome-ignore lint/correctness/noUnresolvedImports: Suspense is exported by react; biome resolver false positive
import { Suspense } from "react";
import { SalesClient } from "@/app/sales/sales-client";

export default function SalesPage() {
  return (
    <Suspense fallback={null}>
      <SalesClient />
    </Suspense>
  );
}
