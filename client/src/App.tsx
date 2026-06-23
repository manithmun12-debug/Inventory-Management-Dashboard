import React from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch, useLocation } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { AuthProvider, useAuthContext } from "./contexts/AuthContext";
import { Loader2 } from "lucide-react";

// Pages
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Products from "./pages/Products";
import InTransactions from "./pages/InTransactions";
import OutTransactions from "./pages/OutTransactions";
import StockAdjustments from "./pages/StockAdjustments";
import RecordTracker from "./pages/RecordTracker";
import BudgetPlanning from "./pages/BudgetPlanning";
import BudgetReports from "./pages/BudgetReports";
import Retailers from "./pages/Retailers";
import RetailerScheduling from "./pages/RetailerScheduling";
import UserManagement from "./pages/UserManagement";
import ManufacturingOrders from "./pages/ManufacturingOrders";
import ScheduleRequests from "./pages/ScheduleRequests";

// Layout
import AppLayout from "./components/AppLayout";

function Router() {
  const { user, loading } = useAuthContext();
  const [location, setLocation] = useLocation();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Redirect to login if not authenticated (except already on /login)
  if (!user && location !== "/login") {
    setLocation("/login");
    return null;
  }

  // Redirect to dashboard if authenticated and on /login
  if (user && location === "/login") {
    setLocation("/");
    return null;
  }

  if (!user) {
    return (
      <Switch>
        <Route path="/login" component={Login} />
        <Route component={Login} />
      </Switch>
    );
  }

  const isAdmin = user.role === "admin";

  function Wrap({ C }: { C: React.ComponentType }) {
    return <ErrorBoundary><C /></ErrorBoundary>;
  }
  return (
    <AppLayout>
      <Switch>
        <Route path="/"><Wrap C={Dashboard} /></Route>
        <Route path="/products"><Wrap C={Products} /></Route>
        <Route path="/in-transactions"><Wrap C={InTransactions} /></Route>
        <Route path="/out-transactions"><Wrap C={OutTransactions} /></Route>
        <Route path="/stock-adjustments"><Wrap C={StockAdjustments} /></Route>
        {isAdmin && <Route path="/record-tracker"><Wrap C={RecordTracker} /></Route>}
        {isAdmin && <Route path="/budget-planning"><Wrap C={BudgetPlanning} /></Route>}
        {isAdmin && <Route path="/budget-reports"><Wrap C={BudgetReports} /></Route>}
        <Route path="/retailers"><Wrap C={Retailers} /></Route>
        <Route path="/retailer-scheduling"><Wrap C={RetailerScheduling} /></Route>
        <Route path="/manufacturing-orders"><Wrap C={ManufacturingOrders} /></Route>
        <Route path="/schedule-requests"><Wrap C={ScheduleRequests} /></Route>
        {isAdmin && <Route path="/users"><Wrap C={UserManagement} /></Route>}
        <Route path="/404"><Wrap C={NotFound} /></Route>
        <Route><Wrap C={NotFound} /></Route>
      </Switch>
    </AppLayout>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light" switchable>
        <TooltipProvider>
          <Toaster />
          <AuthProvider>
            <Router />
          </AuthProvider>
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
