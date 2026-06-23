import { useState } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { useAuthContext } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Eye, EyeOff, Loader2 } from "lucide-react";

const LOGO_URL = "/manus-storage/LOCSTOCFINAL-LOGOHEX_52710669.png";

export default function Login() {
  const [, setLocation] = useLocation();
  const { refetch } = useAuthContext();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const loginMutation = trpc.auth.login.useMutation({
    onSuccess: () => {
      refetch();
      setLocation("/");
      toast.success("Welcome back!");
    },
    onError: (err) => {
      toast.error(err.message ?? "Invalid username or password");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      toast.error("Please enter your username and password");
      return;
    }
    loginMutation.mutate({ username: username.trim(), password });
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden"
      style={{ background: "linear-gradient(135deg, #DFF6F5 0%, #F8FAFC 45%, #EEF2FF 100%)" }}
    >
      {/* Decorative blobs */}
      <div
        className="absolute -top-32 -left-32 w-96 h-96 rounded-full opacity-30 blur-3xl pointer-events-none"
        style={{ background: "#18B7B5" }}
      />
      <div
        className="absolute -bottom-32 -right-32 w-80 h-80 rounded-full opacity-15 blur-3xl pointer-events-none"
        style={{ background: "#081C43" }}
      />

      <div className="relative w-full max-w-md">
        {/* Card */}
        <div
          className="bg-white p-8 md:p-10"
          style={{ borderRadius: 20, boxShadow: "0 8px 48px rgba(8,28,67,0.13)" }}
        >
          {/* Logo */}
          <div className="flex justify-center mb-7">
            <img
              src={LOGO_URL}
              alt="LOCSTOC"
              style={{ width: 160, height: "auto", objectFit: "contain" }}
            />
          </div>

          {/* Title */}
          <div className="text-center mb-8">
            <h1 className="text-[22px] font-bold text-[#1E293B] mb-1.5">
              Welcome back to Locstoc
            </h1>
            <p className="text-sm text-[#64748B]">
              Sign in to manage inventory and budget
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="username" className="text-sm font-medium text-[#1E293B]">
                Username
              </Label>
              <Input
                id="username"
                type="text"
                placeholder="Enter your username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="h-11 rounded-xl border-[#E2E8F0] text-[#1E293B] placeholder:text-[#94A3B8]"
                style={{ "--tw-ring-color": "#18B7B5" } as React.CSSProperties}
                autoComplete="username"
                disabled={loginMutation.isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-sm font-medium text-[#1E293B]">
                Password
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 rounded-xl border-[#E2E8F0] text-[#1E293B] placeholder:text-[#94A3B8] pr-10"
                  autoComplete="current-password"
                  disabled={loginMutation.isPending}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#64748B] transition-colors"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loginMutation.isPending}
              className="w-full h-11 rounded-xl text-white font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
              style={{ background: "#18B7B5" }}
              onMouseEnter={(e) => { if (!loginMutation.isPending) (e.currentTarget as HTMLButtonElement).style.background = "#0F8F8D"; }}
              onMouseLeave={(e) => { if (!loginMutation.isPending) (e.currentTarget as HTMLButtonElement).style.background = "#18B7B5"; }}
            >
              {loginMutation.isPending ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> Signing in…</>
              ) : "Sign In"}
            </button>
          </form>

          {/* Footer */}
          <p className="text-center text-xs text-[#94A3B8] mt-6">
            Inventory &amp; Budget Management System
          </p>
        </div>
      </div>
    </div>
  );
}
