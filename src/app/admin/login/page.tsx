import { isSupabaseServerConfigured } from "@/lib/supabase/server";
import { LoginForm } from "@/modules/admin/components/LoginForm";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const configured = isSupabaseServerConfigured();

  return (
    <LoginForm
      supabaseConfigured={configured}
      nextPath={params.next && params.next.startsWith("/admin") ? params.next : "/admin"}
    />
  );
}
