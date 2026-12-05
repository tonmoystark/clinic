"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { EyeIcon, EyeOffIcon } from "lucide-react";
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
import { createEmployeeSchema } from "@/lib/validations";
import { useCreateEmployee } from "@/hooks/queries";
import type { BranchItem } from "@/hooks/queries/types";

interface AddEmployeeFormValues {
  name: string;
  email: string;
  password: string;
  phone: string;
  branchId: string;
  designation: string;
  status: "ACTIVE" | "PENDING";
}

interface AddEmployeeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branches: BranchItem[];
}

export function AddEmployeeDialog({
  open,
  onOpenChange,
  branches,
}: AddEmployeeDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <AddEmployeeDialogBody
          branches={branches}
          onClose={() => onOpenChange(false)}
        />
      )}
    </Dialog>
  );
}

function AddEmployeeDialogBody({
  branches,
  onClose,
}: {
  branches: BranchItem[];
  onClose: () => void;
}) {
  const createEmployee = useCreateEmployee();
  const [showPassword, setShowPassword] = useState(false);

  const activeBranches = branches.filter((b) => b.isActive);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<AddEmployeeFormValues>({
    defaultValues: {
      name: "",
      email: "",
      password: "",
      phone: "",
      branchId: activeBranches[0]?.id ?? "",
      designation: "Receptionist",
      status: "ACTIVE",
    },
  });

  const onSubmit = async (values: AddEmployeeFormValues) => {
    const parsed = createEmployeeSchema.safeParse({
      name: values.name,
      email: values.email,
      password: values.password,
      phone: values.phone.trim() || undefined,
      branchId: values.branchId || null,
      designation: values.designation,
      status: values.status,
    });

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof AddEmployeeFormValues | undefined;
        if (field) {
          setError(field, { message: issue.message });
        }
      }
      return;
    }

    try {
      await createEmployee.mutateAsync(parsed.data);
      toast.add({
        title: "Employee account created",
        description: `${parsed.data.name} can now log in with their email and password.`,
        type: "success",
      });
      onClose();
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : "Could not create employee account.";
      toast.add({
        title: "Creation failed",
        description: msg,
        type: "error",
      });
    }
  };

  return (
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Add New Employee</DialogTitle>
        <DialogDescription>
          Directly create a staff account with verified credentials and assign
          them to a clinic branch.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <FieldGroup>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="emp-name">Full Name</FieldLabel>
              <Input
                id="emp-name"
                placeholder="Rahim Uddin"
                {...register("name")}
              />
              {errors.name && (
                <p className="text-xs text-destructive">{errors.name.message}</p>
              )}
            </Field>

            <Field>
              <FieldLabel htmlFor="emp-designation">Designation</FieldLabel>
              <Input
                id="emp-designation"
                placeholder="Receptionist / Compounder"
                {...register("designation")}
              />
              {errors.designation && (
                <p className="text-xs text-destructive">
                  {errors.designation.message}
                </p>
              )}
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="emp-email">Email</FieldLabel>
              <Input
                id="emp-email"
                type="email"
                placeholder="staff@shuvoclinic.com"
                {...register("email")}
              />
              {errors.email && (
                <p className="text-xs text-destructive">
                  {errors.email.message}
                </p>
              )}
            </Field>

            <Field>
              <FieldLabel htmlFor="emp-phone">Phone (optional)</FieldLabel>
              <Input
                id="emp-phone"
                placeholder="01711223344"
                {...register("phone")}
              />
              {errors.phone && (
                <p className="text-xs text-destructive">
                  {errors.phone.message}
                </p>
              )}
            </Field>
          </div>

          <Field>
            <FieldLabel htmlFor="emp-password">Initial Password</FieldLabel>
            <div className="relative">
              <Input
                id="emp-password"
                type={showPassword ? "text" : "password"}
                placeholder="Minimum 8 characters"
                className="pr-9"
                {...register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOffIcon className="size-4" />
                ) : (
                  <EyeIcon className="size-4" />
                )}
              </button>
            </div>
            {errors.password && (
              <p className="text-xs text-destructive">
                {errors.password.message}
              </p>
            )}
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="emp-branch">Assigned Branch</FieldLabel>
              <select
                id="emp-branch"
                {...register("branchId")}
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
              <FieldLabel htmlFor="emp-status">Initial Status</FieldLabel>
              <select
                id="emp-status"
                {...register("status")}
                className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="ACTIVE">Active (Immediate Access)</option>
                <option value="PENDING">Pending Approval</option>
              </select>
            </Field>
          </div>
        </FieldGroup>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={createEmployee.isPending}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={createEmployee.isPending}>
            {createEmployee.isPending ? "Creating..." : "Create Employee"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
