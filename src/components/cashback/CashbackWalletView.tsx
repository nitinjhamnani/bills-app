"use client";

import { useMemo, useState } from "react";
import { ChevronRight, Inbox, IndianRupee, Search, Wallet } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatInr } from "@/lib/report-format";
import { StatusBadge } from "@/components/StatusBadge";
import { StatCard } from "@/components/ui/StatCard";
import { ListCard, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Field, SelectField } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/EmptyState";
import { Table, TBody, TD, THead, TR } from "@/components/ui/Table";

export interface CashbackCredit {
  id: string;
  operatorName: string | null;
  corporateName: string | null;
  billAmount: number;
  cashbackPercent: number;
  cashbackAmount: number;
  billPaidOn: string;
}

export interface CashbackActivity {
  id: string;
  requestType: "ADD_TO_WALLET" | "BANK_SETTLEMENT";
  amount: number;
  status: "PENDING" | "APPROVED" | "REJECTED";
  requestedAt: string;
  decidedAt: string | null;
  paymentMode: string | null;
  paymentReferenceId: string | null;
  paymentMadeOn: string | null;
}

export interface CashbackWallet {
  ownerType: "CORPORATE" | "AGENT";
  corporateId: string | null;
  agentUserId: string | null;
  ownerName: string;
  linked: boolean;
  earned: number;
  pendingApproval: number;
  remaining: number;
  credits: CashbackCredit[];
  activity: CashbackActivity[];
}

function when(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

function percent(value: number) {
  return `${value.toLocaleString("en-IN", { maximumFractionDigits: 3 })}%`;
}

function requestLabel(type: CashbackActivity["requestType"]) {
  return type === "ADD_TO_WALLET" ? "Add to bill wallet" : "Bank settlement";
}

interface LedgerLine {
  id: string;
  at: string;
  title: string;
  detail: string;
  credit: number | null;
  debit: number | null;
  balance: number;
}

function ledgerLines(wallet: CashbackWallet): LedgerLine[] {
  const events: Array<Omit<LedgerLine, "balance"> & { time: number }> = [];
  for (const row of wallet.credits) {
    events.push({
      id: `credit-${row.id}`,
      at: row.billPaidOn,
      title: row.operatorName || "Rewards earned",
      detail: `Bill ${formatInr(row.billAmount)} · ${percent(row.cashbackPercent)}`,
      credit: row.cashbackAmount,
      debit: null,
      time: new Date(row.billPaidOn).getTime(),
    });
  }
  for (const row of wallet.activity) {
    if (row.status !== "APPROVED") continue;
    const at = row.paymentMadeOn || row.decidedAt || row.requestedAt;
    events.push({
      id: `debit-${row.id}`,
      at,
      title: row.requestType === "ADD_TO_WALLET" ? "Added to bill wallet" : "Bank settlement",
      detail:
        row.requestType === "BANK_SETTLEMENT"
          ? [row.paymentMode, row.paymentReferenceId].filter(Boolean).join(" · ") || "Settled outside Paytrix"
          : "Moved into the bill wallet",
      credit: null,
      debit: row.amount,
      time: new Date(at).getTime(),
    });
  }
  events.sort((left, right) => left.time - right.time);
  let balance = 0;
  return events
    .map((event) => {
      balance = Math.round((balance + (event.credit ?? 0) - (event.debit ?? 0)) * 100) / 100;
      return { ...event, balance };
    })
    .reverse();
}

const CLIENT_TABS = [
  { key: "ledger", label: "Ledger", icon: Wallet },
  { key: "requests", label: "Wallet requests", icon: Inbox },
  { key: "earnings", label: "Rewards", icon: IndianRupee },
] as const;

type ClientTab = (typeof CLIENT_TABS)[number]["key"];
type LedgerFilter = "ALL" | "CREDIT" | "DEBIT";
type RequestFilter = "ALL" | "PENDING" | "APPROVED" | "REJECTED";

const LEDGER_FILTERS: { key: LedgerFilter; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "CREDIT", label: "Credits" },
  { key: "DEBIT", label: "Debits" },
];

const REQUEST_FILTERS: { key: RequestFilter; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "PENDING", label: "Pending" },
  { key: "APPROVED", label: "Approved" },
  { key: "REJECTED", label: "Rejected" },
];

