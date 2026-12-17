"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Input";
import { useLocale } from "@/components/LocaleProvider";
import { appToast as toast } from "@/components/Providers";
import { MAX_HOLD_QUANTITY } from "@/lib/holds";

export interface HoldTarget {
  pharmacyId: string;
  pharmacyName: string;
  medicineId: string;
  medicineLabel: string;
  locationId: string;
  /** Units on the shelf at this branch; the dialog clamps to this and the cap. */
  maxQuantity: number;
}

/**
 * SPECS 7A: the patient-side reserve dialog — quantity stepper + optional
 * note. Parents render it only while a target is set and key it by target, so
 * the form state resets naturally per reserve. The server clamps to stock and
 * the per-hold cap, so an over-ask can never fail the request.
 */
export default function HoldDialog({
  target,
  onClose,
}: {
  target: HoldTarget;
  onClose: () => void;
}) {
  const { t } = useLocale();
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const max = Math.max(1, Math.min(target.maxQuantity, MAX_HOLD_QUANTITY));
  const clamp = (n: number) => Math.min(max, Math.max(1, n));

  async function submit() {
    setSubmitting(true);
    try {
      const res = await fetch("/api/holds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pharmacyId: target.pharmacyId,
          medicineId: target.medicineId,
          locationId: target.locationId,
          quantity,
          note: note.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("common.error"));
      if (data.alreadyReserved) toast(t("hold.alreadyReserved"));
      else toast.success(t("hold.success"));
      onClose();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={t("hold.dialogTitle")}
      description={t("hold.dialogBody", { name: target.pharmacyName })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            {t("common.cancel")}
          </Button>
          <Button onClick={() => void submit()} loading={submitting}>
            {t("hold.submit")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm font-semibold text-fg">
          {target.medicineLabel}
          <span className="ml-1.5 text-xs font-normal text-fg-muted">· {target.pharmacyName}</span>
        </p>

        <div>
          <span className="mb-1 block text-sm font-medium text-fg">{t("hold.units")}</span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={() => setQuantity((q) => clamp(q - 1))}
              disabled={quantity <= 1}
              aria-label={t("pharmacy.decrease")}
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </Button>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={max}
              value={quantity}
              onChange={(e) => setQuantity(clamp(Number(e.target.value) || 1))}
              className="tabular h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-center text-sm font-semibold text-fg shadow-xs transition-[box-shadow,border-color] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent-ring"
              aria-label={t("hold.units")}
            />
            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={() => setQuantity((q) => clamp(q + 1))}
              disabled={quantity >= max}
              aria-label={t("pharmacy.increase")}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
          <p className="mt-1.5 text-[11px] text-fg-subtle">{t("hold.rangeHint", { max })}</p>
        </div>

        <Textarea
          label={`${t("hold.note")} · ${t("auth.optional")}`}
          value={note}
          onChange={(e) => setNote(e.target.value.slice(0, 300))}
          placeholder={t("hold.notePlaceholder")}
          rows={2}
        />
      </div>
    </Dialog>
  );
}