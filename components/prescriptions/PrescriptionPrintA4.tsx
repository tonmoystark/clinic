"use client";

import type { RefObject } from "react";
import { useRef } from "react";
import { useReactToPrint } from "react-to-print";
import {
  CalendarIcon,
  FileTextIcon,
  MapPinIcon,
  PhoneIcon,
  PrinterIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import Loader from "@/components/Loader";
import { usePrescriptionDetail } from "@/hooks/queries";
import type {
  PrescriptionDetail,
  PrescriptionVitals,
} from "@/hooks/queries/types";
import { cn } from "@/lib/utils";

const A4_PAGE_STYLE = `
  @page {
    size: A4 portrait;
    margin: 12mm;
  }
  @media print {
    html, body {
      background: #ffffff !important;
      color: #0f172a !important;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
  }
`;

function formatClinicalDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  }).format(date);
}

function formatGender(gender: string): string {
  switch (gender) {
    case "MALE":
      return "Male";
    case "FEMALE":
      return "Female";
    default:
      return "Other";
  }
}

function getVitalEntries(vitals: PrescriptionVitals | null) {
  if (!vitals) return [];
  const entries: Array<{ label: string; value: string }> = [];

  if (vitals.bp) entries.push({ label: "BP", value: `${vitals.bp} mmHg` });
  if (vitals.pulse !== undefined && vitals.pulse !== "") {
    entries.push({ label: "Pulse", value: `${vitals.pulse} bpm` });
  }
  if (vitals.temp) entries.push({ label: "Temp", value: `${vitals.temp}` });
  if (vitals.spo2 !== undefined && vitals.spo2 !== "") {
    entries.push({ label: "SpO₂", value: `${vitals.spo2}%` });
  }
  if (vitals.weight) entries.push({ label: "Weight", value: `${vitals.weight}` });
  if (vitals.height) entries.push({ label: "Height", value: `${vitals.height}` });

  return entries;
}

export interface PrescriptionPrintA4Props {
  prescription: PrescriptionDetail;
  printRef?: RefObject<HTMLDivElement | null>;
  className?: string;
}

