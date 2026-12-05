"use client";

import { useState } from "react";
import { ArrowRightLeftIcon, Building2Icon, CalendarIcon } from "lucide-react";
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
import { toast } from "@/components/ui/toast";
import { ApiClientError } from "@/lib/api-client";
import { shiftBranchSchema } from "@/lib/validations";
import { useBranches, useShiftTokenBranch } from "@/hooks/queries";
import { useAppStore } from "@/stores/use-app-store";
import { formatDhakaDateString } from "@/lib/date";
import { formatNumber } from "@/lib/i18n";
import type { StaffTokenItem } from "@/hooks/queries/types";

interface ShiftBranchModalProps {
  token: StaffTokenItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ShiftBranchModal({
  token,
  open,
  onOpenChange,
}: ShiftBranchModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && token && (
        <ShiftBranchModalBody
          key={token.id}
          token={token}
          onClose={() => onOpenChange(false)}
        />
      )}
    </Dialog>
  );
}

function ShiftBranchModalBody({
  token,
  onClose,
}: {
  token: StaffTokenItem;
  onClose: () => void;
}) {
  const locale = useAppStore((state) => state.locale);
  const shiftBranch = useShiftTokenBranch();

  const initialDate =
    token.appointmentDate.slice(0, 10) || formatDhakaDateString();

  const [appointmentDate, setAppointmentDate] = useState(initialDate);
  const [targetBranchId, setTargetBranchId] = useState("");
  const [reason, setReason] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: branchesRes, isFetching: loadingBranches } = useBranches({
    date: appointmentDate,
  });

  const branches = branchesRes?.data ?? [];
  const selectedBranch =
    branches.find((b) => b.id === targetBranchId) ?? null;

  const isSameBranchAndDate =
    targetBranchId === token.branchId && appointmentDate === initialDate;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = shiftBranchSchema.safeParse({
      targetBranchId,
      appointmentDate,
      reason: reason.trim() || undefined,
    });

    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ?? "Please select a valid branch.",
      );
      return;
    }

    try {
      const res = await shiftBranch.mutateAsync({
        id: token.id,
        data: parsed.data,
      });

      const newTok = res.data.newToken;
      toast.add({
        title: "Token shifted successfully",
        description: `${token.patient.fullName} moved to ${newTok.branch.name} as Token #${newTok.tokenNumber}.`,
        type: "success",
      });
      onClose();
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : "Could not shift token to the selected branch.";
      setErrorMsg(msg);
      toast.add({
        title: "Shift failed",
        description: msg,
        type: "error",
      });
    }
  };

  return (
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <ArrowRightLeftIcon className="size-4 text-primary" />
          <span>Shift Patient Token to Another Branch</span>
        </DialogTitle>
        <DialogDescription>
          Token #{formatNumber(token.tokenNumber, locale, { padStart: 2 })} •{" "}
          {token.patient.fullName} ({token.patient.patientCode}) from{" "}
          <strong>{token.branch.name}</strong>. The current token will be marked
          FAILED and a new sequential token will be issued at the target branch.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-4">
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="shift-date">Target Appointment Date</FieldLabel>
            <div className="relative">
              <CalendarIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="shift-date"
                type="date"
                min={formatDhakaDateString()}
                value={appointmentDate}
                onChange={(e) => setAppointmentDate(e.target.value)}
                className="pl-8"
              />
            </div>
          </Field>

          <Field>
            <FieldLabel htmlFor="shift-branch">Target Branch</FieldLabel>
            <select
              id="shift-branch"
              value={targetBranchId}
              onChange={(e) => setTargetBranchId(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            >
              <option value="">
                {loadingBranches ? "Loading branches..." : "Select target branch"}
              </option>
              {branches.map((branch) => {
                const rem = branch.dailyStats?.remainingTokens ?? branch.dailyTokenLimit;
                const openLabel = branch.isOpenOnDate
                  ? `${rem} left`
                  : "Closed";
                return (
                  <option key={branch.id} value={branch.id}>
                    {branch.name} ({branch.city}) — {openLabel}
                  </option>
                );
              })}
            </select>
          </Field>

          {selectedBranch && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 p-3 text-xs">
              <div className="flex items-center gap-2">
                <Building2Icon className="size-4 text-primary" />
                <div>
                  <p className="font-medium text-foreground">
                    {selectedBranch.name}
                  </p>
                  <p className="text-muted-foreground">
                    {selectedBranch.address}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {selectedBranch.isOpenOnDate ? (
                  <Badge className="bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
                    {formatNumber(
                      selectedBranch.dailyStats?.remainingTokens ?? 0,
                      locale,
                    )}{" "}
                    slots left
                  </Badge>
                ) : (
                  <Badge variant="destructive">Closed on {appointmentDate}</Badge>
                )}
              </div>
            </div>
          )}

          <Field>
            <FieldLabel htmlFor="shift-reason">Reason (optional)</FieldLabel>
            <Input
              id="shift-reason"
              placeholder="e.g., Doctor shifted evening chamber"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        </FieldGroup>

        {isSameBranchAndDate && (
          <p className="text-xs text-destructive">
            Choose a different branch or date to transfer this token.
          </p>
        )}

        {errorMsg && <p className="text-xs text-destructive">{errorMsg}</p>}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={shiftBranch.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={
              shiftBranch.isPending ||
              !targetBranchId ||
              isSameBranchAndDate ||
              Boolean(selectedBranch && !selectedBranch.isOpenOnDate)
            }
          >
            {shiftBranch.isPending ? "Shifting..." : "Confirm Branch Shift"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
