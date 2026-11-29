"use client";

import { useEffect, useState } from "react";
import { Check, Pencil, Plus } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { getUser } from "@/lib/auth";
import { Button } from "@/components/ui/Button";
import { Field, SearchableSelect, Switch } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { Table, TBody, TD, THead, TR } from "@/components/ui/Table";
import { useToast } from "@/components/ui/Toast";

const CATEGORY_OPTIONS = [
  { id: "Electricity", name: "Electricity" },
  { id: "Mobile Postpaid", name: "Mobile Postpaid" },
  { id: "LPG Gas", name: "LPG Gas" },
  { id: "Water", name: "Water" },
  { id: "Insurance", name: "Insurance" },
  { id: "Loan Repayment", name: "Loan Repayment" },
  { id: "Credit Card", name: "Credit Card" },
  { id: "Broadband Postpaid", name: "Broadband Postpaid" },
  { id: "Landline Postpaid", name: "Landline Postpaid" },
  { id: "Municipal Taxes", name: "Municipal Taxes" },
  { id: "Fastag", name: "FASTag" },
] as const;

interface CashbackRule {
  id: string;
  categoryCode: string | null;
  categoryName: string;
  operatorId: string;
  operatorName: string;
  agentSplit: boolean;
  agentName: string | null;
  agentNickname: string | null;
  corporateCashback: number;
  agentCashback: number | null;
  cashback: number;
  isActive: boolean;
}

function percent(value: number | null | undefined) {
  if (value == null) return "—";
  return `${value.toLocaleString("en-IN", { maximumFractionDigits: 3 })}%`;
}