const searchClass =
  "min-h-11 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20";

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

function movementOf(row: LedgerLine): "CREDIT" | "DEBIT" {
  return row.credit == null ? "DEBIT" : "CREDIT";
}

function FilterChips<T extends string>({
  items,
  value,
  counts,
  onChange,
}: {
  items: { key: T; label: string }[];
  value: T;
  counts: Record<T, number>;
  onChange: (key: T) => void;
}) {
  return (
    <div className="flex shrink-0 gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
      {items.map((item) => {
        const active = value === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onChange(item.key)}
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
  );
}

function InfoField({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-medium text-slate-400">{label}</dt>
      <dd className="mt-1 truncate text-sm font-medium text-slate-900">{value}</dd>
    </div>
  );
}

export function CashbackWalletView({
  wallet,
  allowRequest,
  allowWalletTransfer,
  requesting,
  onRedeem,
  tabs = false,
  compact = false,
}: {
  wallet: CashbackWallet;
  allowRequest: boolean;
  allowWalletTransfer: boolean;
  requesting?: boolean;
  onRedeem?: (amount: string, requestType: "ADD_TO_WALLET" | "BANK_SETTLEMENT") => Promise<void>;
  tabs?: boolean;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<ClientTab>("ledger");
  const [amount, setAmount] = useState("");
  const [requestType, setRequestType] = useState<"ADD_TO_WALLET" | "BANK_SETTLEMENT">(
    allowWalletTransfer ? "ADD_TO_WALLET" : "BANK_SETTLEMENT",
  );
  const canRequest = allowRequest && wallet.linked && wallet.remaining > 0;
  const ledger = useMemo(() => ledgerLines(wallet), [wallet]);
  const redeemLabel = tabs ? "Redeem" : "Request redemption";
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>("ALL");
  const [ledgerSearch, setLedgerSearch] = useState("");
  const [selectedLedger, setSelectedLedger] = useState<LedgerLine | null>(null);
  const [requestFilter, setRequestFilter] = useState<RequestFilter>("ALL");
  const [requestSearch, setRequestSearch] = useState("");
  const [selectedRequest, setSelectedRequest] = useState<CashbackActivity | null>(null);

  const searchedLedger = useMemo(() => {
    const query = ledgerSearch.trim().toLowerCase();
    if (!query) return ledger;
    return ledger.filter((row) =>
      `${row.title} ${row.detail} ${movementOf(row) === "CREDIT" ? "credit" : "debit"}`.toLowerCase().includes(query),
    );
  }, [ledger, ledgerSearch]);
  const ledgerCounts: Record<LedgerFilter, number> = {
    ALL: searchedLedger.length,
    CREDIT: searchedLedger.filter((row) => movementOf(row) === "CREDIT").length,
    DEBIT: searchedLedger.filter((row) => movementOf(row) === "DEBIT").length,
  };
  const visibleLedger = searchedLedger.filter(
    (row) => ledgerFilter === "ALL" || movementOf(row) === ledgerFilter,
  );

  const searchedRequests = useMemo(() => {
    const query = requestSearch.trim().toLowerCase();
    if (!query) return wallet.activity;
    return wallet.activity.filter((row) => {
      const type = requestLabel(row.requestType);
      return (
        type.toLowerCase().includes(query) ||
        (row.paymentReferenceId ?? "").toLowerCase().includes(query) ||
        (row.paymentMode ?? "").toLowerCase().includes(query) ||
        row.status.toLowerCase().includes(query) ||
        String(row.amount).includes(query)
      );
    });
  }, [wallet.activity, requestSearch]);
  const requestCounts: Record<RequestFilter, number> = {
    ALL: searchedRequests.length,
    PENDING: searchedRequests.filter((row) => row.status === "PENDING").length,
    APPROVED: searchedRequests.filter((row) => row.status === "APPROVED").length,
    REJECTED: searchedRequests.filter((row) => row.status === "REJECTED").length,
  };
  const visibleRequests = searchedRequests.filter(
    (row) => requestFilter === "ALL" || row.status === requestFilter,
  );

  async function submit() {
    if (!onRedeem) return;
    try {
      await onRedeem(amount.trim(), allowWalletTransfer ? requestType : "BANK_SETTLEMENT");
      setAmount("");
      setOpen(false);
    } catch {
      // The caller shows the error and leaves this form open.
    }
  }

  const earningsTable = wallet.credits.length === 0 ? (
    <EmptyState
      icon={IndianRupee}
      title="No rewards yet"
      description="Rewards appear here when a paid bill matches a reward rule."
    />
  ) : (
    <Table>
      <THead columns={["Operator", "Bill", "Reward", "Earned on"]} />
      <TBody>
        {wallet.credits.map((row) => (
          <TR key={row.id}>
            <TD>{row.operatorName || "—"}</TD>
            <TD>
              <p>{formatInr(row.billAmount)}</p>
              <p className="text-[11px] text-slate-400">{row.corporateName || "—"}</p>
            </TD>
            <TD>
              <p className="font-semibold text-slate-900">{formatInr(row.cashbackAmount)}</p>
              <p className="text-[11px] text-slate-400">{percent(row.cashbackPercent)}</p>
            </TD>
            <TD>{when(row.billPaidOn)}</TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );

  const requestsTable = wallet.activity.length === 0 ? (
    <EmptyState
      icon={Wallet}
      title="No wallet requests yet"
      description="A redeem request shows up here."
    />
  ) : (
    <Table>
      <THead columns={["Requested", "Type", "Amount", "Status"]} />
      <TBody>
        {wallet.activity.map((row) => (
          <TR key={row.id}>
            <TD>{when(row.requestedAt)}</TD>
            <TD>{requestLabel(row.requestType)}</TD>
            <TD className="font-semibold text-slate-900">{formatInr(row.amount)}</TD>
            <TD>
              <StatusBadge
                status={row.status}
                label={
                  row.status === "PENDING"
                    ? "Pending approval"
                    : row.status === "APPROVED"
                      ? row.requestType === "ADD_TO_WALLET"
                        ? "Added to bill wallet"
                        : "Settled"
                      : "Rejected"
                }
              />
              {row.status === "APPROVED" && row.requestType === "BANK_SETTLEMENT" && (
                <p className="mt-1 text-[11px] text-slate-400">
                  {[row.paymentMode, row.paymentReferenceId, when(row.paymentMadeOn)]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );

  const counts: Record<ClientTab, number> = {
    ledger: ledger.length,
    requests: wallet.activity.length,
    earnings: wallet.credits.length,
  };

  return (
    <div className={cn("flex flex-col gap-4", tabs && "min-h-0 flex-1")}>
      <div className={cn("flex flex-col gap-3", tabs && !compact && "lg:flex-row lg:items-stretch")}>
        {compact ? (
          <div className="grid grid-cols-3 gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-400">Total earned</p>
              <p className="mt-0.5 truncate font-mono text-lg font-semibold text-slate-900">{formatInr(wallet.earned)}</p>
            </div>
            <div className="min-w-0">
              <p className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-400">Pending approval</p>
              <p className="mt-0.5 truncate font-mono text-lg font-semibold text-amber-700">{formatInr(wallet.pendingApproval)}</p>
            </div>
            <div className="min-w-0">
              <p className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-400">Available</p>
              <p className="mt-0.5 truncate font-mono text-lg font-semibold text-emerald-700">{formatInr(wallet.remaining)}</p>
            </div>
          </div>
        ) : (
        <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-3">
          <StatCard
            label="Total earned"
            value={formatInr(wallet.earned)}
            trend="Rewards from bills already paid"
            icon={IndianRupee}
          />
          <StatCard
            label="Pending approval"
            value={formatInr(wallet.pendingApproval)}
            trend="Requested, waiting for Paytrix"
            icon={IndianRupee}
            tone="warning"
          />
          <StatCard
            label="Available balance"
            value={formatInr(wallet.remaining)}
            trend="Still available to redeem"
            icon={Wallet}
            tone="success"
          />
        </div>
        )}
        {tabs && allowRequest && (
          <Button className="min-h-11 w-full lg:h-auto lg:w-36 lg:self-stretch" disabled={!canRequest} onClick={() => setOpen(true)}>
            Redeem
          </Button>
        )}
      </div>

      {!wallet.linked && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          This reward is not linked to a salesperson, so it cannot be requested yet.
        </p>
      )}

      {tabs && (
        <div className="flex shrink-0 gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Rewards wallet">
          {CLIENT_TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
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
                <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-bold", active ? "bg-indigo-50 text-indigo-700" : "bg-white/70 text-slate-500")}>
                  {counts[item.key]}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {tabs ? (
        tab === "earnings" ? (
          <ListCard fitContent={false}>
            <CardHeader
              title="Rewards"
              description="Each row is a reward from a bill this company paid."
            />
            {earningsTable}
          </ListCard>
        ) : tab === "ledger" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-4">
            <FilterChips items={LEDGER_FILTERS} value={ledgerFilter} counts={ledgerCounts} onChange={setLedgerFilter} />
            <ListCard fitContent={false}>
              <div className="shrink-0 border-b border-slate-100 px-4 py-3">
                <div className="relative sm:max-w-sm">
                  <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={ledgerSearch}
                    onChange={(event) => setLedgerSearch(event.target.value)}
                    placeholder="Search category or note"
                    className={searchClass}
                  />
                </div>
              </div>
              {visibleLedger.length === 0 ? (
                <EmptyState
                  icon={Wallet}
                  title={ledger.length === 0 ? "No movement yet" : "No entries match"}
                  description={
                    ledger.length === 0
                      ? "Credits and redemptions will show up here."
                      : "Try another filter or clear the search."
                  }
                />
              ) : (
                <Table>
                  <THead columns={["When", "Movement", "Category", "Amount", "Balance after", ""]} />
                  <TBody>
                    {visibleLedger.map((row) => {
                      const credit = movementOf(row) === "CREDIT";
                      return (
                        <TR key={row.id} className="cursor-pointer" onClick={() => setSelectedLedger(row)}>
                          <TD className="text-slate-500">{formatWhen(row.at)}</TD>
                          <TD>
                            <span className={cn(
                              "inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1",
                              credit
                                ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                                : "bg-rose-50 text-rose-800 ring-rose-200",
                            )}>
                              {credit ? "Credit" : "Debit"}
                            </span>
                          </TD>
                          <TD>{row.title}</TD>
                          <TD className={cn("font-mono text-sm font-semibold", credit ? "text-emerald-700" : "text-rose-700")}>
                            {credit ? "+" : "−"}
                            {formatInr(credit ? row.credit ?? 0 : row.debit ?? 0)}
                          </TD>
                          <TD className="font-mono text-slate-700">{formatInr(row.balance)}</TD>
                          <TD>
                            <ChevronRight size={16} className="ml-auto text-slate-300" />
                          </TD>
                        </TR>
                      );
                    })}
                  </TBody>
                </Table>
              )}
            </ListCard>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-4">
            <FilterChips items={REQUEST_FILTERS} value={requestFilter} counts={requestCounts} onChange={setRequestFilter} />
            <ListCard fitContent={false}>
              <div className="shrink-0 border-b border-slate-100 px-4 py-3">
                <div className="relative sm:max-w-sm">
                  <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={requestSearch}
                    onChange={(event) => setRequestSearch(event.target.value)}
                    placeholder="Search reference, type, or amount"
                    className={searchClass}
                  />
                </div>
              </div>
              {visibleRequests.length === 0 ? (
                <EmptyState
                  icon={Inbox}
                  title={wallet.activity.length === 0 ? "No wallet requests" : "No requests match"}
                  description={
                    wallet.activity.length === 0
                      ? "A redeem request stays here until Paytrix decides it."
                      : "Try another status or clear the search."
                  }
                />
              ) : (
                <Table>
                  <THead columns={["Amount", "Type", "Reference", "Status", "Requested", ""]} />
                  <TBody>
                    {visibleRequests.map((row) => (
                      <TR key={row.id} className="cursor-pointer" onClick={() => setSelectedRequest(row)}>
                        <TD className="font-mono text-sm font-semibold text-slate-900">{formatInr(row.amount)}</TD>
                        <TD>{requestLabel(row.requestType)}</TD>
                        <TD className="font-mono text-slate-600">{row.paymentReferenceId ?? "—"}</TD>
                        <TD>
                          <StatusBadge status={row.status} />
                        </TD>
                        <TD className="text-slate-500">{formatWhen(row.requestedAt)}</TD>
                        <TD>
                          <ChevronRight size={16} className="ml-auto text-slate-300" />
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              )}
            </ListCard>
          </div>
        )
      ) : (
        <>
          <ListCard>
            <CardHeader
              title="Rewards earned"
              description="Each row is a reward from a bill the corporate paid."
              actions={
                allowRequest ? (
                  <Button disabled={!canRequest} onClick={() => setOpen(true)}>
                    {redeemLabel}
                  </Button>
                ) : undefined
              }
            />
            {earningsTable}
          </ListCard>
          <ListCard>
            <CardHeader
              title="Wallet activity"
              description="Requests that hold or take money out of this balance."
            />
            {requestsTable}
          </ListCard>
        </>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={redeemLabel}
        description={`Available balance ${formatInr(wallet.remaining)}. A request holds this amount until Paytrix decides it.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button loading={requesting} onClick={() => void submit()}>
              Submit request
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field
            label="Amount"
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder={wallet.remaining.toFixed(2)}
          />
          {allowWalletTransfer ? (
            <SelectField label="How should this be paid" value={requestType} onChange={(event) => setRequestType(event.target.value as "ADD_TO_WALLET" | "BANK_SETTLEMENT")}>
              <option value="ADD_TO_WALLET">Add it to the bill wallet</option>
              <option value="BANK_SETTLEMENT">Settle it to the bank account</option>
            </SelectField>
          ) : (
            <p className="text-sm text-slate-600">
              Paytrix will settle this amount to you outside the app. This wallet cannot be moved into a bill wallet.
            </p>
          )}
        </div>
      </Modal>

      <Modal
        open={selectedLedger !== null}
        onClose={() => setSelectedLedger(null)}
        title="Ledger entry"
        description={selectedLedger ? formatWhen(selectedLedger.at) : undefined}
      >
        {selectedLedger && (
          <div className="flex flex-col gap-5">
            <div className="flex items-center justify-between gap-3">
              <span className={cn(
                "inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1",
                movementOf(selectedLedger) === "CREDIT"
                  ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                  : "bg-rose-50 text-rose-800 ring-rose-200",
              )}>
                {movementOf(selectedLedger) === "CREDIT" ? "Credit" : "Debit"}
              </span>
              <p className={cn(
                "font-mono text-lg font-semibold",
                movementOf(selectedLedger) === "CREDIT" ? "text-emerald-700" : "text-rose-700",
              )}>
                {movementOf(selectedLedger) === "CREDIT" ? "+" : "−"}
                {formatInr(movementOf(selectedLedger) === "CREDIT" ? selectedLedger.credit ?? 0 : selectedLedger.debit ?? 0)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
                <InfoField label="Category" value={selectedLedger.title} />
                <InfoField label="Balance after" value={formatInr(selectedLedger.balance)} />
                <InfoField label="Note" value={selectedLedger.detail || "—"} />
              </dl>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={selectedRequest !== null}
        onClose={() => setSelectedRequest(null)}
        title="Wallet request"
        description="The rewards balance changes only after Paytrix accepts this request."
      >
        {selectedRequest && (
          <div className="flex flex-col gap-5">
            <div className="flex items-center justify-between gap-3">
              <StatusBadge status={selectedRequest.status} />
              <p className="text-xs font-medium text-slate-500">{formatWhen(selectedRequest.requestedAt)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
                <InfoField label="Amount" value={formatInr(selectedRequest.amount)} />
                <InfoField label="Type" value={requestLabel(selectedRequest.requestType)} />
                <InfoField label="Mode" value={selectedRequest.paymentMode ?? "—"} />
                <InfoField label="Reference" value={selectedRequest.paymentReferenceId ?? "—"} />
                <InfoField
                  label="Decided"
                  value={selectedRequest.decidedAt ? formatWhen(selectedRequest.decidedAt) : "—"}
                />
                <InfoField
                  label="Paid on"
                  value={selectedRequest.paymentMadeOn ? when(selectedRequest.paymentMadeOn) : "—"}
                />
              </dl>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
