import { randomBytes } from "node:crypto";

const email = "demo-editor@example.test";
const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) || !key) {
  console.error("Set a loopback Supabase URL and its local service-role key in .env.local.");
  process.exit(1);
}

const password = randomBytes(18).toString("base64url");
try {
  const response = await fetch(new URL("/auth/v1/admin/users", url), {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: "editor" },
      user_metadata: { full_name: "Demo Editor" },
    }),
  });
  if (response.ok) {
    console.log(`Email: ${email}\nTemporary password: ${password}\nChange the password on first login.`);
  } else {
    const { code, error_code } = await response.json();
    if (["email_exists", "user_already_exists"].some((value) => value === code || value === error_code)) {
      console.log(`${email} already exists. Use the admin Team page to reset its password if needed.`);
    } else {
      console.error(`Could not create the demo editor (HTTP ${response.status}). Check local Auth and database migrations.`);
      process.exitCode = 1;
    }
  }
} catch {
  console.error("Could not reach local Supabase Auth. Start your local stack and try again.");
  process.exitCode = 1;
}