export function CashbackRulesTab({ corporateId }: { corporateId: string }) {
  const toast = useToast();
  const canEdit = getUser()?.role === "SUPER_ADMIN" || getUser()?.role === "ORGANISATION_ADMIN";
  const [rows, setRows] = useState<CashbackRule[]>([]);
  const [salesPersonName, setSalesPersonName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<CashbackRule | null>(null);
  const [creating, setCreating] = useState(false);

  async function load() {
    setLoading(true);
    try {
      setRows(await apiFetch<CashbackRule[]>(`/api/v1/paytrix/cashbacks?corporateId=${encodeURIComponent(corporateId)}`));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to load cashback rules");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    apiFetch<{ salesPersonName?: string | null }>(`/api/v1/paytrix/clients/${encodeURIComponent(corporateId)}`)
      .then((client) => setSalesPersonName(client.salesPersonName?.trim() || null))
      .catch(() => setSalesPersonName(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [corporateId]);

  async function setActive(row: CashbackRule, active: boolean) {
    try {
      const updated = await apiFetch<CashbackRule>(`/api/v1/paytrix/cashbacks/${row.id}/active`, {
        method: "PATCH",
        body: { active },
      });
      setRows((current) => current.map((item) => (item.id === row.id ? updated : item)));
      toast.success(active ? "Cashback rule activated" : "Cashback rule deactivated");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not update the cashback rule");
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          One percentage for each operator. A paid bill uses the active rule at the time it is paid.
        </p>
        {canEdit && (
          <Button size="sm" icon={<Plus size={15} />} onClick={() => setCreating(true)}>
            Add cashback
          </Button>
        )}
      </div>
      {loading ? (
        <TableSkeleton cols={6} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Plus}
          title="No cashback rules"
          description="Add a percentage for an operator. Bills this corporate pays for that operator earn that cashback."
          action={canEdit ? <Button icon={<Plus size={16} />} onClick={() => setCreating(true)}>Add cashback</Button> : undefined}
        />
      ) : (
        <div className="min-h-0 flex-1 overflow-auto rounded-2xl border border-slate-200 bg-white">
          <Table>
            <THead columns={["", "Operator", "Category", "Corporate", "Agent", "Total", ""]} />
            <TBody>
              {rows.map((row) => (
                <TR key={row.id} className={row.isActive ? "" : "text-slate-400"}>
                  <TD>
                    <Switch
                      checked={row.isActive}
                      disabled={!canEdit}
                      title={row.isActive ? "Active" : "Inactive"}
                      onChange={(checked) => void setActive(row, checked)}
                    />
                  </TD>
                  <TD className="font-semibold text-slate-900">{row.operatorName}</TD>
                  <TD>{row.categoryName}</TD>
                  <TD>{percent(row.corporateCashback)}</TD>
                  <TD>
                    {row.agentSplit
                      ? `${salesPersonName ?? "No salesperson"} ${percent(row.agentCashback)}`
                      : "—"}
                  </TD>
                  <TD className="font-semibold text-slate-900">{percent(row.cashback)}</TD>
                  <TD>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => setEditing(row)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                      >
                        <Pencil size={13} />
                        Edit
                      </button>
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      )}
      {(creating || editing) && (
        <CashbackRuleForm
          corporateId={corporateId}
          salesPersonName={salesPersonName}
          editing={editing}
          onClose={(saved) => {
            setCreating(false);
            setEditing(null);
            if (saved) void load();
          }}
        />
      )}
    </div>
  );
}

function CashbackRuleForm({
  corporateId,
  salesPersonName,
  editing,
  onClose,
}: {
  corporateId: string;
  salesPersonName: string | null;
  editing: CashbackRule | null;
  onClose: (saved: boolean) => void;
}) {
  const toast = useToast();
  const [categoryId, setCategoryId] = useState(editing?.categoryCode ?? CATEGORY_OPTIONS[0].id);
  const [operators, setOperators] = useState<{ id: string; name: string }[]>([]);
  const [operatorsLoading, setOperatorsLoading] = useState(false);
  const [operatorIds, setOperatorIds] = useState<string[]>([]);
  const [issues, setIssues] = useState<RuleIssues | null>(null);
  const [corporatePercent, setCorporatePercent] = useState(editing ? String(editing.corporateCashback) : "");
  const [agentSplit, setAgentSplit] = useState(editing?.agentSplit ?? false);
  const [agentPercent, setAgentPercent] = useState(editing?.agentCashback == null ? "" : String(editing.agentCashback));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editing) return;
    let cancelled = false;
    setOperatorsLoading(true);
    apiFetch<Array<{ billerId: string; name: string }>>(
      `/api/v1/paytrix/commissions/providers?categoryId=${encodeURIComponent(categoryId)}`,
    )
      .then((rows) => {
        if (!cancelled) setOperators(rows.map((row) => ({ id: row.billerId, name: row.name || row.billerId })));
      })
      .catch((err) => {
        if (!cancelled) {
          setOperators([]);
          toast.error(err instanceof ApiError ? err.message : "Failed to load operators");
        }
      })
      .finally(() => {
        if (!cancelled) setOperatorsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [categoryId, editing, toast]);

  const corporateValue = corporatePercent.trim() === "" ? Number.NaN : Number(corporatePercent);
  const agentValue = !agentSplit ? 0 : agentPercent.trim() === "" ? Number.NaN : Number(agentPercent);
  const cumulative = Number.isFinite(corporateValue) && Number.isFinite(agentValue) ? corporateValue + agentValue : null;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const rates = {
        corporateCashback: corporateValue,
        agentSplit,
        agentCashback: agentSplit ? agentValue : null,
      };
      if (editing) {
        await apiFetch(`/api/v1/paytrix/cashbacks/${editing.id}`, { method: "PUT", body: rates });
        toast.success("Cashback rule updated");
        onClose(true);
        return;
      }
      const result = await apiFetch<CreateOutcome>("/api/v1/paytrix/cashbacks", {
        method: "POST",
        body: { ...rates, categoryId, operatorIds, corporateId },
      });
      if (result.skipped.length === 0) {
        toast.success(result.created.length === 1 ? "Cashback rule saved" : `${result.created.length} cashback rules saved`);
        onClose(true);
        return;
      }
      setIssues({
        attempted: result.created.length + result.skipped.length,
        created: result.created.length,
        skipped: result.skipped,
      });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not save the cashback rule");
    } finally {
      setSaving(false);
    }
  }

  function acknowledgeIssues() {
    const createdAny = (issues?.created ?? 0) > 0;
    setIssues(null);
    if (createdAny) onClose(true);
  }

  return (
    <>
    <Modal
      open
      onClose={() => !saving && !issues && onClose(false)}
      title={editing ? "Edit cashback" : "Add cashback"}
      description={editing
        ? "The percentage applies to every bill this corporate pays for the operator."
        : "Each selected operator becomes its own rule. The percentage and agent apply to all of them."}
      footer={
        <>
          <Button variant="outline" type="button" onClick={() => onClose(false)} disabled={saving || issues !== null}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="cashback-rule-form"
            loading={saving}
            disabled={issues !== null || (!editing && operatorIds.length === 0) || (agentSplit && !salesPersonName)}
          >
            Save
          </Button>
        </>
      }
    >
      <form id="cashback-rule-form" onSubmit={save} className="flex flex-col gap-4">
        {editing ? (
          <div className="text-sm text-slate-700">
            <p className="font-semibold text-slate-900">{editing.operatorName}</p>
            <p className="text-xs text-slate-500">{editing.categoryName}</p>
          </div>
        ) : (
          <>
            <SearchableSelect
              label="Category"
              value={categoryId}
              onChange={(next) => {
                if (next === categoryId) return;
                setCategoryId(next);
                setOperatorIds([]);
                setIssues(null);
              }}
              placeholder="Select a category..."
              searchPlaceholder="Search categories..."
              options={CATEGORY_OPTIONS.map((item) => ({ value: item.id, label: item.name }))}
            />
            <SearchableSelect
              label="Operators"
              multiple
              value=""
              onChange={() => undefined}
              values={operatorIds}
              onValuesChange={(next) => {
                setOperatorIds(next);
                setIssues(null);
              }}
              loading={operatorsLoading}
              placeholder={operatorsLoading ? "Loading operators..." : "Select operators..."}
              searchPlaceholder="Search operators..."
              options={operators.map((item) => ({ value: item.id, label: item.name }))}
            />
          </>
        )}
        <label className="flex items-center justify-between gap-3 text-sm font-medium text-slate-700">
          Agent split
          <Switch
            checked={agentSplit}
            disabled={!salesPersonName && !agentSplit}
            onChange={(checked) => {
              if (checked && !salesPersonName) return;
              setAgentSplit(checked);
            }}
          />
        </label>
        {!salesPersonName && (
          <p className="text-xs text-slate-500">
            Assign a salesperson to this corporate before splitting cashback.
          </p>
        )}
        {agentSplit && salesPersonName && (
          <>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-[11px] font-medium text-slate-400">Agent</p>
              <p className="text-sm font-semibold text-slate-900">{salesPersonName}</p>
              <p className="mt-1 text-xs text-slate-500">
                The salesperson assigned to this corporate. A later bill uses whoever is assigned when it is paid.
              </p>
            </div>
            <Field
              label="Agent cashback %"
              type="number"
              required
              min={0.001}
              max={100}
              step="0.001"
              value={agentPercent}
              onChange={(event) => setAgentPercent(event.target.value)}
            />
          </>
        )}
        <Field
          label="Corporate cashback %"
          type="number"
          required
          min={0.001}
          max={100}
          step="0.001"
          value={corporatePercent}
          onChange={(event) => setCorporatePercent(event.target.value)}
        />
        <p className="rounded-xl bg-indigo-50 px-3 py-2 text-sm font-semibold text-indigo-950">
          Cumulative cashback {cumulative == null ? "—" : percent(cumulative)}
        </p>
      </form>
    </Modal>
    {issues && <InvalidRulesModal issues={issues} onOk={acknowledgeIssues} />}
    </>
  );
}

interface CreateOutcome {
  created: CashbackRule[];
  skipped: { operatorId: string; operatorName: string; message: string }[];
}

interface RuleIssues {
  attempted: number;
  created: number;
  skipped: CreateOutcome["skipped"];
}

function InvalidRulesModal({ issues, onOk }: { issues: RuleIssues; onOk: () => void }) {
  const invalid = issues.skipped.length;
  const countLabel = `${invalid} of ${issues.attempted} ${issues.attempted === 1 ? "rule" : "rules"} ${invalid === 1 ? "was" : "were"} invalid`;
  const createdLabel = issues.created === 0
    ? "No rules were created."
    : issues.created === 1
      ? "1 rule was created."
      : `${issues.created} rules were created.`;

  return (
    <Modal
      open
      raised
      size="xl"
      onClose={onOk}
      title={issues.created === 0 ? "Rules were not created" : "Some rules were not created"}
      description={issues.created === 0
        ? "Each row is a rule that failed validation."
        : "The valid rules are already saved. Each row is a rule that failed validation."}
      footer={<Button icon={<Check size={15} />} onClick={onOk}>OK</Button>}
    >
      <div className="rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3">
        <p className="text-sm font-semibold text-indigo-950">{countLabel}</p>
        <p className="mt-0.5 text-xs text-indigo-800/80">{createdLabel}</p>
      </div>
      <ul className="mt-3 max-h-80 overflow-y-auto rounded-xl border border-slate-200">
        {issues.skipped.map((item) => (
          <li key={item.operatorId} className="border-b border-slate-100 px-4 py-3 last:border-b-0">
            <p className="text-sm font-semibold text-slate-900">{item.operatorName}</p>
            <p className="mt-1 text-xs font-medium leading-5 text-rose-700">{item.message}</p>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
