"use client";

import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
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
import { Switch } from "@/components/ui/switch";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { ApiClientError } from "@/lib/api-client";
import { createBranchSchema } from "@/lib/validations";
import { useCreateBranch, useUpdateBranch } from "@/hooks/queries";
import type { BranchItem } from "@/hooks/queries/types";

interface BranchFormValues {
  name: string;
  city: string;
  address: string;
  contactPhone: string;
  dailyTokenLimit: string;
  avgConsultMins: string;
  isActive: boolean;
}

interface BranchFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branch?: BranchItem | null;
}

export function BranchFormDialog({
  open,
  onOpenChange,
  branch,
}: BranchFormDialogProps) {
  const isEditing = Boolean(branch);
  const createBranch = useCreateBranch();
  const updateBranch = useUpdateBranch();

  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    formState: { errors },
  } = useForm<BranchFormValues>({
    defaultValues: {
      name: "",
      city: "Dhaka",
      address: "",
      contactPhone: "",
      dailyTokenLimit: "40",
      avgConsultMins: "10",
      isActive: true,
    },
  });

  useEffect(() => {
    if (!open) return;
    if (branch) {
      reset({
        name: branch.name,
        city: branch.city,
        address: branch.address,
        contactPhone: branch.contactPhone,
        dailyTokenLimit: String(branch.dailyTokenLimit),
        avgConsultMins: String(branch.avgConsultMins),
        isActive: branch.isActive,
      });
    } else {
      reset({
        name: "",
        city: "Dhaka",
        address: "",
        contactPhone: "",
        dailyTokenLimit: "40",
        avgConsultMins: "10",
        isActive: true,
      });
    }
  }, [open, branch, reset]);

  const isActive = useWatch({ control, name: "isActive" });
  const isPending = createBranch.isPending || updateBranch.isPending;

  const onSubmit = async (values: BranchFormValues) => {
    const parsed = createBranchSchema.safeParse({
      name: values.name,
      city: values.city,
      address: values.address,
      contactPhone: values.contactPhone,
      dailyTokenLimit: values.dailyTokenLimit,
      avgConsultMins: values.avgConsultMins,
      isActive: values.isActive,
    });

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof BranchFormValues | undefined;
        if (field) {
          setError(field, { message: issue.message });
        }
      }
      return;
    }

    try {
      if (branch) {
        await updateBranch.mutateAsync({
          id: branch.id,
          data: parsed.data,
        });
        toast.add({
          title: "Branch updated",
          description: `${parsed.data.name} details have been saved.`,
          type: "success",
        });
      } else {
        await createBranch.mutateAsync(parsed.data);
        toast.add({
          title: "Branch created",
          description: `${parsed.data.name} is ready. Configure its weekly chamber hours next.`,
          type: "success",
        });
      }
      onOpenChange(false);
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : "Could not save branch details.";
      toast.add({
        title: isEditing ? "Update failed" : "Creation failed",
        description: msg,
        type: "error",
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Edit Chamber Branch" : "Add New Chamber Branch"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update branch contact info, daily token cap, or average consultation time."
              : "Register a new clinic branch. You can set weekly chamber hours immediately after."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <FieldGroup>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="branch-name">Branch Name</FieldLabel>
                <Input
                  id="branch-name"
                  placeholder="Uttara Chamber"
                  {...register("name")}
                />
                {errors.name && (
                  <p className="text-xs text-destructive">
                    {errors.name.message}
                  </p>
                )}
              </Field>

              <Field>
                <FieldLabel htmlFor="branch-city">City</FieldLabel>
                <Input
                  id="branch-city"
                  placeholder="Dhaka"
                  {...register("city")}
                />
                {errors.city && (
                  <p className="text-xs text-destructive">
                    {errors.city.message}
                  </p>
                )}
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="branch-address">Full Address</FieldLabel>
              <Input
                id="branch-address"
                placeholder="House 12, Road 7, Sector 4, Uttara"
                {...register("address")}
              />
              {errors.address && (
                <p className="text-xs text-destructive">
                  {errors.address.message}
                </p>
              )}
            </Field>

            <Field>
              <FieldLabel htmlFor="branch-phone">Contact Phone</FieldLabel>
              <Input
                id="branch-phone"
                placeholder="01712345678"
                {...register("contactPhone")}
              />
              {errors.contactPhone && (
                <p className="text-xs text-destructive">
                  {errors.contactPhone.message}
                </p>
              )}
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel htmlFor="branch-limit">
                  Daily Token Limit
                </FieldLabel>
                <Input
                  id="branch-limit"
                  type="number"
                  min={1}
                  max={500}
                  {...register("dailyTokenLimit")}
                />
                {errors.dailyTokenLimit && (
                  <p className="text-xs text-destructive">
                    {errors.dailyTokenLimit.message}
                  </p>
                )}
              </Field>

              <Field>
                <FieldLabel htmlFor="branch-consult">
                  Avg. Consult (mins)
                </FieldLabel>
                <Input
                  id="branch-consult"
                  type="number"
                  min={1}
                  max={120}
                  {...register("avgConsultMins")}
                />
                {errors.avgConsultMins && (
                  <p className="text-xs text-destructive">
                    {errors.avgConsultMins.message}
                  </p>
                )}
              </Field>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2.5">
              <div>
                <p className="text-sm font-medium">Branch Active</p>
                <FieldDescription className="text-xs">
                  Inactive branches are hidden from patients and cannot accept
                  new tokens.
                </FieldDescription>
              </div>
              <Switch
                checked={isActive}
                onCheckedChange={(checked) => setValue("isActive", checked)}
                aria-label="Toggle branch active status"
              />
            </div>
          </FieldGroup>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending
                ? "Saving..."
                : isEditing
                  ? "Save Changes"
                  : "Create Branch"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
