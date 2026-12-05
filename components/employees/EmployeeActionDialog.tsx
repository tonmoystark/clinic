"use client";

import { useState } from "react";
import { ShieldAlertIcon, UserCheckIcon } from "lucide-react";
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
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { ApiClientError } from "@/lib/api-client";
import { updateEmployeeStatusSchema } from "@/lib/validations";
import { useUpdateEmployeeStatus } from "@/hooks/queries";
import type { BranchItem, EmployeeItem } from "@/hooks/queries/types";

export type EmployeeActionMode = "approve" | "suspend";

interface EmployeeActionDialogProps {
  employee: EmployeeItem | null;
  mode: EmployeeActionMode | null;
  branches: BranchItem[];
  onClose: () => void;
}

export function EmployeeActionDialog({
  employee,
  mode,
  branches,
  onClose,
}: EmployeeActionDialogProps) {
  const open = Boolean(employee && mode);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      {employee && mode && (
        <EmployeeActionDialogBody
          key={`${employee.id}-${mode}-${employee.updatedAt}`}
          employee={employee}
          mode={mode}
          branches={branches}
          onClose={onClose}
        />
      )}
    </Dialog>
  );
}

function EmployeeActionDialogBody({
  employee,
  mode,
  branches,
  onClose,
}: {
  employee: EmployeeItem;
  mode: EmployeeActionMode;
  branches: BranchItem[];
  onClose: () => void;
}) {
  const updateStatus = useUpdateEmployeeStatus();
  const activeBranches = branches.filter((b) => b.isActive);

  const [branchId, setBranchId] = useState(employee.branchId ?? "");
  const [designation, setDesignation] = useState(employee.designation);
  const [banReason, setBanReason] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isSuspend = mode === "suspend";

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const payload = isSuspend
      ? {
          status: "SUSPENDED" as const,
          banReason: banReason.trim() || undefined,
        }
      : {
          status: "ACTIVE" as const,
          branchId: branchId || null,
          designation: designation.trim() || undefined,
        };

    const parsed = updateEmployeeStatusSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Invalid input.");
      return;
    }

    try {
      const res = await updateStatus.mutateAsync({
        id: employee.id,
        data: parsed.data,
      });

      if (isSuspend) {
        const revoked = res.meta?.revokedSessionsCount ?? 0;
        toast.add({
          title: "Employee suspended",
          description: `${employee.user.name} has been suspended (${revoked} active session${revoked === 1 ? "" : "s"} revoked).`,
          type: "success",
        });
      } else {
        toast.add({
          title:
            employee.status === "ACTIVE"
              ? "Assignment updated"
              : "Employee activated",
          description: `${employee.user.name} now has active staff access.`,
          type: "success",
        });
      }
      onClose();
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : "Could not update employee status.";
      setErrorMsg(msg);
      toast.add({
        title: "Action failed",
        description: msg,
        type: "error",
      });
    }
  };

  return (
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          {isSuspend ? (
            <>
              <ShieldAlertIcon className="size-4 text-destructive" />
              <span>Suspend Employee</span>
            </>
          ) : (
            <>
              <UserCheckIcon className="size-4 text-primary" />
              <span>
                {employee.status === "ACTIVE"
                  ? "Update Branch & Designation"
                  : employee.status === "SUSPENDED"
                    ? "Reactivate Employee"
                    : "Approve Employee"}
              </span>
            </>
          )}
        </DialogTitle>
        <DialogDescription>
          {employee.user.name} ({employee.user.email})
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleConfirm} className="space-y-4">
        {isSuspend ? (
          <>
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
              Suspending this employee immediately sets{" "}
              <strong>User.banned = true</strong> and revokes all active
              Better-Auth login sessions across devices.
            </div>
            <Field>
              <FieldLabel htmlFor="ban-reason">
                Suspension Reason (optional)
              </FieldLabel>
              <Input
                id="ban-reason"
                placeholder="e.g., Temporary leave or left clinic"
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
              />
            </Field>
          </>
        ) : (
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="assign-branch">Assigned Branch</FieldLabel>
              <select
                id="assign-branch"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="">Unassigned</option>
                {activeBranches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name} ({branch.city})
                  </option>
                ))}
              </select>
            </Field>

            <Field>
              <FieldLabel htmlFor="assign-designation">Designation</FieldLabel>
              <Input
                id="assign-designation"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="Receptionist"
              />
            </Field>
          </FieldGroup>
        )}

        {errorMsg && <p className="text-xs text-destructive">{errorMsg}</p>}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={updateStatus.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant={isSuspend ? "destructive" : "default"}
            disabled={updateStatus.isPending}
          >
            {updateStatus.isPending
              ? "Processing..."
              : isSuspend
                ? "Confirm Suspend"
                : employee.status === "ACTIVE"
                  ? "Save Assignment"
                  : "Approve & Activate"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
