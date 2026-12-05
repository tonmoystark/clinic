"use client";

import { useState } from "react";
import { AlertCircleIcon, SaveIcon, UserPenIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { ApiClientError } from "@/lib/api-client";
import { BLOOD_GROUPS, updatePatientSchema } from "@/lib/validations";
import { useUpdatePatient } from "@/hooks/queries";
import type { Gender, PatientProfileSummary } from "@/hooks/queries/types";

interface DirectEditPatientDialogProps {
  patient: PatientProfileSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DirectEditPatientDialog({
  patient,
  open,
  onOpenChange,
}: DirectEditPatientDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {patient && (
          <DirectEditPatientBody
            key={`${patient.id}-${patient.updatedAt}`}
            patient={patient}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function DirectEditPatientBody({
  patient,
  onClose,
}: {
  patient: PatientProfileSummary;
  onClose: () => void;
}) {
  const [fullName, setFullName] = useState(patient.fullName);
  const [phone, setPhone] = useState(patient.phone);
  const [age, setAge] = useState(String(patient.age));
  const [gender, setGender] = useState<Gender>(patient.gender);
  const [bloodGroup, setBloodGroup] = useState(patient.bloodGroup ?? "");
  const [address, setAddress] = useState(patient.address ?? "");
  const [chronicNotes, setChronicNotes] = useState(patient.chronicNotes ?? "");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const updatePatient = useUpdatePatient();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const payload: Record<string, unknown> = {};
    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();
    const parsedAge = Number(age);
    const trimmedBlood = bloodGroup.trim() || null;
    const trimmedAddress = address.trim() || null;
    const trimmedChronic = chronicNotes.trim() || null;

    if (trimmedName !== patient.fullName) payload.fullName = trimmedName;
    if (trimmedPhone !== patient.phone) payload.phone = trimmedPhone;
    if (parsedAge !== patient.age) payload.age = parsedAge;
    if (gender !== patient.gender) payload.gender = gender;
    if (trimmedBlood !== (patient.bloodGroup ?? null)) {
      payload.bloodGroup = trimmedBlood;
    }
    if (trimmedAddress !== (patient.address ?? null)) {
      payload.address = trimmedAddress;
    }
    if (trimmedChronic !== (patient.chronicNotes ?? null)) {
      payload.chronicNotes = trimmedChronic;
    }

    if (Object.keys(payload).length === 0) {
      toast.add({
        title: "No changes made",
        description: "All patient fields are unchanged.",
        type: "info",
      });
      onClose();
      return;
    }

    const parsed = updatePatientSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ?? "Please check the entered values.",
      );
      return;
    }

    try {
      await updatePatient.mutateAsync({
        id: patient.id,
        data: parsed.data,
      });
      toast.add({
        title: "Patient updated",
        description: `${trimmedName} (${patient.patientCode}) saved directly.`,
        type: "success",
      });
      onClose();
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Could not update patient record.";
      setErrorMsg(msg);
      toast.add({
        title: "Update failed",
        description: msg,
        type: "error",
      });
    }
  };

  const isBusy = updatePatient.isPending;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <UserPenIcon className="size-4 text-primary" />
          <span>Edit Patient Record</span>
        </DialogTitle>
        <DialogDescription>
          Directly update demographics and clinical chronic notes for{" "}
          <span className="font-mono font-medium text-foreground">
            {patient.patientCode}
          </span>
          . Changes are logged in the audit trail.
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="doc-edit-name">Full Name</FieldLabel>
          <Input
            id="doc-edit-name"
            disabled={isBusy}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            maxLength={120}
            required
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="doc-edit-phone">Phone Number</FieldLabel>
          <Input
            id="doc-edit-phone"
            disabled={isBusy}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="017XXXXXXXX"
            className="font-mono"
            required
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="doc-edit-age">Age (Years)</FieldLabel>
          <Input
            id="doc-edit-age"
            type="number"
            min={0}
            max={130}
            disabled={isBusy}
            value={age}
            onChange={(e) => setAge(e.target.value)}
            className="font-mono"
            required
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="doc-edit-gender">Gender</FieldLabel>
          <select
            id="doc-edit-gender"
            disabled={isBusy}
            value={gender}
            onChange={(e) => setGender(e.target.value as Gender)}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
            <option value="OTHER">Other</option>
          </select>
        </Field>

        <Field>
          <FieldLabel htmlFor="doc-edit-blood">Blood Group</FieldLabel>
          <select
            id="doc-edit-blood"
            disabled={isBusy}
            value={bloodGroup}
            onChange={(e) => setBloodGroup(e.target.value)}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">Not specified</option>
            {BLOOD_GROUPS.map((bg) => (
              <option key={bg} value={bg}>
                {bg}
              </option>
            ))}
          </select>
        </Field>

        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="doc-edit-address">Address</FieldLabel>
          <Input
            id="doc-edit-address"
            disabled={isBusy}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="House, road, area, city"
            maxLength={300}
          />
        </Field>

        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="doc-edit-chronic">
            Chronic Conditions &amp; Drug Allergies
          </FieldLabel>
          <Textarea
            id="doc-edit-chronic"
            disabled={isBusy}
            value={chronicNotes}
            onChange={(e) => setChronicNotes(e.target.value)}
            placeholder="e.g. Type 2 Diabetes, Hypertension, Penicillin allergy..."
            rows={3}
            maxLength={2000}
          />
        </Field>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isBusy}
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={isBusy} className="gap-1.5">
          <SaveIcon className="size-4" />
          <span>{isBusy ? "Saving..." : "Save Changes"}</span>
        </Button>
      </DialogFooter>
    </form>
  );
}