export function PrescriptionPrintA4({
  prescription,
  printRef,
  className,
}: PrescriptionPrintA4Props) {
  const vitalEntries = getVitalEntries(prescription.vitals);
  const medicines = [...prescription.medicines].sort(
    (a, b) => a.sortOrder - b.sortOrder,
  );
  const visitDate = formatClinicalDate(
    prescription.token?.appointmentDate ?? prescription.createdAt,
  );
  const followUpFormatted = prescription.followUpDate
    ? formatClinicalDate(prescription.followUpDate)
    : null;
  const symptomsText =
    prescription.symptoms?.trim() ||
    prescription.token?.chiefComplaint?.trim() ||
    null;

  return (
    <div
      ref={printRef}
      className={cn(
        "mx-auto flex w-full max-w-[794px] flex-col justify-between bg-white text-slate-900 shadow-sm ring-1 ring-slate-200 print:max-w-none print:shadow-none print:ring-0",
        "min-h-[1040px] p-6 sm:p-8 print:min-h-[270mm] print:p-0",
        className,
      )}
    >
      <div className="space-y-5">
        {/* Letterhead Header */}
        <header className="flex flex-col justify-between gap-3 border-b-2 border-[#0F766E] pb-4 sm:flex-row sm:items-start">
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-[#0F766E] uppercase">
              Chamber Digital Prescription
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Shuvo Clinic
            </h1>
            <p className="text-xs text-slate-600">
              Multi-Branch Specialist Consultation &amp; Patient Care
            </p>
          </div>
          <div className="space-y-0.5 text-left text-xs text-slate-600 sm:text-right">
            <p className="text-sm font-semibold text-slate-900">
              {prescription.branch.name}
            </p>
            <p className="inline-flex items-center gap-1 sm:justify-end">
              <MapPinIcon className="size-3 shrink-0 text-[#0F766E]" />
              <span>
                {prescription.branch.address}, {prescription.branch.city}
              </span>
            </p>
            <p className="inline-flex items-center gap-1 sm:justify-end">
              <PhoneIcon className="size-3 shrink-0 text-[#0F766E]" />
              <span>{prescription.branch.contactPhone}</span>
            </p>
          </div>
        </header>

        {/* Patient & Visit Metadata Band */}
        <section className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs sm:grid-cols-4">
          <div className="col-span-2 sm:col-span-2">
            <span className="text-[10px] font-medium text-slate-500 uppercase">
              Patient Name
            </span>
            <p className="text-sm font-semibold text-slate-900">
              {prescription.patient.fullName}
            </p>
            <p className="font-mono text-[11px] text-slate-600">
              {prescription.patient.patientCode} · {prescription.patient.phone}
            </p>
          </div>
          <div>
            <span className="text-[10px] font-medium text-slate-500 uppercase">
              Age / Gender
            </span>
            <p className="font-semibold text-slate-900">
              {prescription.patient.age} yrs ·{" "}
              {formatGender(prescription.patient.gender)}
            </p>
            {prescription.patient.bloodGroup && (
              <p className="text-[11px] text-slate-600">
                Blood Group:{" "}
                <span className="font-semibold text-rose-700">
                  {prescription.patient.bloodGroup}
                </span>
              </p>
            )}
          </div>
          <div>
            <span className="text-[10px] font-medium text-slate-500 uppercase">
              Date &amp; Rx ID
            </span>
            <p className="font-semibold text-slate-900">{visitDate}</p>
            <p className="font-mono text-[11px] text-[#0F766E]">
              {prescription.prescriptionCode}
            </p>
            {prescription.token && (
              <p className="text-[11px] text-slate-500">
                Token #{String(prescription.token.tokenNumber).padStart(2, "0")}
              </p>
            )}
          </div>
        </section>

        {/* Main 2-Column Clinical Sheet (35% Left / 65% Right) */}
        <section className="grid grid-cols-1 gap-6 border-t border-slate-200 pt-4 sm:grid-cols-12 print:grid-cols-12">
          {/* Left Clinical Column */}
          <div className="space-y-4 sm:col-span-4 sm:border-r sm:border-slate-200 sm:pr-5 print:col-span-4 print:border-r print:border-slate-200 print:pr-5">
            {symptomsText && (
              <div>
                <h2 className="mb-1 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                  Chief Complaints (C/C)
                </h2>
                <p className="whitespace-pre-line text-xs leading-relaxed text-slate-800">
                  {symptomsText}
                </p>
              </div>
            )}

            {vitalEntries.length > 0 && (
              <div>
                <h2 className="mb-1.5 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                  On Examination (O/E)
                </h2>
                <dl className="space-y-1 text-xs">
                  {vitalEntries.map((item) => (
                    <div
                      key={item.label}
                      className="flex items-baseline justify-between gap-2 border-b border-dashed border-slate-200 pb-0.5"
                    >
                      <dt className="font-medium text-slate-600">
                        {item.label}
                      </dt>
                      <dd className="font-mono font-semibold text-slate-900">
                        {item.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            <div className="rounded-md border border-[#0F766E]/25 bg-[#F0FDFA] p-2.5">
              <h2 className="mb-1 text-[11px] font-bold tracking-wider text-[#0F766E] uppercase">
                Diagnosis (Dx)
              </h2>
              <p className="whitespace-pre-line text-xs font-semibold leading-relaxed text-slate-900">
                {prescription.diagnosis}
              </p>
            </div>

            {prescription.recommendedTests.length > 0 && (
              <div>
                <h2 className="mb-1.5 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                  Investigations / Advised Tests
                </h2>
                <ul className="list-disc space-y-1 pl-4 text-xs text-slate-800">
                  {prescription.recommendedTests.map((test, index) => (
                    <li key={`${test}-${index}`}>{test}</li>
                  ))}
                </ul>
              </div>
            )}

            {prescription.patient.chronicNotes && (
              <div className="rounded-md border border-amber-200 bg-amber-50/70 p-2.5">
                <h2 className="mb-0.5 text-[10px] font-bold tracking-wider text-amber-800 uppercase">
                  Known Chronic Notes
                </h2>
                <p className="whitespace-pre-line text-[11px] leading-relaxed text-amber-950">
                  {prescription.patient.chronicNotes}
                </p>
              </div>
            )}
          </div>

          {/* Right Rx Medicines & Advice Column */}
          <div className="space-y-5 sm:col-span-8 print:col-span-8">
            <div className="flex items-baseline justify-between">
              <span
                className="font-serif text-3xl font-bold leading-none text-[#0F766E]"
                aria-label="Rx"
              >
                ℞
              </span>
              <span className="text-[11px] font-medium text-slate-400">
                {medicines.length}{" "}
                {medicines.length === 1 ? "medicine" : "medicines"}
              </span>
            </div>

            {medicines.length === 0 ? (
              <p className="text-xs italic text-slate-500">
                No medicines prescribed on this sheet.
              </p>
            ) : (
              <ol className="space-y-3.5">
                {medicines.map((med, idx) => (
                  <li
                    key={med.id}
                    className="border-b border-slate-100 pb-3 last:border-b-0"
                  >
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-400">
                        {idx + 1}.
                      </span>
                      <p className="text-sm font-semibold text-slate-900">
                        {med.medicineName}
                      </p>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 pl-5 text-xs text-slate-700">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-slate-900">
                        {med.dosage}
                      </span>
                      <span>{med.mealRelation}</span>
                      <span className="text-slate-400">•</span>
                      <span className="font-medium text-slate-900">
                        {med.duration}
                      </span>
                    </div>
                    {med.notes && (
                      <p className="mt-1 pl-5 text-[11px] italic text-slate-600">
                        Note: {med.notes}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            )}

            {prescription.advice && (
              <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
                <h2 className="mb-1 text-[11px] font-bold tracking-wider text-slate-600 uppercase">
                  Advice / পরামর্শ
                </h2>
                <p className="whitespace-pre-line text-xs leading-relaxed text-slate-800">
                  {prescription.advice}
                </p>
              </div>
            )}

            {followUpFormatted && (
              <div className="inline-flex items-center gap-2 rounded-md border border-[#0F766E]/30 bg-[#F0FDFA] px-3 py-2 text-xs font-semibold text-[#0F766E]">
                <CalendarIcon className="size-3.5 shrink-0" />
                <span>Next Follow-Up: {followUpFormatted}</span>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Signature & Verification Footer */}
      <footer className="mt-10 flex flex-col justify-between gap-4 border-t border-slate-200 pt-4 text-[11px] text-slate-500 sm:flex-row sm:items-end print:flex-row print:items-end">
        <div className="space-y-0.5">
          <p className="font-mono text-[10px] text-slate-600">
            Ref: {prescription.prescriptionCode} · Issued{" "}
            {formatClinicalDate(prescription.createdAt)}
          </p>
          <p>
            Digitally generated by Shuvo Clinic Chamber Management System.
          </p>
        </div>
        <div className="min-w-[180px] text-left sm:text-center print:text-center">
          <div className="mb-1.5 h-8 border-b border-slate-400" />
          <p className="text-xs font-semibold text-slate-900">
            Consulting Physician
          </p>
          <p className="text-[10px] text-slate-500">
            Shuvo Clinic — {prescription.branch.name}
          </p>
        </div>
      </footer>
    </div>
  );
}

export interface PrescriptionPrintModalProps {
  prescriptionId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fallbackPrescription?: PrescriptionDetail | null;
}

export function PrescriptionPrintModal({
  prescriptionId,
  open,
  onOpenChange,
  fallbackPrescription = null,
}: PrescriptionPrintModalProps) {
  const printRef = useRef<HTMLDivElement | null>(null);

  const {
    data: detailRes,
    isLoading,
    isError,
    refetch,
  } = usePrescriptionDetail(prescriptionId, {
    enabled: open && Boolean(prescriptionId),
  });

  const prescription = detailRes?.data ?? fallbackPrescription;

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: prescription
      ? `${prescription.prescriptionCode}-${prescription.patient.fullName}`
      : "Shuvo-Clinic-Prescription",
    pageStyle: A4_PAGE_STYLE,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] w-full max-w-4xl flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="flex flex-row items-center justify-between gap-3 border-b bg-card px-5 py-4 pr-12">
          <div className="space-y-0.5">
            <DialogTitle className="flex items-center gap-2 text-base">
              <FileTextIcon className="size-4 text-primary" />
              <span>
                {prescription
                  ? `Prescription ${prescription.prescriptionCode}`
                  : "Prescription Preview"}
              </span>
            </DialogTitle>
            <DialogDescription>
              A4 print-ready digital prescription sheet
            </DialogDescription>
          </div>
          {prescription && (
            <Button
              size="sm"
              onClick={() => handlePrint()}
              className="gap-1.5 shrink-0"
            >
              <PrinterIcon className="size-4" />
              <span>Print / Save PDF</span>
            </Button>
          )}
        </DialogHeader>

        <div className="flex-1 overflow-y-auto bg-slate-100/80 p-4 sm:p-6 dark:bg-slate-900/60">
          {isLoading && !prescription ? (
            <Loader
              label="Loading prescription sheet..."
              className="min-h-[360px]"
            />
          ) : isError && !prescription ? (
            <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-xl border bg-card p-6 text-center">
              <p className="text-sm font-medium text-destructive">
                Could not load this prescription.
              </p>
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          ) : prescription ? (
            <PrescriptionPrintA4
              prescription={prescription}
              printRef={printRef}
            />
          ) : null}
        </div>

        <DialogFooter className="mx-0 mb-0 rounded-b-xl border-t bg-card px-5 py-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
          {prescription && (
            <Button size="sm" onClick={() => handlePrint()} className="gap-1.5">
              <PrinterIcon className="size-4" />
              <span>Print A4 Sheet</span>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
