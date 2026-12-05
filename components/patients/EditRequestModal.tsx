"use client";

import { useMemo, useState } from "react";
import { FilePenLineIcon } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { ApiClientError } from "@/lib/api-client";
import { BLOOD_GROUPS, createEditRequestSchema } from "@/lib/validations";
import { useCreateEditRequest } from "@/hooks/queries";
import type { Gender, PatientProfileSummary } from "@/hooks/queries/types";

interface EditRequestModalProps {
  patient: PatientProfileSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function EditRequestModal({
  patient,
  open,
  onOpenChange,
}: EditRequestModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && patient && (
        <EditRequestModalBody
          key={`${patient.id}-${patient.updatedAt}`}
          patient={patient}
          onClose={() => onOpenChange(false)}
        />
      )}
    </Dialog>
  );
}

function EditRequestModalBody({
  patient,
  onClose,
}: {
  patient: PatientProfileSummary;
  onClose: () => void;
}) {
  const createEditRequest = useCreateEditRequest();

  const [fullName, setFullName] = useState(patient.fullName);
  const [phone, setPhone] = useState(patient.phone);
  const [age, setAge] = useState(String(patient.age));
  const [gender, setGender] = useState<Gender>(patient.gender);
  const [bloodGroup, setBloodGroup] = useState(patient.bloodGroup ?? "");
  const [address, setAddress] = useState(patient.address ?? "");
  const [chronicNotes, setChronicNotes] = useState(patient.chronicNotes ?? "");
  const [reason, setReason] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const proposedData = useMemo(() => {
    const diff: Record<string, unknown> = {};

    if (fullName.trim() !== patient.fullName) {
      diff.fullName = fullName.trim();
    }
    if (phone.trim() !== patient.phone) {
      diff.phone = phone.trim();
    }
    const parsedAge = Number(age);
    if (Number.isFinite(parsedAge) && parsedAge !== patient.age) {
      diff.age = parsedAge;
    }
    if (gender !== patient.gender) {
      diff.gender = gender;
    }
    const nextBlood = bloodGroup || null;
    if (nextBlood !== (patient.bloodGroup ?? null)) {
      diff.bloodGroup = nextBlood;
    }
    const nextAddress = address.trim() || null;
    if (nextAddress !== (patient.address ?? null)) {
      diff.address = nextAddress;
    }
    const nextNotes = chronicNotes.trim() || null;
    if (nextNotes !== (patient.chronicNotes ?? null)) {
      diff.chronicNotes = nextNotes;
    }

    return diff;
  }, [address, age, bloodGroup, chronicNotes, fullName, gender, patient, phone]);

  const changedFieldCount = Object.keys(proposedData).length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (changedFieldCount === 0) {
      setErrorMsg("Change at least one field before submitting a request.");
      return;
    }

    const parsed = createEditRequestSchema.safeParse({
      patientId: patient.id,
      proposedData,
      reason,
    });

    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ?? "Please review the fields entered.",
      );
      return;
    }

    try {
      await createEditRequest.mutateAsync(parsed.data);
      toast.add({
        title: "Edit request submitted",
        description: `Sent ${changedFieldCount} proposed change${changedFieldCount === 1 ? "" : "s"} for ${patient.fullName} to the Doctor for approval.`,
        type: "success",
      });
      onClose();
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : "Could not submit edit request.";
      setErrorMsg(msg);
      toast.add({
        title: "Submission failed",
        description: msg,
        type: "error",
      });
    }
  };

  return (
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <FilePenLineIcon className="size-4 text-primary" />
          <span>Request Patient Data Edit</span>
        </DialogTitle>
        <DialogDescription>
          {patient.fullName} ({patient.patientCode}). Proposed changes will be
          reviewed and approved by the Doctor before updating the record.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
          <span className="text-muted-foreground">
            Modify only the fields that need correction.
          </span>
          <Badge
            variant={changedFieldCount > 0 ? "secondary" : "outline"}
            className={
              changedFieldCount > 0 ? "bg-primary/10 text-primary" : ""
            }
          >
            {changedFieldCount} field{changedFieldCount === 1 ? "" : "s"} changed
          </Badge>
        </div>

        <FieldGroup>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="edit-req-name">Full Name</FieldLabel>
              <Input
                id="edit-req-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="edit-req-phone">Phone</FieldLabel>
              <Input
                id="edit-req-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Field>
              <FieldLabel htmlFor="edit-req-age">Age</FieldLabel>
              <Input
                id="edit-req-age"
                type="number"
                min={0}
                max={130}
                value={age}
                onChange={(e) => setAge(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="edit-req-gender">Gender</FieldLabel>
              <select
                id="edit-req-gender"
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
              <FieldLabel htmlFor="edit-req-blood">Blood Group</FieldLabel>
              <select
                id="edit-req-blood"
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
            <FieldLabel htmlFor="edit-req-address">Address</FieldLabel>
            <Input
              id="edit-req-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Address"
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="edit-req-notes">
              Chronic Notes / Allergies
            </FieldLabel>
            <Input
              id="edit-req-notes"
              value={chronicNotes}
              onChange={(e) => setChronicNotes(e.target.value)}
              placeholder="Allergies or chronic conditions"
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="edit-req-reason">
              Reason for Change *
            </FieldLabel>
            <Textarea
              id="edit-req-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Patient corrected phone number and age at reception desk"
              required
            />
          </Field>
        </FieldGroup>

        {errorMsg && <p className="text-xs text-destructive">{errorMsg}</p>}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={createEditRequest.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={createEditRequest.isPending || changedFieldCount === 0}
          >
            {createEditRequest.isPending
              ? "Submitting..."
              : "Submit for Doctor Approval"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
