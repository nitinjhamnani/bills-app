"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Building2, Inbox, IndianRupee, Search, Wallet } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { formatInr } from "@/lib/report-format";
import { StatusBadge } from "@/components/StatusBadge";
import { userInitials } from "@/components/UserMenu";
import { PageHeader } from "@/components/ui/PageHeader";
import { ListCard } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Field, SelectField } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/EmptyState";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { Table, TBody, TD, THead, TR } from "@/components/ui/Table";
import { useToast } from "@/components/ui/Toast";
import {
  CashbackWalletView,
  type CashbackActivity,
  type CashbackWallet,
} from "@/components/cashback/CashbackWalletView";

const MODES = ["NEFT", "RTGS", "IMPS", "UPI", "CHEQUE", "CASH", "OTHER"];

const PAGE_TABS = [
  { key: "requests", label: "Requests", icon: Inbox },
  { key: "wallets", label: "Wallets", icon: Wallet },
] as const;

type PageTab = (typeof PAGE_TABS)[number]["key"];
type RequestFilter = "ALL" | "PENDING" | "APPROVED" | "REJECTED";
type OwnerFilter = "ALL" | "CORPORATE" | "AGENT";

const REQUEST_FILTERS: { key: RequestFilter; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "PENDING", label: "Pending" },
  { key: "APPROVED", label: "Approved" },
  { key: "REJECTED", label: "Rejected" },
];

const OWNER_FILTERS: { key: OwnerFilter; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "CORPORATE", label: "Corporate" },
  { key: "AGENT", label: "Sales" },
];

const searchClass =
  "min-h-11 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20";

function walletKey(wallet: CashbackWallet) {
  return [wallet.ownerType, wallet.corporateId ?? "", wallet.agentUserId ?? "", wallet.ownerName].join("|");
}

function todayIso() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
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

function requestLabel(type: CashbackActivity["requestType"]) {
  return type === "ADD_TO_WALLET" ? "Add to bill wallet" : "Bank settlement";
}

function ownerLabel(wallet: Pick<CashbackWallet, "ownerType" | "corporateId" | "linked">) {
  const role = wallet.ownerType === "AGENT" ? "Salesperson" : "Corporate";
  const code = wallet.corporateId ? ` · ${wallet.corporateId}` : "";
  const link = wallet.linked ? "" : " · not linked";
  return `${role}${code}${link}`;
}

interface ListedRequest extends CashbackActivity {
  ownerName: string;
  ownerType: CashbackWallet["ownerType"];
  walletKey: string;
}

