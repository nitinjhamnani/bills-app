"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { Button } from "@/components/ui/Button";
import { Field, SearchableSelect } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import type { Client } from "@/lib/types";
import { formatRange, type Commission, type CommissionRange } from "./format";

interface Named { id: string; name: string }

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

/** Adds approved commissions for one operator, or edits the range and rate of one. */
export function CommissionForm({
  editing,
  defaultVendorId,
  onClose,
}: {
  editing?: Commission;
  defaultVendorId?: string;
  onClose: (saved: boolean) => void;
}) {
  const toast = useToast();
  const [ranges, setRanges] = useState<CommissionRange[]>([]);
  const [rangesLoading, setRangesLoading] = useState(false);
  const [operators, setOperators] = useState<Named[]>([]);
  const [operatorsLoading, setOperatorsLoading] = useState(false);
  const [vendors, setVendors] = useState<Client[]>([]);
  const [categoryId, setCategoryId] = useState<string>(editing?.categoryCode || CATEGORY_OPTIONS[0].id);
  const [operatorId, setOperatorId] = useState(editing?.operatorId ?? "");
  const [vendorId, setVendorId] = useState(editing?.vendorId ?? defaultVendorId ?? "");
  const [rangeIds, setRangeIds] = useState<string[]>(editing ? [editing.rangeId] : []);
  const [commission, setCommission] = useState(editing ? String(editing.commission) : "");
  const [saving, setSaving] = useState(false);
  const [issues, setIssues] = useState<RuleIssues | null>(null);

  const selectedCategory = editing?.categoryCode || categoryId;
  const selectedOperator = editing?.operatorId || operatorId;

  useEffect(() => {
    if (editing || defaultVendorId) return;
    apiFetch<Client[]>("/api/v1/paytrix/clients")
      .then((rows) =>
        setVendors(
          rows.filter(
            (row) =>
              row.clientType === "VENDOR" &&
              (row.status === "ACTIVE" || row.status === "PENDING"),
          ),
        ),
      )
      .catch(() => setVendors([]));
  }, [editing, defaultVendorId]);

  useEffect(() => {
    if (editing) return;
    let cancelled = false;
    setOperators([]);
    setOperatorsLoading(true);
    apiFetch<Array<{ billerId: string; name: string }>>(
      `/api/v1/paytrix/commissions/providers?categoryId=${encodeURIComponent(categoryId)}`,
    )
      .then((rows) => {
        if (cancelled) return;
        setOperators(rows.map((row) => ({ id: row.billerId, name: row.name || row.billerId })));
      })
      .catch((err) => {
        if (cancelled) return;
        setOperators([]);
        toast.error(err instanceof ApiError ? err.message : "Failed to load operators");
      })
      .finally(() => {
        if (!cancelled) setOperatorsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [editing, categoryId, toast]);

  useEffect(() => {
    if (!selectedCategory || !selectedOperator) {
      setRanges([]);
      return;
    }
    let cancelled = false;
    setRangesLoading(true);
    const params = new URLSearchParams({ categoryId: selectedCategory, operatorId: selectedOperator });
    apiFetch<CommissionRange[]>(`/api/v1/paytrix/commissions/ranges?${params.toString()}`)
      .then((rows) => {
        if (!cancelled) setRanges(rows);
      })
      .catch(() => {
        if (!cancelled) setRanges([]);
      })
      .finally(() => {
        if (!cancelled) setRangesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCategory, selectedOperator]);

  const rangeChoices = ranges.filter((range) => range.isActive || (editing != null && range.id === editing.rangeId));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (rangeIds.length === 0) return;
    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/api/v1/paytrix/commissions/${editing.id}`, {
          method: "PUT",
          body: { rangeId: rangeIds[0], commission: Number(commission) },
        });
        toast.success("Commission updated");
        onClose(true);
        return;
      }
      const result = await apiFetch<CreateOutcome>("/api/v1/paytrix/commissions", {
        method: "POST",
        body: { categoryId, operatorId, rangeIds, vendorId, commission: Number(commission) },
      });
      if (result.skipped.length === 0) {
        toast.success(result.created.length === 1 ? "Vendor rule saved" : `${result.created.length} vendor rules saved`);
        onClose(true);
        return;
      }
      setIssues({
        attempted: result.created.length + result.skipped.length,
        created: result.created.length,
        skipped: result.skipped,
      });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not save this commission");
    } finally {
      setSaving(false);
    }
  }

  const ready = (editing || (operatorId !== "" && vendorId !== "")) && rangeIds.length > 0 && commission.trim() !== "";

  function acknowledgeIssues() {
    const createdAny = (issues?.created ?? 0) > 0;
    setIssues(null);
    if (createdAny) onClose(true);
  }

  return (
    <>
    <Modal
      open
      onClose={saving || issues ? () => undefined : () => onClose(false)}
      size="md"
      title={editing ? "Edit commission" : "Add vendor rule"}
      description={editing
        ? "The percent can change, or the vendor can move to another range of this operator."
        : "Each selected range becomes its own approved rule at this percent."}
      footer={
        <>
          <Button variant="outline" onClick={() => onClose(false)} disabled={saving || issues !== null}>
            Cancel
          </Button>
          <Button form="commission-form" type="submit" loading={saving} disabled={!ready || issues !== null}>{editing ? "Save changes" : "Save"}</Button>
        </>
      }
    >
      <form id="commission-form" onSubmit={save} className="flex flex-col gap-4">
        {editing ? (
          <dl className="grid grid-cols-[6.5rem_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-slate-500">Category</dt>
            <dd className="font-medium text-slate-900">{editing.categoryName}</dd>
            <dt className="text-slate-500">Operator</dt>
            <dd className="font-medium text-slate-900">{editing.operatorName}</dd>
            <dt className="text-slate-500">Vendor</dt>
            <dd className="font-medium text-slate-900">{editing.vendorName}</dd>
          </dl>
        ) : (
          <>
            <SearchableSelect
              label="Category"
              value={categoryId}
              onChange={(next) => {
                if (next === categoryId) return;
                setCategoryId(next);
                setOperatorId("");
                setRangeIds([]);
                setIssues(null);
              }}
              placeholder="Select a category..."
              searchPlaceholder="Search categories..."
              options={CATEGORY_OPTIONS.map((item) => ({
                value: item.id,
                label: item.name,
              }))}
            />
            <SearchableSelect
              label="Operator"
              value={operatorId}
              onChange={(next) => {
                setOperatorId(next);
                setRangeIds([]);
                setIssues(null);
              }}
              loading={operatorsLoading}
              placeholder={operatorsLoading ? "Loading operators..." : "Select an operator..."}
              searchPlaceholder="Search operators..."
              options={operators.map((item) => ({
                value: item.id,
                label: item.name,
              }))}
            />
            <SearchableSelect
              label="Ranges"
              multiple
              value=""
              values={rangeIds}
              onValuesChange={setRangeIds}
              loading={rangesLoading}
              placeholder={
                !operatorId
                  ? "Select an operator first"
                  : rangesLoading
                    ? "Loading ranges..."
                    : rangeChoices.length === 0
                      ? "No ranges for this operator"
                      : "Select ranges..."
              }
              searchPlaceholder="Search ranges..."
              options={rangeChoices.map((range) => ({
                value: range.id,
                label: formatRange(range.minAmount, range.maxAmount),
              }))}
            />
            {!defaultVendorId && (
              <SearchableSelect
                label="Vendor"
                value={vendorId}
                onChange={setVendorId}
                placeholder="Select a vendor..."
                searchPlaceholder="Search vendors..."
                options={vendors.map((vendor) => ({
                  value: vendor.id,
                  label: vendor.clientName,
                  sublabel: vendor.clientCode ?? undefined,
                }))}
              />
            )}
          </>
        )}
        {editing && (
          <SearchableSelect
            label="Range"
            value={rangeIds[0] ?? ""}
            onChange={(next) => setRangeIds(next ? [next] : [])}
            loading={rangesLoading}
            placeholder={
              rangesLoading
                ? "Loading ranges..."
                : rangeChoices.length === 0
                  ? "No ranges for this operator"
                  : "Select a range"
            }
            searchPlaceholder="Search ranges..."
            options={rangeChoices.map((range) => ({
              value: range.id,
              label: formatRange(range.minAmount, range.maxAmount),
            }))}
          />
        )}
        <Field
          label="Commission %"
          type="number"
          required
          min={0.001}
          max={100}
          step="0.001"
          value={commission}
          onChange={(e) => setCommission(e.target.value)}
        />
      </form>
    </Modal>
    {issues && (
      <InvalidRulesModal
        issues={issues}
        onOk={acknowledgeIssues}
      />
    )}
    </>
  );
}

interface CreateOutcome {
  created: Commission[];
  skipped: { rangeId: string; label: string; message: string }[];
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
      footer={
        <Button icon={<Check size={15} />} onClick={onOk}>OK</Button>
      }
    >
      <div className="rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3">
        <p className="text-sm font-semibold text-indigo-950">{countLabel}</p>
        <p className="mt-0.5 text-xs text-indigo-800/80">{createdLabel}</p>
      </div>
      <ul className="mt-3 max-h-80 overflow-y-auto rounded-xl border border-slate-200">
        {issues.skipped.map((item) => (
          <li key={item.rangeId} className="border-b border-slate-100 px-4 py-3 last:border-b-0">
            <p className="text-sm font-semibold text-slate-900">{item.label}</p>
            <p className="mt-1 text-xs font-medium leading-5 text-rose-700">{item.message}</p>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
