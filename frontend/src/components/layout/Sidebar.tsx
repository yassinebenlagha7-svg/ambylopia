import { ReactNode, useState } from "react";
import { cn } from "../../utils/cn";
import { Button } from "../ui/Button";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface SidebarProps {
  children: ReactNode;
  isOpen?: boolean;
  onClose?: () => void;
  className?: string;
  position?: "left" | "right";
  width?: "sm" | "md" | "lg" | "xl";
}

export function Sidebar({
  children,
  isOpen = true,
  onClose,
  className,
  position = "left",
  width = "md",
}: SidebarProps) {
  const widths = {
    sm: "w-56",
    md: "w-64",
    lg: "w-72",
    xl: "w-80",
  };

  return (
    <>
      {typeof window !== "undefined" && isOpen && onClose && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={cn(
          "fixed lg:static inset-y-0 z-50 bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-700",
          "transform transition-transform duration-300 ease-in-out lg:transform-none",
          "flex flex-col",
          widths[width],
          position === "left"
            ? isOpen
              ? "translate-x-0"
              : "-translate-x-full"
            : isOpen
            ? "translate-x-0"
            : "translate-x-full",
          className
        )}
        aria-label="Sidebar"
      >
        <div className="flex h-full flex-col">{children}</div>
      </aside>
    </>
  );
}

interface SidebarHeaderProps {
  children: ReactNode;
  className?: string;
}

export function SidebarHeader({ children, className }: SidebarHeaderProps) {
  return <div className={cn("flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700", className)}>{children}</div>;
}

interface SidebarContentProps {
  children: ReactNode;
  className?: string;
}

export function SidebarContent({ children, className }: SidebarContentProps) {
  return <div className={cn("flex-1 overflow-y-auto p-4", className)}>{children}</div>;
}

interface SidebarFooterProps {
  children: ReactNode;
  className?: string;
}

export function SidebarFooter({ children, className }: SidebarFooterProps) {
  return <div className={cn("p-4 border-t border-gray-200 dark:border-gray-700", className)}>{children}</div>;
}

interface CollapsibleSidebarProps {
  children: ReactNode;
  isCollapsed: boolean;
  onToggle: () => void;
  className?: string;
  width?: "sm" | "md" | "lg" | "xl";
  collapsedWidth?: string;
}

export function CollapsibleSidebar({
  children,
  isCollapsed,
  onToggle,
  className,
  width = "md",
  collapsedWidth = "w-16",
}: CollapsibleSidebarProps) {
  const widths = {
    sm: "w-56",
    md: "w-64",
    lg: "w-72",
    xl: "w-80",
  };

  return (
    <aside
      className={cn(
        "fixed lg:static inset-y-0 z-50 bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-700",
        "transform transition-transform duration-300 ease-in-out lg:transform-none",
        "flex flex-col transition-all duration-300",
        isCollapsed ? collapsedWidth : widths[width],
        className
      )}
      aria-label="Sidebar"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
          {!isCollapsed && <div className="flex-1" />}
          <Button
            variant="ghost"
            size="sm"
            onClick={onToggle}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
          >
            {isCollapsed ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
          </Button>
        </div>
        <div className={cn("flex-1 overflow-y-auto p-4", isCollapsed && "px-2")}>{children}</div>
      </div>
    </aside>
  );
}