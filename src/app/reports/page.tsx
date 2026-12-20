// biome-ignore lint/correctness/noUnresolvedImports: Suspense is exported by react; biome resolver false positive
import { Suspense } from "react";
import { ReportsClient } from "./reports-client";

export default function ReportsPage() {
  return (
    <Suspense fallback={null}>
      <ReportsClient />
    </Suspense>
  );
}
