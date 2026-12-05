"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2Icon,
  PhoneIcon,
  SearchIcon,
  TicketPlusIcon,
  UserPlusIcon,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { VisitTypeBadge } from "@/components/tokens/TokenStatusBadge";
import { toast } from "@/components/ui/toast";
import { ApiClientError } from "@/lib/api-client";
import {
  BLOOD_GROUPS,
  createTokenSchema,
  createWalkInPatientSchema,
} from "@/lib/validations";
import {
  useCreateToken,
  useCreateWalkInPatient,
  usePatients,
} from "@/hooks/queries";
import { cn } from "@/lib/utils";
import type { Gender, PatientProfileSummary } from "@/hooks/queries/types";

type ModalTab = "existing" | "new";

interface WalkInTokenModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branchId: string | null;
  branchName?: string;
  appointmentDate: string;
}

export function WalkInTokenModal({
  open,
  onOpenChange,
  branchId,
  branchName,
  appointmentDate,
}: WalkInTokenModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <WalkInTokenModalBody
          key={`${branchId ?? "none"}-${appointmentDate}`}
          branchId={branchId}
          branchName={branchName}
          appointmentDate={appointmentDate}
          onClose={() => onOpenChange(false)}
        />
      )}
    </Dialog>
  );
}

function WalkInTokenModalBody({
  branchId,
  branchName,
  appointmentDate,
  onClose,
}: {
  branchId: string | null;
  branchName?: string;
  appointmentDate: string;
  onClose: () => void;
}) {
  const createPatient = useCreateWalkInPatient();
  const createToken = useCreateToken();

  const [tab, setTab] = useState<ModalTab>("existing");
  const [rawSearch, setRawSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedPatient, setSelectedPatient] =
    useState<PatientProfileSummary | null>(null);
  const [chiefComplaint, setChiefComplaint] = useState("");

  // New walk-in form fields
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState<Gender>("MALE");
  const [bloodGroup, setBloodGroup] = useState("");
  const [address, setAddress] = useState("");
  const [chronicNotes, setChronicNotes] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(rawSearch.trim());
    }, 220);
    return () => clearTimeout(timer);
  }, [rawSearch]);

  const { data: patientsRes, isFetching: searching } = usePatients({
    search: debouncedSearch || undefined,
    limit: 8,
    enabled: tab === "existing",
  });

  const searchResults = patientsRes?.data ?? [];
  const isSubmitting = createPatient.isPending || createToken.isPending;

  const switchToNewWithPrefill = () => {
    const trimmed = rawSearch.trim();
    if (/^[\d+\-\s]{6,}$/.test(trimmed)) {
      setPhone(trimmed);
    } else if (trimmed.length >= 2) {
      setFullName(trimmed);
    }
    setErrorMsg(null);
    setTab("new");
  };

  const handleIssueExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!branchId) {
      setErrorMsg("Please select an active branch first.");
      return;
    }

    if (!selectedPatient) {
      setErrorMsg("Please select a patient from the search list.");
      return;
    }

    const parsed = createTokenSchema.safeParse({
      branchId,
      patientId: selectedPatient.id,
      appointmentDate,
      source: "WALK_IN",
      chiefComplaint: chiefComplaint.trim() || null,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Invalid booking data.");
      return;
    }

    try {
      const res = await createToken.mutateAsync(parsed.data);
      toast.add({
        title: `Token #${res.data.tokenNumber} issued`,
        description: `${selectedPatient.fullName} added to queue (${res.data.scheduledTime ?? "TBA"}).`,
        type: "success",
      });
      onClose();
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : "Could not issue walk-in token.";
      setErrorMsg(msg);
      toast.add({ title: "Booking failed", description: msg, type: "error" });
    }
  };

  const handleRegisterAndIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!branchId) {
      setErrorMsg("Please select an active branch first.");
      return;
    }

    const parsedPatient = createWalkInPatientSchema.safeParse({
      fullName,
      phone,
      age,
      gender,
      bloodGroup: bloodGroup || null,
      address: address.trim() || null,
      chronicNotes: chronicNotes.trim() || null,
    });

    if (!parsedPatient.success) {
      setErrorMsg(
        parsedPatient.error.issues[0]?.message ??
          "Please fill in all required patient fields.",
      );
      return;
    }

    try {
      const patientRes = await createPatient.mutateAsync(parsedPatient.data);
      const newPatient = patientRes.data;

      try {
        const tokenRes = await createToken.mutateAsync({
          branchId,
          patientId: newPatient.id,
          appointmentDate,
          source: "WALK_IN",
          chiefComplaint: chiefComplaint.trim() || null,
        });

        toast.add({
          title: `Token #${tokenRes.data.tokenNumber} issued`,
          description: `Registered ${newPatient.fullName} (${newPatient.patientCode}) and issued token.`,
          type: "success",
        });
        onClose();
      } catch (tokenError) {
        const msg =
          tokenError instanceof ApiClientError
            ? tokenError.message
            : "Patient was registered, but token issuance failed.";
        setErrorMsg(
          `Patient ${newPatient.patientCode} was created, but token failed: ${msg}`,
        );
        toast.add({
          title: "Patient created, token failed",
          description: msg,
          type: "error",
        });
      }
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : "Could not register walk-in patient.";
      setErrorMsg(msg);
      toast.add({
        title: "Registration failed",
        description: msg,
        type: "error",
      });
    }
  };

  return (
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <TicketPlusIcon className="size-4 text-primary" />
          <span>Issue Walk-In Token</span>
        </DialogTitle>
        <DialogDescription>
          {branchName ? `${branchName} • ` : ""}Appointment date:{" "}
          <strong>{appointmentDate}</strong>
        </DialogDescription>
      </DialogHeader>

      {/* Mode Switch Tabs */}
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted/50 p-1">
        <button
          type="button"
          onClick={() => {
            setTab("existing");
            setErrorMsg(null);
          }}
          className={cn(
            "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
            tab === "existing"
              ? "bg-card text-foreground shadow-2xs"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <SearchIcon className="size-3.5" />
          Existing Patient
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("new");
            setErrorMsg(null);
          }}
          className={cn(
            "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
            tab === "new"
              ? "bg-card text-foreground shadow-2xs"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <UserPlusIcon className="size-3.5" />
          New Walk-In Patient
        </button>
      </div>

      {tab === "existing" ? (
        <form onSubmit={handleIssueExisting} className="space-y-4">
          <Field>
            <FieldLabel htmlFor="walkin-search">
              Search by Phone, Name, or Patient Code
            </FieldLabel>
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="walkin-search"
                value={rawSearch}
                onChange={(e) => setRawSearch(e.target.value)}
                placeholder="e.g., 017..., Rahim, or PT-2026-0001"
                className="pl-8"
              />
            </div>
          </Field>

          <div className="max-h-52 space-y-1.5 overflow-y-auto rounded-xl border border-border bg-muted/20 p-2">
            {searching ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                Searching patients...
              </p>
            ) : searchResults.length === 0 ? (
              <div className="space-y-2 py-4 text-center">
                <p className="text-xs text-muted-foreground">
                  No matching patient found.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={switchToNewWithPrefill}
                  className="gap-1"
                >
                  <UserPlusIcon className="size-3" />
                  Register as new walk-in
                </Button>
              </div>
            ) : (
              searchResults.map((patient) => {
                const isSelected = selectedPatient?.id === patient.id;
                return (
                  <button
                    key={patient.id}
                    type="button"
                    onClick={() => setSelectedPatient(patient)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors",
                      isSelected
                        ? "border-primary bg-primary/10"
                        : "border-transparent bg-card hover:border-border",
                    )}
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                        {isSelected && (
                          <CheckCircle2Icon className="size-3.5 shrink-0 text-primary" />
                        )}
                        <span className="truncate">{patient.fullName}</span>
                      </p>
                      <p className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="font-mono">{patient.patientCode}</span>
                        <span className="inline-flex items-center gap-1">
                          <PhoneIcon className="size-3" />
                          {patient.phone}
                        </span>
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Badge variant="outline" className="text-[10px]">
                        {patient.age}y / {patient.gender[0]}
                      </Badge>
                      {patient.visitType && (
                        <VisitTypeBadge visitType={patient.visitType} />
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <Field>
            <FieldLabel htmlFor="walkin-complaint-existing">
              Chief Complaint (optional)
            </FieldLabel>
            <Input
              id="walkin-complaint-existing"
              value={chiefComplaint}
              onChange={(e) => setChiefComplaint(e.target.value)}
              placeholder="e.g., Fever and body ache for 2 days"
            />
          </Field>

          {errorMsg && <p className="text-xs text-destructive">{errorMsg}</p>}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || !selectedPatient || !branchId}
            >
              {isSubmitting ? "Issuing..." : "Issue Walk-In Token"}
            </Button>
          </DialogFooter>
        </form>
      ) : (
        <form onSubmit={handleRegisterAndIssue} className="space-y-4">
          <FieldGroup>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="new-fullname">Full Name *</FieldLabel>
                <Input
                  id="new-fullname"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Karim Mia"
                  required
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="new-phone">Phone *</FieldLabel>
                <Input
                  id="new-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  required
                />
              </Field>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <Field>
                <FieldLabel htmlFor="new-age">Age *</FieldLabel>
                <Input
                  id="new-age"
                  type="number"
                  min={0}
                  max={130}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="35"
                  required
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="new-gender">Gender *</FieldLabel>
                <select
                  id="new-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value as Gender)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-2 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </select>
              </Field>

              <Field>
                <FieldLabel htmlFor="new-blood">Blood Group</FieldLabel>
                <select
                  id="new-blood"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-2 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">Unknown</option>
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="new-address">Address (optional)</FieldLabel>
              <Input
                id="new-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Uttara Sector 7, Dhaka"
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="new-notes">
                Chronic Notes / Allergies (optional)
              </FieldLabel>
              <Input
                id="new-notes"
                value={chronicNotes}
                onChange={(e) => setChronicNotes(e.target.value)}
                placeholder="e.g., Hypertension, Diabetic"
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="walkin-complaint-new">
                Chief Complaint (optional)
              </FieldLabel>
              <Input
                id="walkin-complaint-new"
                value={chiefComplaint}
                onChange={(e) => setChiefComplaint(e.target.value)}
                placeholder="e.g., Persistent headache"
              />
            </Field>
          </FieldGroup>

          {errorMsg && <p className="text-xs text-destructive">{errorMsg}</p>}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || !branchId}>
              {isSubmitting ? "Registering..." : "Register & Issue Token"}
            </Button>
          </DialogFooter>
        </form>
      )}
    </DialogContent>
  );
}
