"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { GoogleAuthButton } from "@/components/GoogleAuthButton";

export function LoginForm({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const router = useRouter();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    const form = new FormData(e.currentTarget);
    const email = form.get("email") as string;
    const password = form.get("password") as string;

    setLoading(true);
    try {
      const { data, error } = await authClient.signIn.email({
        email,
        password,
      });

      if (error) {
        const isUnverified = error.code === "EMAIL_NOT_VERIFIED";
        const msg = isUnverified
          ? "Please verify your email first. We sent a fresh verification link to your inbox."
          : (error.message ?? "Invalid email or password");

        setErrorMsg(msg);
        toast.add({
          title: isUnverified ? "Email not verified" : "Login failed",
          description: msg,
          type: isUnverified ? "info" : "error",
        });
        return;
      }

      toast.add({
        title: "Logged in successfully",
        type: "success",
      });

      const userRole = data?.user?.role;
      const isBanned = Boolean(data?.user?.banned);
      const destination = isBanned
        ? "/pending-approval?status=suspended"
        : userRole === "DOCTOR_ADMIN"
          ? "/doctor"
          : userRole === "EMPLOYEE"
            ? "/employee"
            : userRole === "PATIENT"
              ? "/patient"
              : "/dashboard";

      router.replace(destination);
      router.refresh();
    } catch {
      const msg = "Something went wrong. Please try again.";
      setErrorMsg(msg);
      toast.add({
        title: "Login failed",
        description: msg,
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={cn("flex w-full flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader>
          <CardTitle>Login to your account</CardTitle>
          <CardDescription>
            Enter your email below to login to your account
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="m@example.com"
                  required
                />
              </Field>
              <Field>
                <div className="flex items-center">
                  <FieldLabel htmlFor="password">Password</FieldLabel>
                  <Link
                    href="/forgot-password"
                    className="ml-auto inline-block text-sm underline-offset-4 hover:underline"
                  >
                    Forgot your password?
                  </Link>
                </div>
                <Input id="password" name="password" type="password" required />
              </Field>
              <Field>
                {errorMsg && (
                  <p className="text-sm text-destructive">{errorMsg}</p>
                )}
                <Button type="submit" disabled={loading}>
                  {loading ? "Logging in..." : "Login"}
                </Button>
                <GoogleAuthButton
                  mode="signin"
                  disabled={loading}
                  onError={setErrorMsg}
                />
                <FieldDescription className="text-center">
                  Don&apos;t have an account?{" "}
                  <Link href="/signup">Sign up</Link>
                </FieldDescription>
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