export default function CashbackWalletsPage() {
  const toast = useToast();
  const [wallets, setWallets] = useState<CashbackWallet[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<PageTab>("requests");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [viewingWallet, setViewingWallet] = useState(false);
  const [decision, setDecision] = useState<ListedRequest | null>(null);
  const [rejecting, setRejecting] = useState<ListedRequest | null>(null);
  const [mode, setMode] = useState("NEFT");
  const [reference, setReference] = useState("");
  const [paidOn, setPaidOn] = useState(todayIso);
  const [busy, setBusy] = useState(false);
  const [requestFilter, setRequestFilter] = useState<RequestFilter>("PENDING");
  const [requestSearch, setRequestSearch] = useState("");
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilter>("ALL");
  const [walletSearch, setWalletSearch] = useState("");

  function load() {
    setLoading(true);
    apiFetch<CashbackWallet[]>("/api/v1/paytrix/cashback-wallets")
      .then((rows) => {
        const ordered = [...rows].sort((left, right) => {
          if (left.ownerType !== right.ownerType) return left.ownerType === "CORPORATE" ? -1 : 1;
          return left.ownerName.localeCompare(right.ownerName);
        });
        setWallets(ordered);
        setSelectedKey((current) =>
          current && ordered.some((row) => walletKey(row) === current) ? current : null,
        );
      })
      .catch((err) => toast.error(err instanceof ApiError ? err.message : "Failed to load cashback wallets"))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
    // toast identity changes every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const requests = useMemo<ListedRequest[]>(
    () => wallets.flatMap((wallet) =>
      wallet.activity.map((row) => ({
        ...row,
        ownerName: wallet.ownerName,
        ownerType: wallet.ownerType,
        walletKey: walletKey(wallet),
      })),
    ).sort((left, right) => new Date(right.requestedAt).getTime() - new Date(left.requestedAt).getTime()),
    [wallets],
  );

  const pendingCount = requests.filter((row) => row.status === "PENDING").length;
  const totals = useMemo(
    () => wallets.reduce(
      (sum, wallet) => ({
        earned: sum.earned + wallet.earned,
        pending: sum.pending + wallet.pendingApproval,
        remaining: sum.remaining + wallet.remaining,
      }),
      { earned: 0, pending: 0, remaining: 0 },
    ),
    [wallets],
  );

  const searchedRequests = useMemo(() => {
    const query = requestSearch.trim().toLowerCase();
    if (!query) return requests;
    return requests.filter((row) =>
      `${row.ownerName} ${requestLabel(row.requestType)} ${row.status} ${row.paymentReferenceId ?? ""} ${row.amount}`
        .toLowerCase()
        .includes(query),
    );
  }, [requests, requestSearch]);
  const requestCounts: Record<RequestFilter, number> = {
    ALL: searchedRequests.length,
    PENDING: searchedRequests.filter((row) => row.status === "PENDING").length,
    APPROVED: searchedRequests.filter((row) => row.status === "APPROVED").length,
    REJECTED: searchedRequests.filter((row) => row.status === "REJECTED").length,
  };
  const visibleRequests = searchedRequests.filter(
    (row) => requestFilter === "ALL" || row.status === requestFilter,
  );

  const visibleWallets = useMemo(() => {
    const query = walletSearch.trim().toLowerCase();
    return wallets.filter((wallet) => {
      if (ownerFilter !== "ALL" && wallet.ownerType !== ownerFilter) return false;
      if (!query) return true;
      return `${wallet.ownerName} ${wallet.corporateId ?? ""} ${ownerLabel(wallet)}`.toLowerCase().includes(query);
    });
  }, [wallets, ownerFilter, walletSearch]);

  const selected = wallets.find((row) => walletKey(row) === selectedKey) ?? null;

  function openWallet(wallet: CashbackWallet) {
    setSelectedKey(walletKey(wallet));
    setViewingWallet(true);
  }

  async function approve() {
    if (!decision) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/paytrix/cashback-wallets/${decision.id}/approve`, {
        method: "POST",
        body: JSON.stringify(
          decision.requestType === "BANK_SETTLEMENT"
            ? { mode, reference, paidOn }
            : {},
        ),
      });
      toast.success(
        decision.requestType === "ADD_TO_WALLET"
          ? "Cashback added to the bill wallet."
          : "Bank settlement recorded.",
      );
      setDecision(null);
      setReference("");
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not approve this request");
    } finally {
      setBusy(false);
    }
  }

  async function reject() {
    if (!rejecting) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/paytrix/cashback-wallets/${rejecting.id}/reject`, { method: "POST" });
      toast.success("Request rejected. The amount is available again.");
      setRejecting(null);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not reject this request");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <PageHeader
        title="Cashback wallets"
        description="Decide redeem requests, then open a wallet to see what it earned."
      />

      {!(tab === "wallets" && viewingWallet) && (
      <div className="grid shrink-0 gap-3 sm:grid-cols-3">
        <StatCard label="Total earned" value={formatInr(totals.earned)} icon={IndianRupee} />
        <StatCard
          label="Pending approval"
          value={formatInr(totals.pending)}
          icon={Inbox}
          tone="warning"
          trend={pendingCount > 0 ? (pendingCount === 1 ? "1 request" : `${pendingCount} requests`) : undefined}
        />
        <StatCard
          label="Available"
          value={formatInr(totals.remaining)}
          icon={Wallet}
          tone="success"
        />
      </div>
      )}

      <div className="flex shrink-0 gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1" role="tablist">
        {PAGE_TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          const count = item.key === "requests" ? pendingCount : wallets.length;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.key)}
              className={cn(
                "flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors",
                active ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800",
              )}
            >
              <Icon size={14} className={active ? "text-indigo-600" : "text-slate-400"} />
              {item.label}
              <span className={cn(
                "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                active ? "bg-indigo-50 text-indigo-700" : "bg-white/70 text-slate-500",
              )}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {tab === "requests" ? (
        <div className="flex min-h-0 flex-1 flex-col gap-4">
          <div className="flex shrink-0 gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
            {REQUEST_FILTERS.map((item) => {
              const active = requestFilter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setRequestFilter(item.key)}
                  className={cn(
                    "flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors",
                    active ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800",
                  )}
                >
                  {item.label}
                  <span className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                    active ? "bg-indigo-50 text-indigo-700" : "bg-white/70 text-slate-500",
                  )}>
                    {requestCounts[item.key]}
                  </span>
                </button>
              );
            })}
          </div>
          <ListCard fitContent={false}>
            <div className="shrink-0 border-b border-slate-100 px-4 py-3">
              <div className="relative sm:max-w-sm">
                <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={requestSearch}
                  onChange={(event) => setRequestSearch(event.target.value)}
                  placeholder="Search name, type, or reference"
                  className={searchClass}
                />
              </div>
            </div>
            {loading ? (
              <TableSkeleton cols={5} />
            ) : visibleRequests.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title={requests.length === 0 ? "No requests yet" : "No requests match"}
                description={
                  requests.length === 0
                    ? "A corporate or salesperson redeem request shows up here."
                    : "Try another status or clear the search."
                }
              />
            ) : (
              <Table>
                <THead columns={["Who", "Type", "Amount", "Status", "Requested", ""]} />
                <TBody>
                  {visibleRequests.map((row) => (
                    <TR key={row.id}>
                      <TD>
                        <button
                          type="button"
                          className="text-left"
                          onClick={() => {
                            setSelectedKey(row.walletKey);
                            setViewingWallet(true);
                            setTab("wallets");
                          }}
                        >
                          <p className="font-semibold text-slate-900">{row.ownerName}</p>
                          <p className="text-[11px] text-slate-400">
                            {row.ownerType === "AGENT" ? "Salesperson" : "Corporate"}
                          </p>
                        </button>
                      </TD>
                      <TD>
                        <p>{requestLabel(row.requestType)}</p>
                        {row.paymentReferenceId && (
                          <p className="font-mono text-[11px] text-slate-400">{row.paymentReferenceId}</p>
                        )}
                      </TD>
                      <TD className="font-mono text-sm font-semibold text-slate-900">{formatInr(row.amount)}</TD>
                      <TD><StatusBadge status={row.status} /></TD>
                      <TD className="text-slate-500">{formatWhen(row.requestedAt)}</TD>
                      <TD>
                        {row.status === "PENDING" ? (
                          <div className="flex justify-end gap-2">
                            <Button size="sm" variant="outline" onClick={() => setRejecting(row)}>Reject</Button>
                            <Button size="sm" onClick={() => { setDecision(row); setPaidOn(todayIso()); }}>Approve</Button>
                          </div>
                        ) : (
                          <span className="block text-right text-xs text-slate-400">—</span>
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </ListCard>
        </div>
      ) : (
        viewingWallet && selected ? (
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
            <div className="flex shrink-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setViewingWallet(false)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <ArrowLeft size={14} />
                All wallets
              </button>
              <span className={cn(
                "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white",
                selected.ownerType === "AGENT" ? "bg-violet-600" : "bg-blue-600",
              )}>
                {selected.ownerType === "AGENT" ? userInitials(selected.ownerName) : <Building2 size={18} />}
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold text-slate-900">{selected.ownerName}</h2>
                <p className="mt-0.5 truncate text-xs text-slate-500">{ownerLabel(selected)}</p>
              </div>
            </div>
            <CashbackWalletView
              key={walletKey(selected)}
              wallet={selected}
              allowRequest={false}
              allowWalletTransfer={false}
              tabs
              compact
            />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-4">
            <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
                {OWNER_FILTERS.map((item) => {
                  const active = ownerFilter === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setOwnerFilter(item.key)}
                      className={cn(
                        "flex min-h-11 shrink-0 items-center rounded-lg px-3 text-xs font-semibold transition-colors",
                        active ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800",
                      )}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <ListCard fitContent={false}>
              <div className="shrink-0 border-b border-slate-100 px-4 py-3">
                <div className="relative sm:max-w-sm">
                  <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={walletSearch}
                    onChange={(event) => setWalletSearch(event.target.value)}
                    placeholder="Search wallets"
                    className={searchClass}
                  />
                </div>
              </div>
              {loading ? (
                <TableSkeleton cols={4} />
              ) : visibleWallets.length === 0 ? (
                <EmptyState
                  icon={Wallet}
                  title={wallets.length === 0 ? "No cashback yet" : "No wallets match"}
                  description={
                    wallets.length === 0
                      ? "A wallet appears when a corporate pays a bill that has a cashback rule."
                      : "Try another name or type."
                  }
                />
              ) : (
                <Table>
                  <THead columns={["Who", "Earned", "Pending", "Available", ""]} />
                  <TBody>
                    {visibleWallets.map((wallet) => (
                      <TR key={walletKey(wallet)} className="cursor-pointer" onClick={() => openWallet(wallet)}>
                        <TD>
                          <div className="flex items-center gap-3">
                            <span className={cn(
                              "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white",
                              wallet.ownerType === "AGENT" ? "bg-violet-600" : "bg-blue-600",
                            )}>
                              {wallet.ownerType === "AGENT" ? userInitials(wallet.ownerName) : <Building2 size={16} />}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-semibold text-slate-900">{wallet.ownerName}</span>
                              <span className="block truncate text-[11px] text-slate-400">{ownerLabel(wallet)}</span>
                            </span>
                          </div>
                        </TD>
                        <TD className="font-mono text-slate-700">{formatInr(wallet.earned)}</TD>
                        <TD className={cn("font-mono", wallet.pendingApproval > 0 ? "font-semibold text-amber-700" : "text-slate-500")}>
                          {formatInr(wallet.pendingApproval)}
                        </TD>
                        <TD className="font-mono text-sm font-semibold text-slate-900">{formatInr(wallet.remaining)}</TD>
                        <TD className="text-right text-xs font-semibold text-indigo-600">Open</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              )}
            </ListCard>
          </div>
        )
      )}

      <Modal
        open={decision !== null}
        onClose={() => setDecision(null)}
        title="Approve request"
        description={
          decision?.requestType === "ADD_TO_WALLET"
            ? `${formatInr(decision.amount)} will be added to ${decision.ownerName}'s bill wallet.`
            : `Record the payment Paytrix makes to ${decision?.ownerName ?? "them"} outside the app.`
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setDecision(null)}>Cancel</Button>
            <Button loading={busy} onClick={() => void approve()}>Approve</Button>
          </>
        }
      >
        {decision?.requestType === "BANK_SETTLEMENT" && (
          <div className="flex flex-col gap-4">
            <SelectField label="Mode" value={mode} onChange={(event) => setMode(event.target.value)}>
              {MODES.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </SelectField>
            <Field label="Reference" value={reference} onChange={(event) => setReference(event.target.value)} />
            <Field label="Paid on" type="date" value={paidOn} onChange={(event) => setPaidOn(event.target.value)} />
          </div>
        )}
      </Modal>

      <Modal
        open={rejecting !== null}
        onClose={() => setRejecting(null)}
        title="Reject request"
        description={rejecting ? `${formatInr(rejecting.amount)} goes back to ${rejecting.ownerName}'s available balance.` : undefined}
        footer={
          <>
            <Button variant="outline" onClick={() => setRejecting(null)}>Cancel</Button>
            <Button variant="danger" loading={busy} onClick={() => void reject()}>Reject</Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">They can request this amount again.</p>
      </Modal>
    </div>
  );
}
