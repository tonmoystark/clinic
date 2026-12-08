"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

interface GoogleAuthButtonProps {
  mode?: "signin" | "signup";
  disabled?: boolean;
  onError?: (message: string | null) => void;
  className?: string;
}

export function GoogleAuthButton({
  mode = "signin",
  disabled = false,
  onError,
  className,
}: GoogleAuthButtonProps) {
  const [pending, setPending] = useState(false);

  const label =
    mode === "signup" ? "Sign up with Google" : "Login with Google";

  const handleGoogleSignIn = async () => {
    onError?.(null);
    setPending(true);

    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/dashboard",
        errorCallbackURL: "/login",
      });

      if (error) {
        const msg =
          error.message ??
          "Google authentication is not available right now. Please check your Google OAuth configuration.";
        onError?.(msg);
        toast.add({
          title: "Google sign-in failed",
          description: msg,
          type: "error",
        });
        setPending(false);
      }
    } catch {
      const msg = "Could not connect to Google sign-in. Please try again.";
      onError?.(msg);
      toast.add({
        title: "Google sign-in failed",
        description: msg,
        type: "error",
      });
      setPending(false);
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      disabled={disabled || pending}
      onClick={handleGoogleSignIn}
      className={className}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-4 shrink-0"
      >
        <path
          fill="#4285F4"
          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.08.72-2.45 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.05 21.18 7.21 24 12 24Z"
        />
        <path
          fill="#FBBC05"
          d="M5.03 14.02c-.25-.72-.39-1.49-.39-2.29s.14-1.57.39-2.29V6.3H1.03A11.98 11.98 0 0 0 0 11.73c0 1.94.46 3.77 1.03 5.43l4-3.14Z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.79 0 3.4.62 4.67 1.82l3.5-3.5C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.82 1.03 6.3l4 3.14c.98-2.94 3.73-4.69 6.97-4.69Z"
        />
      </svg>
      <span>{pending ? "Connecting to Google..." : label}</span>
    </Button>
  );
}
