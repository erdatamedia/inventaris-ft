import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { ThemeProvider } from "@/components/theme-provider";
import { Sidebar } from "@/components/sidebar";
import { Topbar } from "@/components/topbar";
import { NotificationProvider } from "@/components/notification-provider";
import { ToastProvider } from "@/components/toast-provider";
import { SidebarProvider } from "@/components/sidebar-provider";
import { PageTransition } from "@/components/page-transition";
import { getCurrentUser } from "@/lib/auth-server";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      {/* Skip link for accessibility */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50
                   focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <ToastProvider>
        <NotificationProvider>
          <SidebarProvider>
            <div className="min-h-dvh flex bg-background text-foreground">
              <Sidebar role={user.role} />
              <div className="flex-1 flex flex-col overflow-hidden min-w-0">
                <Topbar user={user} />
                <main
                  id="main-content"
                  role="main"
                  className="flex-1 p-6 overflow-y-auto"
                >
                  <div className="max-w-screen-2xl mx-auto w-full space-y-6">
                    <PageTransition>{children}</PageTransition>
                  </div>
                </main>
              </div>
            </div>
          </SidebarProvider>
        </NotificationProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
