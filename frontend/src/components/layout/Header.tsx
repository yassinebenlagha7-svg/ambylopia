import { ReactNode } from "react";
import { cn } from "../../utils/cn";
import { Button } from "../ui/Button";
import { Avatar } from "../ui/Badge";
import { Menu, Bell, Moon, Sun, Globe, LogOut, User, Settings, ChevronDown } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../ThemeContext";

interface HeaderProps {
  children?: ReactNode;
  title?: string;
  subtitle?: string;
  leftActions?: ReactNode;
  rightActions?: ReactNode;
  className?: string;
  showMobileMenuButton?: boolean;
  onMobileMenuClick?: () => void;
  user?: {
    name: string;
    role: string;
    avatar?: string;
  } | null;
  onProfileClick?: () => void;
  onSettingsClick?: () => void;
  onLogoutClick?: () => void;
  notifications?: number;
  onNotificationsClick?: () => void;
}

export function Header({
  children,
  title,
  subtitle,
  leftActions,
  rightActions,
  className,
  showMobileMenuButton = false,
  onMobileMenuClick,
  user,
  onProfileClick,
  onSettingsClick,
  onLogoutClick,
  notifications = 0,
  onNotificationsClick,
}: HeaderProps) {
  const { t } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showLangMenu, setShowLangMenu] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const langMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setShowUserMenu(false);
      }
      if (langMenuRef.current && !langMenuRef.current.contains(event.target as Node)) {
        setShowLangMenu(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const languages = [
    { code: "en", name: "English", flag: "🇺🇸" },
    { code: "fr", name: "Français", flag: "🇫🇷" },
    { code: "ar", name: "العربية", flag: "🇸🇦" },
    { code: "tr", name: "Türkçe", flag: "🇹🇷" },
  ];

  return (
    <header className={cn("sticky top-0 z-30 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md border-b border-gray-200 dark:border-gray-700", className)}>
      <div className="flex h-16 items-center justify-between px-4 lg:px-6">
        <div className="flex items-center gap-4">
          {showMobileMenuButton && onMobileMenuClick && (
            <Button variant="ghost" size="sm" onClick={onMobileMenuClick} className="lg:hidden" aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </Button>
          )}
          {leftActions}
          {(title || children) && (
            <div className="flex-1 min-w-0">
              {title && <h1 className="text-lg font-semibold text-gray-900 dark:text-white truncate">{title}</h1>}
              {subtitle && <p className="text-sm text-gray-500 dark:text-gray-400 truncate">{subtitle}</p>}
              {children}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 lg:gap-4">
          {rightActions}

          <div className="relative" ref={langMenuRef}>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowLangMenu(!showLangMenu)}
              aria-label="Select language"
              aria-expanded={showLangMenu}
              aria-haspopup="true"
            >
              <Globe className="h-5 w-5" />
            </Button>
            {showLangMenu && (
              <div className="absolute right-0 mt-2 w-40 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 py-1 z-50 animate-in fade-in-0 zoom-in-95 duration-100">
                {languages.map((lang) => (
                  <button
                    key={lang.code}
                    onClick={() => {
                      i18n.changeLanguage(lang.code);
                      setShowLangMenu(false);
                    }}
                    className="w-full px-4 py-2 text-sm text-left hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2"
                  >
                    <span>{lang.flag}</span>
                    <span>{lang.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <Button variant="ghost" size="sm" onClick={toggleTheme} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}>
            {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </Button>

          {notifications > 0 && onNotificationsClick && (
            <Button variant="ghost" size="sm" onClick={onNotificationsClick} aria-label={`Notifications (${notifications})`} className="relative">
              <Bell className="h-5 w-5" />
              <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-red-500 text-white text-xs flex items-center justify-center">
                {notifications > 9 ? "9+" : notifications}
              </span>
            </Button>
          )}

          {user && (
            <div className="relative" ref={userMenuRef}>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowUserMenu(!showUserMenu)}
                className="flex items-center gap-2 pr-2"
                aria-expanded={showUserMenu}
                aria-haspopup="true"
              >
                <Avatar size="sm" fallback={user.name.charAt(0)} src={user.avatar} />
                <span className="hidden sm:block font-medium text-gray-700 dark:text-gray-300">{user.name}</span>
                <ChevronDown className="h-4 w-4 text-gray-500" />
              </Button>
              {showUserMenu && (
                <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 py-1 z-50 animate-in fade-in-0 zoom-in-95 duration-100">
                  <div className="px-4 py-2 border-b border-gray-200 dark:border-gray-700">
                    <p className="text-sm font-medium text-gray-900 dark:text-white">{user.name}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 capitalize">{user.role}</p>
                  </div>
                  {onProfileClick && (
                    <button onClick={() => { onProfileClick(); setShowUserMenu(false); }} className="w-full px-4 py-2 text-sm text-left hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2">
                      <User className="h-4 w-4" />
                      Profile
                    </button>
                  )}
                  {onSettingsClick && (
                    <button onClick={() => { onSettingsClick(); setShowUserMenu(false); }} className="w-full px-4 py-2 text-sm text-left hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2">
                      <Settings className="h-4 w-4" />
                      Settings
                    </button>
                  )}
                  <hr className="my-1 border-gray-200 dark:border-gray-700" />
                  {onLogoutClick && (
                    <button onClick={() => { onLogoutClick(); setShowUserMenu(false); }} className="w-full px-4 py-2 text-sm text-left hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2 text-red-600 dark:text-red-400">
                      <LogOut className="h-4 w-4" />
                      Sign Out
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

import i18n from "../../i18n";