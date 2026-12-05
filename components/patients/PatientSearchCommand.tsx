"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneIcon, UserIcon } from "lucide-react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Badge } from "@/components/ui/badge";
import { usePatients } from "@/hooks/queries";
import { useAppStore } from "@/stores/use-app-store";
import { t, VISIT_TYPE_LABELS } from "@/lib/i18n";
import type { UserRole } from "@/hooks/queries/types";

interface PatientSearchCommandProps {
  role: UserRole;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function PatientSearchCommand({
  role,
  open,
  onOpenChange,
}: PatientSearchCommandProps) {
  const router = useRouter();
  const locale = useAppStore((state) => state.locale);
  const [rawSearch, setRawSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(rawSearch.trim());
    }, 220);
    return () => clearTimeout(timer);
  }, [rawSearch]);

  useEffect(() => {
    if (role === "PATIENT") return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(!open);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange, role]);

  const { data, isFetching } = usePatients({
    search: debouncedSearch || undefined,
    limit: 12,
    enabled: open && role !== "PATIENT",
  });

  if (role === "PATIENT") {
    return null;
  }

  const patients = data?.data ?? [];
  const rolePrefix = role === "DOCTOR_ADMIN" ? "/doctor" : "/employee";

  const handleSelectPatient = (patientId: string) => {
    onOpenChange(false);
    setRawSearch("");
    router.push(`${rolePrefix}/patients/${patientId}`);
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t(locale, "searchPatients")}
      description="Search by patient name, phone number, or patient code."
    >
      <Command shouldFilter={false}>
        <CommandInput
          value={rawSearch}
          onValueChange={setRawSearch}
          placeholder={
            locale === "bn"
              ? "নাম, ফোন নম্বর বা কোড (PT-2026-...) দিয়ে খুঁজুন..."
              : "Search by name, phone (017...), or code (PT-2026-...)..."
          }
        />
        <CommandList>
          <CommandEmpty>
            {isFetching
              ? t(locale, "loading")
              : locale === "bn"
                ? "কোনো রোগী পাওয়া যায়নি।"
                : "No matching patients found."}
          </CommandEmpty>
          {patients.length > 0 && (
            <CommandGroup
              heading={locale === "bn" ? "রোগী তালিকা" : "Patients"}
            >
              {patients.map((patient) => (
                <CommandItem
                  key={patient.id}
                  value={patient.id}
                  onSelect={() => handleSelectPatient(patient.id)}
                  className="flex items-center justify-between gap-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <UserIcon className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{patient.fullName}</p>
                      <p className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="font-mono">{patient.patientCode}</span>
                        <span className="inline-flex items-center gap-1">
                          <PhoneIcon className="size-3" />
                          {patient.phone}
                        </span>
                      </p>
                    </div>
                  </div>
                  {patient.visitType && (
                    <Badge
                      variant="secondary"
                      className={
                        patient.visitType === "NEW"
                          ? "bg-violet-100 text-violet-800"
                          : "bg-slate-100 text-slate-700"
                      }
                    >
                      {VISIT_TYPE_LABELS[locale][patient.visitType]}
                    </Badge>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
