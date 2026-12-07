"use client";

import { useEffect, useState } from "react";
import { FileText, Clock, Wallet, History, PieChart, ArrowUpCircle, GitBranch, IndianRupee } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { ReportCatalog } from "@/components/reports/ReportCatalog";
import { getUser } from "@/lib/auth";
import type { ReportCatalogSection } from "@/components/reports/ReportCatalog";

const COMPANY_SECTIONS: ReportCatalogSection[] = [
  {
    title: "Bills",
    items: [
      {
        href: "/client/reports/bill-statement",
        label: "Bill Payment Statement",
        description: "Every bill fetched in a date range, for a chosen status.",
        icon: FileText,
      },
      {
        href: "/client/reports/payment-history",
        label: "Payment History",
        description: "Bills you paid from the wallet, by paid date.",
        icon: History,
      },
      {
        href: "/client/reports/bills-by-branch",
        label: "Bills by branch",
        description: "Bills paid from the wallet, listed for each branch, with a total per branch.",
        icon: GitBranch,
      },
      {
        href: "/client/reports/spend-by-service",
        label: "Spend by Service",
        description: "Paid amount grouped by electricity, water, and other services.",
        icon: PieChart,
      },
      {
        href: "/client/reports/outstanding-bills",
        label: "Outstanding Bills",
        description: "Bills fetched but not yet paid, right now.",
        icon: Clock,
      },
    ],
  },
  {
    title: "Rewards",
    items: [
      {
        href: "/client/reports/cashback-statement",
        label: "Rewards statement",
        description: "Rewards earned and approved redeems, with the balance after each movement.",
        icon: IndianRupee,
      },
    ],
  },
  {
    title: "Wallet",
    items: [
      {
        href: "/client/reports/wallet-statement",
        label: "Wallet Statement",
        description: "Opening/closing balance and every ledger movement in a date range.",
        icon: Wallet,
      },
      {
        href: "/client/reports/top-ups",
        label: "Top-up Requests",
        description: "Funding requests you submitted, by status.",
        icon: ArrowUpCircle,
      },
    ],
  },
];

const BRANCH_SECTIONS: ReportCatalogSection[] = [
  {
    title: "Bills",
    items: [
      {
        href: "/client/reports/bill-summary",
        label: "Bill summary",
        description: "Bills paid from the wallet during the dates you choose.",
        icon: History,
      },
      {
        href: "/client/reports/spend-by-service",
        label: "Spend by Service",
        description: "Paid amount grouped by electricity, water, and other services.",
        icon: PieChart,
      },
    ],
  },
];

export default function ClientReportsPage() {
  const [role, setRole] = useState<string | undefined>(undefined);

  useEffect(() => {
    setRole(getUser()?.role);
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title="Reports"
        description={
          role === "BRANCH_USER"
            ? "Generate and export reports on bills paid for your branch."
            : "Generate and export reports on your bills and wallet activity."
        }
      />
      {role != null && (
        <ReportCatalog sections={role === "BRANCH_USER" ? BRANCH_SECTIONS : COMPANY_SECTIONS} />
      )}
    </div>
  );
}
