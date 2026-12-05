"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangleIcon,
  CalendarPlusIcon,
  CheckCircle2Icon,
  MailIcon,
  PhoneIcon,
  UserIcon,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { VisitTypeBadge } from "@/components/tokens/TokenStatusBadge";
import { toast } from "@/components/ui/toast";
import { ApiClientError } from "@/lib/api-client";
import {
  BLOOD_GROUPS,
  createSelfPatientSchema,
  updateSelfPatientSchema,
} from "@/lib/validations";
import { usePatientMe, useUpdatePatientMe } from "@/hooks/queries";
import { useAppStore } from "@/stores/use-app-store";
import { formatNumber } from "@/lib/i18n";
import type { Gender, PatientMePayload } from "@/hooks/queries/types";

export default function PatientProfilePage() {
  const locale = useAppStore((state) => state.locale);
  const { data: meRes, isLoading, isError, refetch } = usePatientMe();

  const me = meRes?.data;
  const meta = meRes?.meta;

  if (isLoading) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  if (isError || !me) {
    return (
      <div className="mx-auto max-w-2xl">
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle className="text-base text-destructive">
              Could not load your profile
            </CardTitle>
            <CardDescription>
              Please check your connection and try again.
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  const profileCompleted = Boolean(me.profile);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {locale === "bn" ? "আমার প্রোফাইল" : "My Patient Profile"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {profileCompleted
            ? "Keep your demographic details up to date for accurate prescriptions and appointments."
            : "Complete your patient profile once to unlock online token booking and digital health records."}
        </p>
      </div>

      {/* Onboarding Banner */}
      {!profileCompleted && (
        <div className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
          <UserIcon className="mt-0.5 size-5 shrink-0 text-primary" />
          <div className="space-y-1">
            <p className="font-semibold text-foreground">
              Complete your patient profile to book tokens
            </p>
            <p className="text-xs text-muted-foreground">
              After saving your details below, you will receive your unique
              clinic Patient Code (e.g., <span className="font-mono">PT-2026-XXXX</span>)
              and can book chamber tokens immediately.
            </p>
          </div>
        </div>
      )}

      {/* Account Summary Card */}
      <Card>
        <CardContent className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-base font-semibold text-foreground">
                {me.profile?.fullName ?? me.user.name}
              </p>
              {me.profile && (
                <Badge variant="outline" className="font-mono text-xs">
                  {me.profile.patientCode}
                </Badge>
              )}
              {meta?.visitType && <VisitTypeBadge visitType={meta.visitType} />}
            </div>
            <p className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <MailIcon className="size-3.5" />
                {me.user.email}
              </span>
              {(me.profile?.phone ?? me.user.phone) && (
                <span className="inline-flex items-center gap-1">
                  <PhoneIcon className="size-3.5" />
                  {me.profile?.phone ?? me.user.phone}
                </span>
              )}
            </p>
          </div>

          {profileCompleted && meta && (
            <div className="flex items-center gap-3 text-center text-xs">
              <div className="rounded-lg border border-border bg-muted/30 px-3 py-1.5">
                <p className="font-semibold text-foreground">
                  {formatNumber(meta.counts.checkedVisits, locale)}
                </p>
                <p className="text-[10px] text-muted-foreground">Visits</p>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 px-3 py-1.5">
                <p className="font-semibold text-foreground">
                  {formatNumber(meta.counts.totalPrescriptions, locale)}
                </p>
                <p className="text-[10px] text-muted-foreground">Rx</p>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 px-3 py-1.5">
                <p className="font-semibold text-foreground">
                  {formatNumber(meta.counts.totalReports, locale)}
                </p>
                <p className="text-[10px] text-muted-foreground">Reports</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Doctor-entered Chronic Notes (Read-only) */}
      {me.profile?.chronicNotes && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">
              Recorded Allergies &amp; Chronic Conditions
            </p>
            <p className="text-xs text-amber-900">{me.profile.chronicNotes}</p>
          </div>
        </div>
      )}

      {/* Keyed Profile Form */}
      <PatientProfileForm
        key={me.profile ? `${me.profile.id}-${me.profile.updatedAt}` : "new"}
        me={me}
      />
    </div>
  );
}

function PatientProfileForm({ me }: { me: PatientMePayload }) {
  const updateProfile = useUpdatePatientMe();
  const isExisting = Boolean(me.profile);

  const [fullName, setFullName] = useState(
    me.profile?.fullName ?? me.user.name,
  );
  const [phone, setPhone] = useState(me.profile?.phone ?? me.user.phone ?? "");
  const [age, setAge] = useState(
    me.profile ? String(me.profile.age) : "",
  );
  const [gender, setGender] = useState<Gender>(me.profile?.gender ?? "MALE");
  const [bloodGroup, setBloodGroup] = useState(me.profile?.bloodGroup ?? "");
  const [address, setAddress] = useState(me.profile?.address ?? "");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [justCompleted, setJustCompleted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isExisting) {
      const parsed = createSelfPatientSchema.safeParse({
        fullName,
        phone,
        age,
        gender,
        bloodGroup: bloodGroup || null,
        address: address.trim() || null,
      });

      if (!parsed.success) {
        setErrorMsg(
          parsed.error.issues[0]?.message ??
            "Please fill in all required fields.",
        );
        return;
      }

      try {
        const res = await updateProfile.mutateAsync(parsed.data);
        setJustCompleted(true);
        toast.add({
          title: "Profile created!",
          description: `Your Patient Code is ${res.data.patientCode}. You can now book appointments.`,
          type: "success",
        });
      } catch (error) {
        const msg =
          error instanceof ApiClientError
            ? error.message
            : "Could not create your profile.";
        setErrorMsg(msg);
        toast.add({ title: "Setup failed", description: msg, type: "error" });
      }
      return;
    }

    const parsed = updateSelfPatientSchema.safeParse({
      fullName,
      age,
      gender,
      bloodGroup: bloodGroup || null,
      address: address.trim() || null,
    });

    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ?? "Please check your profile fields.",
      );
      return;
    }

    try {
      await updateProfile.mutateAsync(parsed.data);
      toast.add({
        title: "Profile updated",
        description: "Your personal information has been saved.",
        type: "success",
      });
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : "Could not update your profile.";
      setErrorMsg(msg);
      toast.add({ title: "Update failed", description: msg, type: "error" });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          {isExisting ? "Personal Information" : "Patient Onboarding Form"}
        </CardTitle>
        <CardDescription>
          {isExisting
            ? "Update your name, age, gender, blood group, or home address."
            : "All fields marked with * are required to issue your Patient Code."}
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <FieldGroup>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="me-fullname">Full Name *</FieldLabel>
                <Input
                  id="me-fullname"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                  required
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="me-phone">
                  Phone Number {!isExisting && "*"}
                </FieldLabel>
                <Input
                  id="me-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  disabled={isExisting}
                  required={!isExisting}
                />
                {isExisting && (
                  <FieldDescription className="text-xs">
                    Contact the clinic reception desk to change your registered
                    phone number.
                  </FieldDescription>
                )}
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field>
                <FieldLabel htmlFor="me-age">Age *</FieldLabel>
                <Input
                  id="me-age"
                  type="number"
                  min={0}
                  max={130}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="29"
                  required
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="me-gender">Gender *</FieldLabel>
                <select
                  id="me-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value as Gender)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </select>
              </Field>

              <Field>
                <FieldLabel htmlFor="me-blood">Blood Group</FieldLabel>
                <select
                  id="me-blood"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">Not specified</option>
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="me-address">Home Address</FieldLabel>
              <Input
                id="me-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House, Road, Area, City"
              />
            </Field>
          </FieldGroup>

          {errorMsg && <p className="text-xs text-destructive">{errorMsg}</p>}

          {justCompleted && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <CheckCircle2Icon className="size-4" />
                Profile saved! Ready to book your appointment.
              </span>
              <Link
                href="/patient/book"
                className={buttonVariants({ size: "xs", className: "gap-1" })}
              >
                <CalendarPlusIcon className="size-3.5" />
                Book Token Now
              </Link>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="submit" disabled={updateProfile.isPending}>
              {updateProfile.isPending
                ? "Saving..."
                : isExisting
                  ? "Save Profile Changes"
                  : "Complete Profile Setup"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
