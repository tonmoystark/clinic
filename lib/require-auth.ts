import { auth } from "@/lib/auth";
import { headers } from "next/headers";

export async function requireAuth() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    // Return null directly, or throw a Response for the caller to handle
    return null;
  }

  return session;
}
