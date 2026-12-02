"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

export function LogoutButton({
  variant = "destructive",
  children = "Logout",
  ...props
}: React.ComponentProps<typeof Button>) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleLogout = async () => {
    setLoading(true);
    try {
      const { error } = await authClient.signOut();

      if (error) {
        toast.add({
          title: "Logout failed",
          description: error.message ?? "Could not sign out. Please try again.",
          type: "error",
        });
        return;
      }

      toast.add({
        title: "Logged out",
        type: "success",
      });

      router.replace("/login");
      router.refresh();
    } catch {
      toast.add({
        title: "Logout failed",
        description: "Something went wrong. Please try again.",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      type="button"
      variant={variant}
      disabled={loading}
      onClick={handleLogout}
      {...props}
    >
      {loading ? "Logging out..." : children}
    </Button>
  );
}
