import { createContext, useContext, useState, ReactNode } from "react";
import { cn } from "../utils/cn";
import { Button } from "./Button";

interface TabsContextType {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  variant?: "default" | "underline" | "pills";
}

const TabsContext = createContext<TabsContextType | null>(null);

interface TabsProps {
  children: ReactNode;
  defaultTab?: string;
  variant?: "default" | "underline" | "pills";
  onChange?: (tab: string) => void;
  className?: string;
}

export function Tabs({ children, defaultTab, variant = "default", onChange, className }: TabsProps) {
  const [activeTab, setActiveTab] = useState(defaultTab || "");

  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    onChange?.(tab);
  };

  return (
    <TabsContext.Provider value={{ activeTab, setActiveTab: handleTabChange, variant }}>
      <div className={cn(className)}>{children}</div>
    </TabsContext.Provider>
  );
}

interface TabsListProps {
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
}

export function TabsList({ children, className, ariaLabel = "Tabs" }: TabsListProps) {
  const { variant } = useContext(TabsContext) || {};

  const variants = {
    default: "bg-gray-100 dark:bg-gray-800 p-1 rounded-lg",
    underline: "border-b border-gray-200 dark:border-gray-700 pb-1",
    pills: "gap-1",
  };

  return (
    <div role="tablist" aria-label={ariaLabel} className={cn("flex", variants[variant || "default"], className)}>
      {children}
    </div>
  );
}

interface TabTriggerProps {
  value: string;
  children: ReactNode;
  disabled?: boolean;
  className?: string;
  icon?: ReactNode;
}

export function TabTrigger({ value, children, disabled = false, className, icon }: TabTriggerProps) {
  const { activeTab, setActiveTab, variant } = useContext(TabsContext) || {};
  const isActive = activeTab === value;

  const variants = {
    default: isActive
      ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm"
      : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white",
    underline: isActive
      ? "border-b-2 border-primary-600 text-primary-600 dark:text-primary-400"
      : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200",
    pills: isActive
      ? "bg-primary-600 text-white"
      : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800",
  };

  return (
    <button
      role="tab"
      aria-selected={isActive}
      aria-controls={`panel-${value}`}
      id={`tab-${value}`}
      onClick={() => !disabled && setActiveTab?.(value)}
      disabled={disabled}
      className={cn(
        "flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all duration-200",
        "focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2",
        "disabled:opacity-50 disabled:cursor-not-allowed",
        variants[variant || "default"],
        className
      )}
    >
      {icon && <span className="flex-shrink-0">{icon}</span>}
      {children}
    </button>
  );
}

interface TabPanelProps {
  value: string;
  children: ReactNode;
  className?: string;
}

export function TabPanel({ value, children, className }: TabPanelProps) {
  const { activeTab } = useContext(TabsContext) || {};
  const isActive = activeTab === value;

  if (!isActive) return null;

  return (
    <div
      role="tabpanel"
      id={`panel-${value}`}
      aria-labelledby={`tab-${value}`}
      className={cn("animate-in fade-in duration-200", className)}
    >
      {children}
    </div>
  );
}