"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CellarUnit, Wine } from "@/lib/types";
import { useT } from "@/lib/i18n";
import { DEFAULT_CELLAR_COLS, DEFAULT_CELLAR_ROWS } from "@/lib/supabase/map";
import { wineFitsGrid } from "@/lib/wines";

type Props = {
  cellars: CellarUnit[];
  wines: Wine[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onAdd: (input: {
    name: string;
    cols: number;
    rows: string[];
  }) => Promise<unknown>;
  onUpdate: (
    id: string,
    patch: Partial<Pick<CellarUnit, "name" | "cols" | "rows">>
  ) => Promise<boolean>;
  onDelete: (id: string) => Promise<void>;
};

function rowsFromCount(n: number): string[] {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const count = Math.min(26, Math.max(1, n));
  return letters.slice(0, count).split("");
}

function clampCount(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function CellarUnitsBar({
  cellars,
  wines,
  activeId,
  onSelect,
  onAdd,
  onUpdate,
  onDelete,
}: Props) {
  const t = useT();
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [cols, setCols] = useState(DEFAULT_CELLAR_COLS);
  const [rowCount, setRowCount] = useState(DEFAULT_CELLAR_ROWS.length);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of wines) {
      if (!w.cellarId) continue;
      map.set(w.cellarId, (map.get(w.cellarId) ?? 0) + 1);
    }
    return map;
  }, [wines]);

  const fuera = wines.filter(
    (w) => w.slot === "abajo" || !w.slot
  ).length;

  const editorOpen = creating || Boolean(editingId);

  useEffect(() => {
    if (!editorOpen) return;
    editorRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [editorOpen, editingId]);

  function openCreate() {
    setSaveError(false);
    setCreating(true);
    setEditingId(null);
    setName(t("units.defaultName", { n: cellars.length + 1 }));
    setCols(DEFAULT_CELLAR_COLS);
    setRowCount(DEFAULT_CELLAR_ROWS.length);
  }

  function openEdit(unit: CellarUnit) {
    setSaveError(false);
    setEditingId(unit.id);
    setCreating(false);
    setName(unit.name);
    setCols(unit.cols);
    setRowCount(unit.rows.length);
  }

  async function save() {
    setBusy(true);
    setSaveError(false);
    try {
      const rows = rowsFromCount(rowCount);
      const nextCols = clampCount(cols, 1, 24);
      if (creating) {
        const created = await onAdd({ name, cols: nextCols, rows });
        if (created) setCreating(false);
        else setSaveError(true);
      } else if (editingId) {
        const ok = await onUpdate(editingId, {
          name,
          cols: nextCols,
          rows,
        });
        if (ok) setEditingId(null);
        else setSaveError(true);
      }
    } finally {
      setBusy(false);
    }
  }

  const gridRows = rowsFromCount(rowCount).join("");
  const overflowCount = useMemo(() => {
    if (!editingId) return 0;
    const rows = rowsFromCount(rowCount);
    const nextCols = clampCount(cols, 1, 24);
    return wines.filter(
      (w) =>
        w.cellarId === editingId &&
        Boolean(w.slot) &&
        w.slot !== "abajo" &&
        !wineFitsGrid(w, nextCols, rows)
    ).length;
  }, [editingId, wines, cols, rowCount]);

  return (
    <section className="panel-quiet p-2.5 sm:p-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-base font-bold text-ink">
            {t("units.yourUnits")}
          </p>
          <p className="mt-0.5 text-sm text-ink-soft">
            {t("units.unitsHint", { count: fuera })}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-ghost min-h-[36px] px-3 text-sm"
          onClick={openCreate}
        >
          {t("units.newUnit")}
        </button>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {cellars.map((c) => {
          const active = c.id === activeId;
          const n = counts.get(c.id) ?? 0;
          return (
            <div key={c.id} className="inline-flex items-stretch">
              <button
                type="button"
                onClick={() => onSelect(c.id)}
                className={[
                  "min-h-[48px] rounded-l-[14px] border px-3 py-2 text-left text-base transition",
                  active
                    ? "border-[rgba(110,31,44,0.35)] bg-[rgba(110,31,44,0.1)] font-medium text-ink"
                    : "border-[rgba(20,18,16,0.1)] bg-[rgba(255,252,247,0.45)] text-ink hover:border-[rgba(110,31,44,0.25)]",
                ].join(" ")}
              >
                {c.name}
                <span className="ml-2 text-sm font-semibold text-ink-soft">
                  {c.cols}×{c.rows.length}
                  {" · "}
                  {t("cava.bottlesCount", { count: n })}
                </span>
              </button>
              <button
                type="button"
                title={t("units.editUnitAria")}
                className={[
                  "min-h-[40px] rounded-r-[10px] border border-l-0 px-2 text-xs text-ink-soft transition hover:text-ink",
                  active
                    ? "border-[rgba(110,31,44,0.35)] bg-[rgba(110,31,44,0.06)]"
                    : "border-[rgba(20,18,16,0.1)] bg-[rgba(255,252,247,0.45)]",
                ].join(" ")}
                onClick={() => openEdit(c)}
              >
                {t("common.edit")}
              </button>
            </div>
          );
        })}
      </div>

      {(creating || editingId) && (
        <div
          ref={editorRef}
          className="mt-4 space-y-3 rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.55)] p-3"
        >
          <p className="text-sm font-medium text-ink">
            {creating ? t("units.newUnitTitle") : t("units.editUnitTitle")}
          </p>
          <p className="text-sm text-ink-soft">{t("units.changeAnytime")}</p>
          <label className="block">
            <span className="mb-1 block text-[11px] uppercase tracking-[0.14em] text-ink-soft">
              {t("wine.name")}
            </span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[40px] rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.9)] px-3 py-2"
              placeholder={t("units.namePlaceholder")}
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <SizeStepper
              label={t("units.columns")}
              value={cols}
              min={1}
              max={24}
              onChange={setCols}
            />
            <SizeStepper
              label={t("units.rows")}
              value={rowCount}
              min={1}
              max={26}
              onChange={setRowCount}
            />
          </div>
          <p className="text-xs text-ink-soft">
            {t("units.gridPreview", { cols: clampCount(cols, 1, 24), rows: gridRows })}
          </p>
          {overflowCount > 0 ? (
            <p className="text-sm text-[var(--wine-deep)]">
              {t("units.wontFit", { count: overflowCount })}
            </p>
          ) : null}
          {saveError ? (
            <p className="text-sm text-[var(--wine-deep)]">{t("units.saveFailed")}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary min-h-[40px] px-3 text-sm"
              disabled={busy}
              onClick={() => void save()}
            >
              {t("common.save")}
            </button>
            <button
              type="button"
              className="btn btn-ghost min-h-[40px] px-3 text-sm"
              onClick={() => {
                setSaveError(false);
                setCreating(false);
                setEditingId(null);
              }}
            >
              {t("common.cancel")}
            </button>
            {editingId && cellars.length > 1 ? (
              <button
                type="button"
                className="btn min-h-[40px] px-3 text-sm text-[var(--wine-deep)]"
                disabled={busy}
                onClick={() => {
                  if (confirm(t("units.deleteConfirm"))) {
                    void onDelete(editingId).then(() => setEditingId(null));
                  }
                }}
              >
                {t("common.delete")}
              </button>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}

function SizeStepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
}) {
  return (
    <div>
      <span className="mb-1 block text-[11px] uppercase tracking-[0.14em] text-ink-soft">
        {label}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="btn btn-ghost min-h-[44px] min-w-[44px] px-0 text-lg"
          aria-label={`${label} −`}
          disabled={value <= min}
          onClick={() => onChange(clampCount(value - 1, min, max))}
        >
          −
        </button>
        <span className="min-w-[2ch] text-center text-lg font-semibold tabular-nums text-ink">
          {value}
        </span>
        <button
          type="button"
          className="btn btn-ghost min-h-[44px] min-w-[44px] px-0 text-lg"
          aria-label={`${label} +`}
          disabled={value >= max}
          onClick={() => onChange(clampCount(value + 1, min, max))}
        >
          +
        </button>
      </div>
    </div>
  );
}
