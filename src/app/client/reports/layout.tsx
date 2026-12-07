"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getUser } from "@/lib/auth";

const BRANCH_REPORTS = new Set([
  "/client/reports",
  "/client/reports/bill-summary",
  "/client/reports/spend-by-service",
]);

export default function ClientReportsLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const role = getUser()?.role;
  const allowed = role === "CORP_ADMIN" || (role === "BRANCH_USER" && BRANCH_REPORTS.has(pathname));

  useEffect(() => {
    if (!allowed) router.replace("/client/dashboard");
  }, [allowed, router]);

  if (!allowed) return null;
  return <>{children}</>;
}
