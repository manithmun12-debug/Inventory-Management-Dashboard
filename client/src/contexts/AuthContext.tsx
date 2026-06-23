import React, { createContext, useContext, useEffect, useState } from "react";
import { trpc } from "@/lib/trpc";

type AuthUser = {
  id: number;
  username: string;
  name: string | null;
  role: "admin" | "viewer";
};

type AuthContextType = {
  user: AuthUser | null;
  loading: boolean;
  isAdmin: boolean;
  refetch: () => void;
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  isAdmin: false,
  refetch: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { data, isLoading, refetch } = trpc.auth.me.useQuery(undefined, {
    retry: false,
    staleTime: 30_000,
  });

  const user = data ?? null;

  return (
    <AuthContext.Provider
      value={{
        user: user as AuthUser | null,
        loading: isLoading,
        isAdmin: user?.role === "admin",
        refetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthContext() {
  return useContext(AuthContext);
}
