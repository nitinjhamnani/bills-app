"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronRight, Copy, FileText, Plus, Search, Upload } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { getUser } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { StatusBadge } from "@/components/StatusBadge";
import { PageHeader } from "@/components/ui/PageHeader";
import { ListCard } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Table, THead, TBody, TR, TD } from "@/components/ui/Table";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import type { ManagedBill } from "@/lib/types";
import { BulkUploadModal } from "./BulkUploadModal";
import { CreateBillModal } from "./CreateBillModal";

const CATEGORY_LABELS: Record<string, string> = {
  ELECTRICITY: "Electricity",
  WATER: "Water",
  GAS: "Piped Gas",
  DTH: "DTH / Cable TV",
  BROADBAND: "Broadband / Fibernet",
  MOBILE_POSTPAID: "Mobile Postpaid",
  LANDLINE: "Landline",
  INSURANCE_PREMIUM: "Insurance Premium",
};

const FILTERS = [
  { key: "ALL", label: "All" },
  { key: "DUE", label: "Due" },
  { key: "PAID", label: "Paid" },
  { key: "PROCESSING", label: "Processing" },
  { key: "FAILED", label: "Failed" },
] as const;

type BillFilter = (typeof FILTERS)[number]["key"];

const searchClass =
  "min-h-11 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20";

function inr(amount: number) {
  return `₹${amount.toLocaleString("en-IN")}`;
}

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function bucket(bill: ManagedBill): Exclude<BillFilter, "ALL"> | "OTHER" {
  if (bill.lastFetchFailed || bill.billStatus === "FAILED") return "FAILED";
  if (bill.billStatus === "DUE") return "DUE";
  if (bill.billStatus === "PAID") return "PAID";
  if (bill.billStatus === "PROCESSING") return "PROCESSING";
  return "OTHER";
}

