"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircleIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  CalendarIcon,
  CheckCircle2Icon,
  ClockIcon,
  CopyIcon,
  FlaskConicalIcon,
  LockIcon,
  PillIcon,
  PlusIcon,
  PrinterIcon,
  RotateCcwIcon,
  SaveIcon,
  SparklesIcon,
  StethoscopeIcon,
  Trash2Icon,
  UnlockIcon,
  XIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { ApiClientError } from "@/lib/api-client";
import { formatDhakaDateString } from "@/lib/date";
import {
  createPrescriptionSchema,
  updatePrescriptionSchema,
  type PrescriptionMedicineInput,
  type PrescriptionVitalsInput,
} from "@/lib/validations";
import {
  useCreatePrescription,
  useUpdatePrescription,
} from "@/hooks/queries";
import type { PrescriptionDetail } from "@/hooks/queries/types";
import { useAppStore, type DraftRxPayload } from "@/stores/use-app-store";
import { cn } from "@/lib/utils";

const DOSAGE_CHIPS = ["1+0+1", "1+1+1", "0+0+1", "1+0+0", "0+1+0", "1+1+1+1", "SOS"];

const MEAL_CHIPS = [
  "After Meal / খাবারের পর",
  "Before Meal / খাবারের আগে",
  "With Meal / খাবারের সাথে",
  "Any Time / যেকোনো সময়",
];

const DURATION_CHIPS = [
  "3 Days",
  "5 Days",
  "7 Days",
  "10 Days",
  "15 Days",
  "1 Month",
  "Continue / চলবে",
];

const QUICK_TEST_CHIPS = [
  "CBC",
  "RBS / FBS",
  "HbA1c",
  "Serum Creatinine",
  "Lipid Profile",
  "SGPT (ALT)",
  "Urine R/E",
  "ECG",
  "Chest X-Ray PA",
  "USG Whole Abdomen",
];

const QUICK_ADVICE_CHIPS = [
  "Drink plenty of water / প্রচুর পানি পান করুন",
  "Take adequate rest / পর্যাপ্ত বিশ্রাম নিন",
  "Avoid oily & spicy food / তেল-মসলাযুক্ত খাবার এড়িয়ে চলুন",
  "Bring test reports on follow-up / পরবর্তী সাক্ষাতে রিপোর্ট নিয়ে আসবেন",
];

interface MedicineRowState {
  rowId: string;
  medicineName: string;
  dosage: string;
  mealRelation: string;
  duration: string;
  notes: string;
}

interface VitalsFormState {
  bp: string;
  pulse: string;
  temp: string;
  weight: string;
  height: string;
  spo2: string;
}

function createEmptyMedicineRow(index: number): MedicineRowState {
  return {
    rowId: `med-${index}-${Math.random().toString(36).slice(2, 7)}`,
    medicineName: "",
    dosage: "1+0+1",
    mealRelation: "After Meal / খাবারের পর",
    duration: "7 Days",
    notes: "",
  };
}

function toYmdDate(isoOrYmd: string | null | undefined): string {
  if (!isoOrYmd) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrYmd)) return isoOrYmd;
  const parsed = new Date(isoOrYmd);
  if (Number.isNaN(parsed.getTime())) return "";
  return formatDhakaDateString(parsed);
}

function addDaysToYmd(baseYmd: string, days: number): string {
  const [y, m, d] = baseYmd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function formatDhakaDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Dhaka",
  }).format(date);
}

function buildCleanVitals(vitals: VitalsFormState): PrescriptionVitalsInput | null {
  const cleaned: PrescriptionVitalsInput = {};
  if (vitals.bp.trim()) cleaned.bp = vitals.bp.trim();
  if (vitals.pulse.trim()) {
    const num = Number(vitals.pulse.trim());
    cleaned.pulse =
      Number.isInteger(num) && num >= 20 && num <= 250
        ? num
        : vitals.pulse.trim();
  }
  if (vitals.temp.trim()) cleaned.temp = vitals.temp.trim();
  if (vitals.weight.trim()) cleaned.weight = vitals.weight.trim();
  if (vitals.height.trim()) cleaned.height = vitals.height.trim();
  if (vitals.spo2.trim()) {
    const num = Number(vitals.spo2.trim());
    cleaned.spo2 =
      Number.isFinite(num) && num >= 50 && num <= 100
        ? num
        : vitals.spo2.trim();
  }
  return Object.keys(cleaned).length > 0 ? cleaned : null;
}

