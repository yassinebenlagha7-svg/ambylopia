import { ReactNode, useState } from "react";
import { cn } from "../../utils/cn";
import { Sidebar, SidebarHeader, SidebarContent, SidebarFooter } from "./Sidebar";
import { Header } from "./Header";
import { Button } from "../ui/Button";
import { Menu, X } from "lucide-react";

interface LayoutProps {
  children: ReactNode;
  sidebar?: ReactNode;
  sidebarHeader?: ReactNode;
  sidebarFooter?: ReactNode;
  header?: ReactNode;
  headerProps?: {
    title?: string;
    subtitle?: string;
    user?: { name: string; role: string; avatar?: string } | null;
    onProfileClick?: () => void;
    onSettingsClick?: () => void;
    onLogoutClick?: () => void;
    notifications?: number;
    onNotificationsClick?: () => void;
  };
  className?: string;
}

export function Layout({
  children,
  sidebar,
  sidebarHeader,
  sidebarFooter,
  header,
  headerProps,
  className,
}: LayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className={cn("min-h-screen bg-gray-50 dark:bg-gray-950", className)}>
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)}>
        <SidebarHeader>
          {sidebarHeader || (
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-lg">A</span>
              </div>
              <span className="font-semibold text-gray-900 dark:text-white">AmblyPlay</span>
            </div>
          )}
        </SidebarHeader>
        <SidebarContent>{sidebar}</SidebarContent>
        {sidebarFooter && <SidebarFooter>{sidebarFooter}</SidebarFooter>}
      </Sidebar>

      <div className="lg:pl-64 flex flex-col min-h-screen">
        <Header
          showMobileMenuButton
          onMobileMenuClick={() => setSidebarOpen(true)}
          {...headerProps}
        >
          {header}
        </Header>

        <main className="flex-1 p-4 lg:p-6 lg:pl-8 lg:pr-8">
          {children}
        </main>
      </div>
    </div>
  );
}

interface PageLayoutProps {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
}

export function PageLayout({ children, title, subtitle, actions, className }: PageLayoutProps) {
  return (
    <div className={cn(className)}>
      {(title || subtitle || actions) && (
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            {title && <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{title}</h1>}
            {subtitle && <p className="mt-1 text-gray-500 dark:text-gray-400">{subtitle}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      <div>{children}</div>
    </div>
  );
}

interface SectionProps {
  children: ReactNode;
  title?: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function Section({ children, title, description, action, className }: SectionProps) {
  return (
    <section className={cn("space-y-4", className)}>
      {(title || description || action) && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            {title && <h2 className="text-lg font-semibold text-gray-900 dark:text-white">{title}</h2>}
            {description && <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{description}</p>}
          </div>
          {action && <div className="flex items-center gap-2">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

interface GridProps {
  children: ReactNode;
  columns?: 1 | 2 | 3 | 4 | 5 | 6;
  gap?: "none" | "sm" | "md" | "lg" | "xl";
  className?: string;
}

export function Grid({ children, columns = 3, gap = "md", className }: GridProps ) {
  const columnClasses = {
    1: "grid-cols-1",
    2: "grid-cols-1 sm:grid-cols-2",
    3: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
    4: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",
    5: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5",
    6: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6",
  };

  const gapClasses = {
    none: "gap-0",
    sm: "gap-3",
    md: "gap-4",
    lg: "gap-6",
    xl: "gap-8",
  };

  return (
    <div className={cn("grid", columnClasses[columns], gapClasses[gap], className)}>
      {children}
    </div>
  );
}