export default function ManagedBillsPage() {
  const toast = useToast();
  const router = useRouter();
  const clientId = getUser()?.clientId ?? "";
  const isBranchUser = getUser()?.role === "BRANCH_USER";
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const chooseBranch = !isBranchUser || branches.length > 1;
  const [bills, setBills] = useState<ManagedBill[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<BillFilter>("ALL");
  const [search, setSearch] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  async function copyText(key: string, text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success(`Copied ${text}`);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      toast.error(`Could not copy ${label}`);
    }
  }

  const [modalOpen, setModalOpen] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);

  async function load(silent = false) {
    if (!silent) setLoading(true);
    try {
      setBills(await apiFetch<ManagedBill[]>(`/api/v1/clients/${clientId}/managed-bills`));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to load managed bills");
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const path = isBranchUser
      ? `/api/v1/clients/${clientId}/branches/mine`
      : `/api/v1/clients/${clientId}/branches`;
    apiFetch<{ id: string; name: string }[]>(path)
      .then(setBranches)
      .catch(() => setBranches([]));
  }, []);

  function billCreated() {
    setModalOpen(false);
    load(true);
    window.setTimeout(() => load(true), 3000);
    window.setTimeout(() => load(true), 8000);
  }

  const searched = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return bills;
    return bills.filter((bill) => {
      const category = CATEGORY_LABELS[bill.billServiceCode] ?? bill.billServiceName;
      return (
        bill.billerName.toLowerCase().includes(query) ||
        (bill.customerName ?? "").toLowerCase().includes(query) ||
        bill.customerBillAccountNumber.toLowerCase().includes(query) ||
        category.toLowerCase().includes(query) ||
        bill.billServiceName.toLowerCase().includes(query)
      );
    });
  }, [bills, search]);

  const counts: Record<BillFilter, number> = {
    ALL: searched.length,
    DUE: searched.filter((bill) => bucket(bill) === "DUE").length,
    PAID: searched.filter((bill) => bucket(bill) === "PAID").length,
    PROCESSING: searched.filter((bill) => bucket(bill) === "PROCESSING").length,
    FAILED: searched.filter((bill) => bucket(bill) === "FAILED").length,
  };
  const visible = searched.filter((bill) => filter === "ALL" || bucket(bill) === filter);

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <PageHeader
        title="Manage Bills"
        description={
          isBranchUser
            ? "Bills on your branches, showing the latest cycle. Due bills move to Bill Dues."
            : "Bills from every branch, showing the latest cycle. Due bills move to Bill Dues."
        }
        actions={
          <>
            <Button
              variant="outline"
              icon={<Upload size={16} />}
              onClick={() => setBulkModalOpen(true)}
            >
              Bulk upload
            </Button>
            <Button icon={<Plus size={16} />} onClick={() => setModalOpen(true)}>
              Create bill
            </Button>
          </>
        }
      />

      <div className="flex shrink-0 gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
        {FILTERS.map((item) => {
          const active = filter === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className={cn(
                "flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors",
                active ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800",
              )}
            >
              {item.label}
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                  active ? "bg-indigo-50 text-indigo-700" : "bg-white/70 text-slate-500",
                )}
              >
                {counts[item.key]}
              </span>
            </button>
          );
        })}
      </div>

      <ListCard fitContent={false}>
        <div className="shrink-0 border-b border-slate-100 px-4 py-3">
          <div className="relative sm:max-w-sm">
            <Search
              size={16}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search biller, customer, or consumer number"
              className={searchClass}
            />
          </div>
        </div>
        {loading ? (
          <div className="flex flex-col gap-3 p-5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={bills.length === 0 ? "No managed bills" : "No bills match"}
            description={
              bills.length === 0
                ? "Create a bill to start tracking it."
                : "Try another status or clear the search."
            }
            action={
              bills.length === 0 ? (
                <Button icon={<Plus size={16} />} onClick={() => setModalOpen(true)}>
                  Create bill
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Table>
            <THead
              columns={
                chooseBranch
                  ? ["Branch", "Biller", "Consumer", "Amount", "Status", "Due date", "Last fetch", ""]
                  : ["Biller", "Consumer", "Amount", "Status", "Due date", "Last fetch", ""]
              }
            />
            <TBody>
              {visible.map((bill) => (
                <TR
                  key={bill.id}
                  className="cursor-pointer"
                  onClick={() => router.push(`/client/managed-bills/${bill.id}`)}
                >
                  {chooseBranch && <TD className="font-medium text-slate-800">{bill.branchName ?? "—"}</TD>}
                  <TD>
                    <p className="font-semibold text-slate-900">{bill.billerName}</p>
                    <p className="mt-0.5 text-[11px] font-medium text-slate-400">
                      {CATEGORY_LABELS[bill.billServiceCode] ?? bill.billServiceName}
                    </p>
                  </TD>
                  <TD onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      title="Copy consumer ID"
                      onClick={() =>
                        void copyText(
                          `consumer:${bill.id}`,
                          bill.customerBillAccountNumber,
                          "consumer ID",
                        )
                      }
                      className="group -ml-1.5 inline-flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 hover:text-indigo-700"
                    >
                      <span>{bill.customerBillAccountNumber}</span>
                      {copiedKey === `consumer:${bill.id}` ? (
                        <Check size={12} className="text-emerald-600" />
                      ) : (
                        <Copy size={12} className="text-slate-400 transition-colors group-hover:text-indigo-600" />
                      )}
                    </button>
                    <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                      {bill.customerName ?? "—"}
                    </p>
                  </TD>
                  <TD className="font-mono text-sm font-semibold text-slate-900">
                    {bill.amount != null ? inr(bill.amount) : "—"}
                  </TD>
                  <TD>
                    <div className="flex flex-col gap-1">
                      <StatusBadge status={bill.billStatus} />
                      {bill.lastFetchFailed && bill.billStatus !== "FAILED" && (
                        <span className="text-[11px] font-medium text-rose-700">Fetch failed</span>
                      )}
                    </div>
                  </TD>
                  <TD className="text-xs font-medium text-slate-700">
                    {formatDate(bill.dueDate)}
                  </TD>
                  <TD className="text-xs text-slate-500">
                    {bill.lastFetchFailed ? (
                      <span className="font-medium text-rose-600">Fetch failed</span>
                    ) : bill.lastFetchAt ? (
                      formatWhen(bill.lastFetchAt)
                    ) : (
                      "Not fetched"
                    )}
                  </TD>
                  <TD>
                    <ChevronRight size={16} className="ml-auto text-slate-300" />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </ListCard>

      <CreateBillModal
        open={modalOpen}
        clientId={clientId}
        branches={chooseBranch ? branches : undefined}
        fixedBranchId={!chooseBranch && branches.length === 1 ? branches[0].id : undefined}
        onClose={() => setModalOpen(false)}
        onCreated={billCreated}
      />

      <BulkUploadModal
        open={bulkModalOpen}
        clientId={clientId}
        branches={chooseBranch ? branches : undefined}
        fixedBranchId={!chooseBranch && branches.length === 1 ? branches[0].id : undefined}
        onClose={() => setBulkModalOpen(false)}
        onUploaded={() => load(true)}
      />
    </div>
  );
}
