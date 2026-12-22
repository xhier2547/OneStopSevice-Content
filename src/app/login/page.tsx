import { isSupabaseServerConfigured } from "@/lib/supabase/server";
import { LoginForm } from "@/components/auth/login-form";

export default function LoginPage() {
  return <LoginForm supabaseConfigured={isSupabaseServerConfigured()} />;
}
