"use client";

import { FileText, IndianRupee } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { ReportCatalog } from "@/components/reports/ReportCatalog";

export default function SalesReportsPage() {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title="Reports"
        description="Bills your corporates have paid, and the cashback you have earned."
      />
      <ReportCatalog
        sections={[
          {
            title: "Business",
            items: [
              {
                href: "/paytrix/sales/reports/paid-bills",
                label: "Bills paid",
                description: "Bills your corporates have already paid, for the dates and companies you choose.",
                icon: FileText,
              },
              {
                href: "/paytrix/sales/reports/cashback-statement",
                label: "Cashback statement",
                description: "Cashback you earned and bank settlements Paytrix approved, with the balance after each one.",
                icon: IndianRupee,
              },
            ],
          },
        ]}
      />
    </div>
  );
}
