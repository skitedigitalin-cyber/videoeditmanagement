import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Profile = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: "admin" | "editor" | "influencer";
  is_active: boolean;
  must_change_password: boolean;
};

// Loads the logged-in user's profile once per request (React cache dedupes calls from
// layout + page + components), so we never hit the DB twice for the same thing.
export const getProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;

  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone, role, is_active, must_change_password")
    .eq("id", userId)
    .single();
  return data;
});

// Use at the top of a layout/page/action: returns the profile or redirects away.
export async function requireRole(...roles: Profile["role"][]) {
  const profile = await getProfile();
  if (!profile || !profile.is_active) redirect("/login");
  if (profile.must_change_password) redirect("/change-password");
  if (!roles.includes(profile.role)) redirect(homeFor(profile.role));
  return profile;
}

export function homeFor(role: Profile["role"]) {
  return role === "influencer" ? "/dashboard" : "/admin";
}