function hydrateInitialState(
  draft: DraftRxPayload | undefined,
  existing: PrescriptionDetail | null | undefined,
  defaultChiefComplaint: string | null | undefined,
) {
  const canUseDraft = Boolean(draft && !existing?.effectiveIsLocked);

  if (canUseDraft && draft) {
    const v = draft.vitals ?? {};
    return {
      restoredFromDraft: true,
      vitals: {
        bp: v.bp ?? "",
        pulse: v.pulse !== undefined ? String(v.pulse) : "",
        temp: v.temp ?? "",
        weight: v.weight ?? "",
        height: v.height ?? "",
        spo2: v.spo2 !== undefined ? String(v.spo2) : "",
      },
      symptoms: draft.symptoms ?? "",
      diagnosis: draft.diagnosis ?? "",
      advice: draft.advice ?? "",
      recommendedTests: draft.recommendedTests ?? [],
      followUpDate: toYmdDate(draft.followUpDate),
      medicines:
        draft.medicines && draft.medicines.length > 0
          ? draft.medicines.map((m, idx) => ({
              rowId: `draft-${idx}-${m.medicineName.slice(0, 6)}`,
              medicineName: m.medicineName,
              dosage: m.dosage,
              mealRelation: m.mealRelation,
              duration: m.duration,
              notes: m.notes ?? "",
            }))
          : [createEmptyMedicineRow(0)],
    };
  }

  if (existing) {
    const v = existing.vitals ?? {};
    const sortedMeds = [...existing.medicines].sort(
      (a, b) => a.sortOrder - b.sortOrder,
    );
    return {
      restoredFromDraft: false,
      vitals: {
        bp: v.bp ?? "",
        pulse: v.pulse !== undefined ? String(v.pulse) : "",
        temp: v.temp ?? "",
        weight: v.weight ?? "",
        height: v.height ?? "",
        spo2: v.spo2 !== undefined ? String(v.spo2) : "",
      },
      symptoms: existing.symptoms ?? "",
      diagnosis: existing.diagnosis ?? "",
      advice: existing.advice ?? "",
      recommendedTests: existing.recommendedTests ?? [],
      followUpDate: toYmdDate(existing.followUpDate),
      medicines:
        sortedMeds.length > 0
          ? sortedMeds.map((m) => ({
              rowId: m.id,
              medicineName: m.medicineName,
              dosage: m.dosage,
              mealRelation: m.mealRelation,
              duration: m.duration,
              notes: m.notes ?? "",
            }))
          : [createEmptyMedicineRow(0)],
    };
  }

  return {
    restoredFromDraft: false,
    vitals: {
      bp: "",
      pulse: "",
      temp: "",
      weight: "",
      height: "",
      spo2: "",
    },
    symptoms: defaultChiefComplaint?.trim() ?? "",
    diagnosis: "",
    advice: "",
    recommendedTests: [],
    followUpDate: "",
    medicines: [createEmptyMedicineRow(0)],
  };
}

export interface PrescriptionBuilderProps {
  tokenId: string;
  existingPrescription?: PrescriptionDetail | null;
  defaultChiefComplaint?: string | null;
  onSaved?: (
    prescription: PrescriptionDetail,
    options?: { print?: boolean },
  ) => void;
  onPrint?: (prescription: PrescriptionDetail) => void;
  className?: string;
}

export function PrescriptionBuilder(props: PrescriptionBuilderProps) {
  const key = `${props.tokenId}-${props.existingPrescription?.id ?? "new"}-${props.existingPrescription?.updatedAt ?? "0"}-${String(props.existingPrescription?.effectiveIsLocked ?? false)}`;
  return <PrescriptionBuilderInner key={key} {...props} />;
}

