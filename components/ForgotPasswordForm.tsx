"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftIcon,
  CheckCircle2Icon,
  KeyRoundIcon,
  MailIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { authClient } from "@/lib/auth-client";
import { Button, buttonVariants } from "@/components/ui/button";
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
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { toast } from "@/components/ui/toast";

type ResetStep = "email" | "otp" | "password" | "done";

const RESEND_COOLDOWN_SECONDS = 60;

export function ForgotPasswordForm({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const [step, setStep] = useState<ResetStep>("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const handleRequestOtp = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setErrorMsg("Please enter your email address.");
      return;
    }

    setLoading(true);
    try {
      const { error } = await authClient.emailOtp.requestPasswordReset({
        email: normalizedEmail,
      });

      if (error) {
        const msg = error.message ?? "Could not send verification code.";
        setErrorMsg(msg);
        toast.add({
          title: "Request failed",
          description: msg,
          type: "error",
        });
        return;
      }

      setEmail(normalizedEmail);
      setOtp("");
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setStep("otp");
      toast.add({
        title: "Verification code sent",
        description: `If an account exists for ${normalizedEmail}, a 6-digit code has been sent to Gmail.`,
        type: "success",
      });
    } catch {
      const msg = "Something went wrong. Please try again.";
      setErrorMsg(msg);
      toast.add({
        title: "Request failed",
        description: msg,
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || loading) return;
    setErrorMsg(null);
    setLoading(true);

    try {
      const { error } = await authClient.emailOtp.requestPasswordReset({
        email,
      });

      if (error) {
        const msg = error.message ?? "Could not resend verification code.";
        setErrorMsg(msg);
        toast.add({
          title: "Resend failed",
          description: msg,
          type: "error",
        });
        return;
      }

      setOtp("");
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      toast.add({
        title: "New code sent",
        description: "Check your Gmail inbox for the fresh 6-digit code.",
        type: "success",
      });
    } catch {
      const msg = "Could not resend code. Please try again.";
      setErrorMsg(msg);
      toast.add({
        title: "Resend failed",
        description: msg,
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    if (otp.trim().length !== 6) {
      setErrorMsg("Please enter the complete 6-digit verification code.");
      return;
    }

    setLoading(true);
    try {
      const { error } = await authClient.emailOtp.checkVerificationOtp({
        email,
        otp: otp.trim(),
        type: "forget-password",
      });

      if (error) {
        const msg =
          error.code === "OTP_EXPIRED"
            ? "This verification code has expired. Please request a new code."
            : error.code === "TOO_MANY_ATTEMPTS"
              ? "Too many incorrect attempts. Please request a new code."
              : (error.message ?? "Invalid verification code. Please check and try again.");
        setErrorMsg(msg);
        toast.add({
          title: "Verification failed",
          description: msg,
          type: "error",
        });
        return;
      }

      setStep("password");
      toast.add({
        title: "Code verified",
        description: "You can now set your new password.",
        type: "success",
      });
    } catch {
      const msg = "Something went wrong while verifying the code.";
      setErrorMsg(msg);
      toast.add({
        title: "Verification failed",
        description: msg,
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    if (password.length < 8) {
      setErrorMsg("New password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const { error } = await authClient.emailOtp.resetPassword({
        email,
        otp: otp.trim(),
        password,
      });

      if (error) {
        const isExpired =
          error.code === "OTP_EXPIRED" || error.code === "INVALID_OTP";
        const msg = isExpired
          ? "Your verification code has expired or is invalid. Please request a new code."
          : (error.message ?? "Could not reset password. Please try again.");
        setErrorMsg(msg);
        toast.add({
          title: "Reset failed",
          description: msg,
          type: "error",
        });
        if (isExpired) {
          setStep("otp");
        }
        return;
      }

      setStep("done");
      toast.add({
        title: "Password updated",
        description: "You can now sign in with your new password.",
        type: "success",
      });
    } catch {
      const msg = "Something went wrong. Please try again.";
      setErrorMsg(msg);
      toast.add({
        title: "Reset failed",
        description: msg,
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  if (step === "done") {
    return (
      <div className={cn("flex w-full flex-col gap-6", className)} {...props}>
        <Card>
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <CheckCircle2Icon className="size-6" />
            </div>
            <CardTitle className="text-xl">Password Reset Successful</CardTitle>
            <CardDescription>
              Your Shuvo Clinic password has been updated. You can now log in
              with your new password.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/login"
              className={buttonVariants({ className: "w-full" })}
            >
              Sign in to your account
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className={cn("flex w-full flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader>
          <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-primary uppercase tracking-wider">
            {step === "email" && (
              <>
                <MailIcon className="size-3.5" />
                <span>Step 1 of 3 · Account Recovery</span>
              </>
            )}
            {step === "otp" && (
              <>
                <ShieldCheckIcon className="size-3.5" />
                <span>Step 2 of 3 · Verify Code</span>
              </>
            )}
            {step === "password" && (
              <>
                <KeyRoundIcon className="size-3.5" />
                <span>Step 3 of 3 · New Password</span>
              </>
            )}
          </div>
          <CardTitle>
            {step === "email" && "Forgot your password?"}
            {step === "otp" && "Enter verification code"}
            {step === "password" && "Set a new password"}
          </CardTitle>
          <CardDescription>
            {step === "email" &&
              "Enter the email address linked to your account and we'll send a 6-digit verification code to your Gmail."}
            {step === "otp" && (
              <>
                Enter the 6-digit verification code sent to{" "}
                <span className="font-medium text-foreground">{email}</span>.
              </>
            )}
            {step === "password" &&
              "Choose a strong password of at least 8 characters for your Shuvo Clinic account."}
          </CardDescription>
        </CardHeader>

        <CardContent>
          {/* Step 1: Email */}
          {step === "email" && (
            <form onSubmit={handleRequestOtp}>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="reset-email">Email Address</FieldLabel>
                  <Input
                    id="reset-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="name@gmail.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={loading}
                    required
                  />
                </Field>

                <Field>
                  {errorMsg && (
                    <p className="text-sm text-destructive">{errorMsg}</p>
                  )}
                  <Button type="submit" disabled={loading}>
                    {loading ? "Sending code..." : "Send Verification Code"}
                  </Button>
                  <FieldDescription className="text-center">
                    Remember your password?{" "}
                    <Link href="/login">Back to Sign in</Link>
                  </FieldDescription>
                </Field>
              </FieldGroup>
            </form>
          )}

          {/* Step 2: 6-Digit OTP Verification */}
          {step === "otp" && (
            <form onSubmit={handleVerifyOtp}>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="reset-otp">
                    6-Digit Verification Code
                  </FieldLabel>
                  <div className="flex justify-center py-2">
                    <InputOTP
                      id="reset-otp"
                      maxLength={6}
                      value={otp}
                      onChange={(value) => {
                        setOtp(value.replace(/\D/g, ""));
                        setErrorMsg(null);
                      }}
                      disabled={loading}
                    >
                      <InputOTPGroup>
                        <InputOTPSlot
                          index={0}
                          className="size-11 font-mono text-base font-semibold"
                        />
                        <InputOTPSlot
                          index={1}
                          className="size-11 font-mono text-base font-semibold"
                        />
                        <InputOTPSlot
                          index={2}
                          className="size-11 font-mono text-base font-semibold"
                        />
                      </InputOTPGroup>
                      <InputOTPSeparator />
                      <InputOTPGroup>
                        <InputOTPSlot
                          index={3}
                          className="size-11 font-mono text-base font-semibold"
                        />
                        <InputOTPSlot
                          index={4}
                          className="size-11 font-mono text-base font-semibold"
                        />
                        <InputOTPSlot
                          index={5}
                          className="size-11 font-mono text-base font-semibold"
                        />
                      </InputOTPGroup>
                    </InputOTP>
                  </div>
                  <FieldDescription className="text-center">
                    Check your inbox (and spam folder). The code expires in 10
                    minutes.
                  </FieldDescription>
                </Field>

                <Field>
                  {errorMsg && (
                    <p className="text-sm text-destructive">{errorMsg}</p>
                  )}
                  <Button
                    type="submit"
                    disabled={loading || otp.length !== 6}
                  >
                    {loading ? "Verifying..." : "Verify Code"}
                  </Button>

                  <div className="flex items-center justify-between pt-1 text-xs">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        setErrorMsg(null);
                        setStep("email");
                      }}
                      className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                    >
                      <ArrowLeftIcon className="size-3.5" />
                      <span>Change email</span>
                    </button>

                    <button
                      type="button"
                      disabled={loading || resendCooldown > 0}
                      onClick={handleResendOtp}
                      className="font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {resendCooldown > 0
                        ? `Resend in ${resendCooldown}s`
                        : "Resend code"}
                    </button>
                  </div>
                </Field>
              </FieldGroup>
            </form>
          )}

          {/* Step 3: Set New Password */}
          {step === "password" && (
            <form onSubmit={handleResetPassword}>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="new-password">New Password</FieldLabel>
                  <Input
                    id="new-password"
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={loading}
                    minLength={8}
                    required
                  />
                  <FieldDescription>
                    Must be at least 8 characters long.
                  </FieldDescription>
                </Field>

                <Field>
                  <FieldLabel htmlFor="confirm-new-password">
                    Confirm New Password
                  </FieldLabel>
                  <Input
                    id="confirm-new-password"
                    name="confirm-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={loading}
                    minLength={8}
                    required
                  />
                </Field>

                <Field>
                  {errorMsg && (
                    <p className="text-sm text-destructive">{errorMsg}</p>
                  )}
                  <Button type="submit" disabled={loading}>
                    {loading ? "Updating password..." : "Reset Password"}
                  </Button>
                  <FieldDescription className="text-center">
                    <Link href="/login">Cancel and return to Sign in</Link>
                  </FieldDescription>
                </Field>
              </FieldGroup>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
