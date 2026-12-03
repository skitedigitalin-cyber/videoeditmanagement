import { redirect } from "next/navigation";
import { getProfile, homeFor } from "@/lib/auth";

// "/" just routes people to their own home.
export default async function Home() {
  const profile = await getProfile();
  if (!profile?.is_active) redirect("/login");
  if (profile.must_change_password) redirect("/change-password");
  redirect(homeFor(profile.role));
}