function PrescriptionBuilderInner({
  tokenId,
  existingPrescription = null,
  defaultChiefComplaint = null,
  onSaved,
  onPrint,
  className,
}: PrescriptionBuilderProps) {
  const existingDraft = useAppStore(
    (state) => state.prescriptionDrafts[tokenId],
  );
  const savePrescriptionDraft = useAppStore(
    (state) => state.savePrescriptionDraft,
  );
  const clearPrescriptionDraft = useAppStore(
    (state) => state.clearPrescriptionDraft,
  );

  const initial = useMemo(
    () =>
      hydrateInitialState(
        existingDraft,
        existingPrescription,
        defaultChiefComplaint,
      ),
    // Only hydrate on mount (keyed parent handles resets)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [vitals, setVitals] = useState<VitalsFormState>(initial.vitals);
  const [symptoms, setSymptoms] = useState(initial.symptoms);
  const [diagnosis, setDiagnosis] = useState(initial.diagnosis);
  const [advice, setAdvice] = useState(initial.advice);
  const [recommendedTests, setRecommendedTests] = useState<string[]>(
    initial.recommendedTests,
  );
  const [testInput, setTestInput] = useState("");
  const [followUpDate, setFollowUpDate] = useState(initial.followUpDate);
  const [medicines, setMedicines] = useState<MedicineRowState[]>(
    initial.medicines,
  );
  const [restoredBanner, setRestoredBanner] = useState(
    initial.restoredFromDraft,
  );
  const [lastDraftSavedAt, setLastDraftSavedAt] = useState<string | null>(
    existingDraft?.updatedAt ?? null,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isFirstRenderRef = useRef(true);
  const createRx = useCreatePrescription();
  const updateRx = useUpdatePrescription();

  const todayStr = formatDhakaDateString();
  const isLocked = Boolean(existingPrescription?.effectiveIsLocked);
  const lockReason = existingPrescription?.lockReason ?? null;
  const isAutoLocked = lockReason === "AUTO_24H";
  const isManualLocked = lockReason === "MANUAL";
  const isSaving = createRx.isPending || updateRx.isPending;

  // Debounced autosave to Zustand localStorage drafts
  useEffect(() => {
    if (isLocked) return;
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }

    const timer = window.setTimeout(() => {
      const cleanVitals = buildCleanVitals(vitals);
      const draftMedicines: PrescriptionMedicineInput[] = medicines
        .filter((m) => m.medicineName.trim().length > 0)
        .map((m, idx) => ({
          medicineName: m.medicineName,
          dosage: m.dosage,
          mealRelation: m.mealRelation,
          duration: m.duration,
          notes: m.notes.trim() || null,
          sortOrder: idx,
        }));

      savePrescriptionDraft(tokenId, {
        vitals: cleanVitals ?? undefined,
        symptoms,
        diagnosis,
        advice,
        recommendedTests,
        followUpDate: followUpDate || null,
        medicines: draftMedicines,
      });
      setLastDraftSavedAt(new Date().toISOString());
    }, 500);

    return () => window.clearTimeout(timer);
  }, [
    tokenId,
    isLocked,
    vitals,
    symptoms,
    diagnosis,
    advice,
    recommendedTests,
    followUpDate,
    medicines,
    savePrescriptionDraft,
  ]);

  const handleDiscardDraft = () => {
    clearPrescriptionDraft(tokenId);
    const fresh = hydrateInitialState(
      undefined,
      existingPrescription,
      defaultChiefComplaint,
    );
    setVitals(fresh.vitals);
    setSymptoms(fresh.symptoms);
    setDiagnosis(fresh.diagnosis);
    setAdvice(fresh.advice);
    setRecommendedTests(fresh.recommendedTests);
    setFollowUpDate(fresh.followUpDate);
    setMedicines(fresh.medicines);
    setRestoredBanner(false);
    setLastDraftSavedAt(null);
    setErrorMsg(null);
    toast.add({
      title: "Local draft discarded",
      description: "Restored saved clinical fields.",
      type: "info",
    });
  };

  // Test tag handlers
  const handleAddTest = (raw?: string) => {
    const value = (raw ?? testInput).trim();
    if (!value) return;
    const exists = recommendedTests.some(
      (t) => t.toLowerCase() === value.toLowerCase(),
    );
    if (!exists && recommendedTests.length < 50) {
      setRecommendedTests((prev) => [...prev, value]);
    }
    if (raw === undefined) {
      setTestInput("");
    }
  };

  const handleRemoveTest = (index: number) => {
    setRecommendedTests((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Advice quick chip append
  const handleAppendAdvice = (line: string) => {
    setAdvice((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return line;
      if (trimmed.includes(line)) return prev;
      return `${trimmed}\n${line}`;
    });
  };

  // Medicine row operations
  const handleAddMedicine = () => {
    if (medicines.length >= 50) return;
    setMedicines((prev) => [...prev, createEmptyMedicineRow(prev.length)]);
  };

  const handleUpdateMedicine = (
    rowId: string,
    field: keyof Omit<MedicineRowState, "rowId">,
    value: string,
  ) => {
    setMedicines((prev) =>
      prev.map((row) => (row.rowId === rowId ? { ...row, [field]: value } : row)),
    );
  };

  const handleRemoveMedicine = (rowId: string) => {
    setMedicines((prev) => {
      const filtered = prev.filter((row) => row.rowId !== rowId);
      return filtered.length > 0 ? filtered : [createEmptyMedicineRow(0)];
    });
  };

  const handleDuplicateMedicine = (index: number) => {
    if (medicines.length >= 50) return;
    setMedicines((prev) => {
      const source = prev[index];
      if (!source) return prev;
      const copy: MedicineRowState = {
        ...source,
        rowId: `dup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      return next;
    });
  };

  const handleMoveMedicine = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= medicines.length) return;
    setMedicines((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const handleUnlock = async () => {
    if (!existingPrescription) return;
    setErrorMsg(null);
    try {
      const res = await updateRx.mutateAsync({
        id: existingPrescription.id,
        data: { isLocked: false },
      });
      toast.add({
        title: "Prescription unlocked",
        description: `${res.data.prescriptionCode} is now editable until its 24-hour auto-lock.`,
        type: "success",
      });
      onSaved?.(res.data, { print: false });
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Could not unlock prescription.";
      setErrorMsg(msg);
      toast.add({
        title: "Unlock failed",
        description: msg,
        type: "error",
      });
    }
  };

  const handleSubmit = async (options: { lock: boolean; print: boolean }) => {
    setErrorMsg(null);

    const nonEmptyMedicines = medicines.filter(
      (m) => m.medicineName.trim().length > 0,
    );

    const incompleteRowIndex = nonEmptyMedicines.findIndex(
      (m) =>
        !m.dosage.trim() || !m.mealRelation.trim() || !m.duration.trim(),
    );
    if (incompleteRowIndex !== -1) {
      setErrorMsg(
        `Medicine #${incompleteRowIndex + 1} (${nonEmptyMedicines[incompleteRowIndex].medicineName}) requires dosage, meal relation, and duration.`,
      );
      return;
    }

    const formattedMedicines: PrescriptionMedicineInput[] = nonEmptyMedicines.map(
      (m, idx) => ({
        medicineName: m.medicineName.trim(),
        dosage: m.dosage.trim(),
        mealRelation: m.mealRelation.trim(),
        duration: m.duration.trim(),
        notes: m.notes.trim() || null,
        sortOrder: idx,
      }),
    );

    const payload = {
      vitals: buildCleanVitals(vitals),
      symptoms: symptoms.trim() || null,
      diagnosis: diagnosis.trim(),
      advice: advice.trim() || null,
      recommendedTests,
      followUpDate: followUpDate || null,
      isLocked: options.lock,
      medicines: formattedMedicines,
    };

    if (existingPrescription) {
      const parsed = updatePrescriptionSchema.safeParse(payload);
      if (!parsed.success) {
        setErrorMsg(
          parsed.error.issues[0]?.message ?? "Please check your prescription fields.",
        );
        return;
      }

      try {
        const res = await updateRx.mutateAsync({
          id: existingPrescription.id,
          data: parsed.data,
        });
        clearPrescriptionDraft(tokenId);
        setRestoredBanner(false);
        setLastDraftSavedAt(null);
        toast.add({
          title: options.lock ? "Prescription saved & locked" : "Prescription updated",
          description: `${res.data.prescriptionCode} saved successfully.`,
          type: "success",
        });
        onSaved?.(res.data, { print: options.print });
      } catch (err) {
        const msg =
          err instanceof ApiClientError
            ? err.message
            : "Could not update prescription.";
        setErrorMsg(msg);
        toast.add({
          title: "Save failed",
          description: msg,
          type: "error",
        });
      }
      return;
    }

    const parsed = createPrescriptionSchema.safeParse({
      tokenId,
      ...payload,
    });
    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ?? "Please check your prescription fields.",
      );
      return;
    }

    try {
      const res = await createRx.mutateAsync(parsed.data);
      clearPrescriptionDraft(tokenId);
      setRestoredBanner(false);
      setLastDraftSavedAt(null);
      toast.add({
        title: options.lock ? "Prescription created & locked" : "Prescription created",
        description: `Issued ${res.data.prescriptionCode}.`,
        type: "success",
      });
      onSaved?.(res.data, { print: options.print });
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Could not create prescription.";
      setErrorMsg(msg);
      toast.add({
        title: "Save failed",
        description: msg,
        type: "error",
      });
    }
  };

  return (
    <div className={cn("space-y-4", className)}>
      {/* Top Status & Lock Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <StethoscopeIcon className="size-4 text-primary" />
          <span className="text-sm font-semibold">
            {existingPrescription ? "Edit Prescription" : "New Prescription"}
          </span>
          {existingPrescription && (
            <Badge
              variant="outline"
              className="border-primary/30 bg-primary/5 font-mono text-primary"
            >
              {existingPrescription.prescriptionCode}
            </Badge>
          )}
          {isAutoLocked ? (
            <Badge variant="destructive" className="gap-1">
              <LockIcon className="size-3" />
              <span>Auto-Locked (24h elapsed)</span>
            </Badge>
          ) : isManualLocked ? (
            <Badge
              variant="outline"
              className="gap-1 border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300"
            >
              <LockIcon className="size-3" />
              <span>Manually Locked</span>
            </Badge>
          ) : existingPrescription ? (
            <Badge
              variant="outline"
              className="gap-1 text-xs text-muted-foreground"
            >
              <ClockIcon className="size-3" />
              <span>
                Auto-locks {formatDhakaDateTime(existingPrescription.autoLockAt)}
              </span>
            </Badge>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {!isLocked && lastDraftSavedAt && (
            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
              <SparklesIcon className="size-3 text-primary" />
              <span>Draft autosaved</span>
            </span>
          )}
          {isManualLocked && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSaving}
              onClick={handleUnlock}
              className="gap-1.5"
            >
              <UnlockIcon className="size-3.5" />
              <span>Unlock to Edit</span>
            </Button>
          )}
          {existingPrescription && onPrint && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onPrint(existingPrescription)}
              className="gap-1.5"
            >
              <PrinterIcon className="size-3.5" />
              <span>Print A4</span>
            </Button>
          )}
        </div>
      </div>

      {/* Auto-lock or Manual-lock Info Alert */}
      {isLocked && (
        <div
          className={cn(
            "flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs",
            isAutoLocked
              ? "border-destructive/30 bg-destructive/5 text-destructive"
              : "border-amber-300 bg-amber-50/70 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200",
          )}
        >
          <LockIcon className="mt-0.5 size-4 shrink-0" />
          <p>
            {isAutoLocked
              ? "This prescription was automatically finalized 24 hours after creation for medical record integrity and can no longer be modified."
              : "This prescription is currently locked. Click \"Unlock to Edit\" above to make changes before the 24-hour auto-lock window closes."}
          </p>
        </div>
      )}

      {/* Draft Restored Notice */}
      {restoredBanner && !isLocked && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3.5 py-2 text-xs">
          <span className="flex items-center gap-1.5 font-medium text-primary">
            <CheckCircle2Icon className="size-3.5 shrink-0" />
            <span>Unsaved local draft restored for this consultation.</span>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleDiscardDraft}
            className="h-7 gap-1 px-2 text-xs"
          >
            <RotateCcwIcon className="size-3" />
            <span>Discard Draft</span>
          </Button>
        </div>
      )}

      {/* Section 1: Vitals Bar */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">On Examination (Vitals)</CardTitle>
          <CardDescription className="text-xs">
            Quick keyboard-navigable vitals — leave blank if not measured.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <Field>
              <FieldLabel htmlFor="rx-bp" className="text-xs">
                BP (mmHg)
              </FieldLabel>
              <Input
                id="rx-bp"
                disabled={isLocked || isSaving}
                value={vitals.bp}
                onChange={(e) =>
                  setVitals((v) => ({ ...v, bp: e.target.value }))
                }
                placeholder="120/80"
                className="font-mono text-xs"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="rx-pulse" className="text-xs">
                Pulse (bpm)
              </FieldLabel>
              <Input
                id="rx-pulse"
                disabled={isLocked || isSaving}
                value={vitals.pulse}
                onChange={(e) =>
                  setVitals((v) => ({ ...v, pulse: e.target.value }))
                }
                placeholder="72"
                className="font-mono text-xs"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="rx-temp" className="text-xs">
                Temp
              </FieldLabel>
              <Input
                id="rx-temp"
                disabled={isLocked || isSaving}
                value={vitals.temp}
                onChange={(e) =>
                  setVitals((v) => ({ ...v, temp: e.target.value }))
                }
                placeholder="98.6°F"
                className="font-mono text-xs"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="rx-spo2" className="text-xs">
                SpO₂ (%)
              </FieldLabel>
              <Input
                id="rx-spo2"
                disabled={isLocked || isSaving}
                value={vitals.spo2}
                onChange={(e) =>
                  setVitals((v) => ({ ...v, spo2: e.target.value }))
                }
                placeholder="98"
                className="font-mono text-xs"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="rx-weight" className="text-xs">
                Weight
              </FieldLabel>
              <Input
                id="rx-weight"
                disabled={isLocked || isSaving}
                value={vitals.weight}
                onChange={(e) =>
                  setVitals((v) => ({ ...v, weight: e.target.value }))
                }
                placeholder="65 kg"
                className="font-mono text-xs"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="rx-height" className="text-xs">
                Height
              </FieldLabel>
              <Input
                id="rx-height"
                disabled={isLocked || isSaving}
                value={vitals.height}
                onChange={(e) =>
                  setVitals((v) => ({ ...v, height: e.target.value }))
                }
                placeholder={`5'7"`}
                className="font-mono text-xs"
              />
            </Field>
          </div>
        </CardContent>
      </Card>

      {/* Section 2: Symptoms & Diagnosis */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Clinical Findings</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="rx-symptoms">
              Chief Complaints / Symptoms (C/C)
            </FieldLabel>
            <Textarea
              id="rx-symptoms"
              disabled={isLocked || isSaving}
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              placeholder="Fever for 3 days, mild cough, headache..."
              rows={3}
              maxLength={3000}
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="rx-diagnosis">
              Diagnosis (Dx) <span className="text-destructive">*</span>
            </FieldLabel>
            <Textarea
              id="rx-diagnosis"
              disabled={isLocked || isSaving}
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="e.g. Acute Viral Upper Respiratory Tract Infection"
              rows={3}
              maxLength={3000}
            />
          </Field>
        </CardContent>
      </Card>

      {/* Section 3: Dynamic Medicines (Rx) */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm">
              <PillIcon className="size-4 text-primary" />
              <span>Medicines (℞)</span>
              <Badge variant="secondary" className="font-mono text-[11px]">
                {medicines.filter((m) => m.medicineName.trim()).length}
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs">
              Use English medicine names for pharmacy safety; tap chips for fast
              dosage &amp; বাংলা meal schedules.
            </CardDescription>
          </div>
          {!isLocked && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSaving || medicines.length >= 50}
              onClick={handleAddMedicine}
              className="gap-1.5 shrink-0"
            >
              <PlusIcon className="size-3.5" />
              <span>Add Medicine</span>
            </Button>
          )}
        </CardHeader>

        <CardContent className="space-y-3">
          {medicines.map((row, index) => (
            <div
              key={row.rowId}
              className="space-y-3 rounded-xl border bg-muted/20 p-3.5"
            >
              {/* Row Header */}
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-primary">
                  Rx #{index + 1}
                </span>
                {!isLocked && (
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={isSaving || index === 0}
                      onClick={() => handleMoveMedicine(index, -1)}
                      title="Move up"
                      aria-label={`Move medicine ${index + 1} up`}
                    >
                      <ArrowUpIcon className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={isSaving || index === medicines.length - 1}
                      onClick={() => handleMoveMedicine(index, 1)}
                      title="Move down"
                      aria-label={`Move medicine ${index + 1} down`}
                    >
                      <ArrowDownIcon className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={isSaving || medicines.length >= 50}
                      onClick={() => handleDuplicateMedicine(index)}
                      title="Duplicate row"
                      aria-label={`Duplicate medicine ${index + 1}`}
                    >
                      <CopyIcon className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={isSaving}
                      onClick={() => handleRemoveMedicine(row.rowId)}
                      title="Remove medicine"
                      aria-label={`Remove medicine ${index + 1}`}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2Icon className="size-3.5" />
                    </Button>
                  </div>
                )}
              </div>

              {/* Medicine Name & Notes */}
              <div className="grid gap-3 sm:grid-cols-12">
                <Field className="sm:col-span-7">
                  <FieldLabel className="text-xs">Medicine Name</FieldLabel>
                  <Input
                    disabled={isLocked || isSaving}
                    value={row.medicineName}
                    onChange={(e) =>
                      handleUpdateMedicine(
                        row.rowId,
                        "medicineName",
                        e.target.value,
                      )
                    }
                    placeholder="e.g. Tab. Napa Extend 665mg"
                    maxLength={200}
                  />
                </Field>
                <Field className="sm:col-span-5">
                  <FieldLabel className="text-xs">
                    Extra Note (Optional)
                  </FieldLabel>
                  <Input
                    disabled={isLocked || isSaving}
                    value={row.notes}
                    onChange={(e) =>
                      handleUpdateMedicine(row.rowId, "notes", e.target.value)
                    }
                    placeholder="e.g. If fever > 101°F"
                    maxLength={300}
                  />
                </Field>
              </div>

              {/* Dosage, Meal Relation, Duration + Quick Chips */}
              <div className="grid gap-3 lg:grid-cols-3">
                <Field>
                  <FieldLabel className="text-xs">Dosage</FieldLabel>
                  <Input
                    disabled={isLocked || isSaving}
                    value={row.dosage}
                    onChange={(e) =>
                      handleUpdateMedicine(row.rowId, "dosage", e.target.value)
                    }
                    placeholder="1+0+1"
                    className="font-mono text-xs"
                    maxLength={100}
                  />
                  {!isLocked && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {DOSAGE_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            handleUpdateMedicine(row.rowId, "dosage", chip)
                          }
                          className={cn(
                            "rounded-md border px-1.5 py-0.5 font-mono text-[11px] transition-colors",
                            row.dosage === chip
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background hover:bg-muted",
                          )}
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  )}
                </Field>

                <Field>
                  <FieldLabel className="text-xs">Meal Relation</FieldLabel>
                  <Input
                    disabled={isLocked || isSaving}
                    value={row.mealRelation}
                    onChange={(e) =>
                      handleUpdateMedicine(
                        row.rowId,
                        "mealRelation",
                        e.target.value,
                      )
                    }
                    placeholder="After Meal / খাবারের পর"
                    className="text-xs"
                    maxLength={100}
                  />
                  {!isLocked && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {MEAL_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            handleUpdateMedicine(
                              row.rowId,
                              "mealRelation",
                              chip,
                            )
                          }
                          className={cn(
                            "rounded-md border px-1.5 py-0.5 text-[11px] transition-colors",
                            row.mealRelation === chip
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background hover:bg-muted",
                          )}
                        >
                          {chip.split(" / ")[0]}
                        </button>
                      ))}
                    </div>
                  )}
                </Field>

                <Field>
                  <FieldLabel className="text-xs">Duration</FieldLabel>
                  <Input
                    disabled={isLocked || isSaving}
                    value={row.duration}
                    onChange={(e) =>
                      handleUpdateMedicine(
                        row.rowId,
                        "duration",
                        e.target.value,
                      )
                    }
                    placeholder="7 Days"
                    className="text-xs"
                    maxLength={100}
                  />
                  {!isLocked && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {DURATION_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            handleUpdateMedicine(row.rowId, "duration", chip)
                          }
                          className={cn(
                            "rounded-md border px-1.5 py-0.5 text-[11px] transition-colors",
                            row.duration === chip
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background hover:bg-muted",
                          )}
                        >
                          {chip.split(" / ")[0]}
                        </button>
                      ))}
                    </div>
                  )}
                </Field>
              </div>
            </div>
          ))}

          {!isLocked && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSaving || medicines.length >= 50}
              onClick={handleAddMedicine}
              className="w-full gap-1.5 border-dashed"
            >
              <PlusIcon className="size-4" />
              <span>Add Another Medicine</span>
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Section 4: Recommended Tests, Advice & Follow-up */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <FlaskConicalIcon className="size-4 text-primary" />
            <span>Investigations, Advice &amp; Follow-Up</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Recommended Tests Tag Input */}
          <Field>
            <FieldLabel htmlFor="rx-test-input">
              Recommended Investigations / Tests
            </FieldLabel>
            {!isLocked && (
              <div className="flex gap-2">
                <Input
                  id="rx-test-input"
                  disabled={isSaving}
                  value={testInput}
                  onChange={(e) => setTestInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      handleAddTest();
                    }
                  }}
                  placeholder="Type a test name and press Enter (e.g. CBC, HbA1c)..."
                  maxLength={200}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isSaving || !testInput.trim()}
                  onClick={() => handleAddTest()}
                >
                  Add
                </Button>
              </div>
            )}

            {/* Selected Test Tags */}
            {recommendedTests.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {recommendedTests.map((test, idx) => (
                  <Badge
                    key={`${test}-${idx}`}
                    variant="secondary"
                    className="gap-1 pr-1.5 text-xs"
                  >
                    <span>{test}</span>
                    {!isLocked && (
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleRemoveTest(idx)}
                        className="rounded-full p-0.5 hover:bg-background"
                        aria-label={`Remove ${test}`}
                      >
                        <XIcon className="size-3" />
                      </button>
                    )}
                  </Badge>
                ))}
              </div>
            )}

            {/* Quick Clinical Tests */}
            {!isLocked && (
              <div className="mt-2 flex flex-wrap gap-1">
                {QUICK_TEST_CHIPS.map((test) => {
                  const selected = recommendedTests.some(
                    (t) => t.toLowerCase() === test.toLowerCase(),
                  );
                  return (
                    <button
                      key={test}
                      type="button"
                      disabled={isSaving || selected}
                      onClick={() => handleAddTest(test)}
                      className={cn(
                        "rounded-md border px-2 py-0.5 text-[11px] transition-colors",
                        selected
                          ? "border-primary/40 bg-primary/10 text-primary opacity-60"
                          : "border-border bg-background hover:bg-muted",
                      )}
                    >
                      + {test}
                    </button>
                  );
                })}
              </div>
            )}
          </Field>

          {/* Advice */}
          <Field>
            <FieldLabel htmlFor="rx-advice">Advice / পরামর্শ</FieldLabel>
            <Textarea
              id="rx-advice"
              disabled={isLocked || isSaving}
              value={advice}
              onChange={(e) => setAdvice(e.target.value)}
              placeholder="Diet, lifestyle, warning signs, or follow-up instructions..."
              rows={3}
              maxLength={3000}
            />
            {!isLocked && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {QUICK_ADVICE_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleAppendAdvice(chip)}
                    className="rounded-md border border-border bg-background px-2 py-0.5 text-[11px] transition-colors hover:bg-muted"
                  >
                    + {chip.split(" / ")[0]}
                  </button>
                ))}
              </div>
            )}
          </Field>

          {/* Follow-up Date */}
          <Field>
            <FieldLabel htmlFor="rx-followup">
              Next Follow-Up Date (Optional)
            </FieldLabel>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-48">
                <CalendarIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="rx-followup"
                  type="date"
                  min={todayStr}
                  disabled={isLocked || isSaving}
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="pl-8 font-mono text-xs"
                />
              </div>
              {!isLocked && (
                <div className="flex flex-wrap items-center gap-1">
                  {[
                    { label: "+7d", days: 7 },
                    { label: "+14d", days: 14 },
                    { label: "+1m", days: 30 },
                  ].map((opt) => (
                    <Button
                      key={opt.label}
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isSaving}
                      onClick={() =>
                        setFollowUpDate(addDaysToYmd(todayStr, opt.days))
                      }
                      className="h-8 px-2.5 font-mono text-xs"
                    >
                      {opt.label}
                    </Button>
                  ))}
                  {followUpDate && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isSaving}
                      onClick={() => setFollowUpDate("")}
                      className="h-8 px-2 text-xs text-muted-foreground"
                    >
                      Clear
                    </Button>
                  )}
                </div>
              )}
            </div>
          </Field>
        </CardContent>
      </Card>

      {/* Validation / API Error Banner */}
      {errorMsg && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-xs text-destructive">
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Action Bar */}
      {!isLocked && (
        <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-end gap-2 rounded-xl border bg-card/95 p-3 shadow-md backdrop-blur-xs">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSaving}
            onClick={() => handleSubmit({ lock: false, print: false })}
            className="gap-1.5"
          >
            <SaveIcon className="size-4" />
            <span>
              {isSaving
                ? "Saving..."
                : existingPrescription
                  ? "Save Changes"
                  : "Save Prescription"}
            </span>
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isSaving}
            onClick={() => handleSubmit({ lock: true, print: false })}
            className="gap-1.5"
          >
            <LockIcon className="size-4" />
            <span>Save &amp; Lock</span>
          </Button>

          <Button
            type="button"
            size="sm"
            disabled={isSaving}
            onClick={() => handleSubmit({ lock: false, print: true })}
            className="gap-1.5"
          >
            <PrinterIcon className="size-4" />
            <span>Save &amp; Print A4</span>
          </Button>
        </div>
      )}
    </div>
  );
}
