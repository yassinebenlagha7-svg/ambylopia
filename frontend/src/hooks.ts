import { useCallback, useEffect, useState } from "react";
import { api } from "./api";

export type Route =
  | "dashboard"
  | "games"
  | "settings"
  | "profiles"
  | "report"
  | "plans"
  | "privacy"
  | "clinic"
  | "coach"
  | "feedback"
  | "evaluation";

const ROUTES: Route[] = [
  "dashboard",
  "games",
  "settings",
  "profiles",
  "report",
  "plans",
  "privacy",
  "clinic",
  "coach",
  "feedback",
  "evaluation",
];

/** Hash routing (#/games) so pages are linkable and the back button works. */
export function useHashRoute(): [Route, (route: Route) => void] {
  const read = () => {
    const name = window.location.hash.replace(/^#\/?/, "") as Route;
    return ROUTES.includes(name) ? name : "dashboard";
  };
  const [route, setRoute] = useState<Route>(read);
  useEffect(() => {
    const onChange = () => {
      setRoute(read());
      document.getElementById("main")?.focus();
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  const go = useCallback((next: Route) => {
    window.location.hash = `/${next}`;
  }, []);
  return [route, go];
}

export type Theme = "light" | "dark" | "system";

export function useTheme(): [Theme, (theme: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(
    () => (localStorage.getItem("amblyplay-theme") as Theme | null) ?? "system",
  );
  useEffect(() => {
    if (theme === "system") {
      document.documentElement.removeAttribute("data-theme");
      localStorage.removeItem("amblyplay-theme");
    } else {
      document.documentElement.setAttribute("data-theme", theme);
      localStorage.setItem("amblyplay-theme", theme);
    }
  }, [theme]);
  return [theme, setTheme];
}

/** GET a resource with loading/error state; `reload` refetches. Skips when path is null. */
export function useResource<T>(path: string | null) {
  const [version, setVersion] = useState(0);
  const key = path ? `${path}#${version}` : null;
  const [state, setState] = useState<{
    key: string | null;
    data: T | null;
    error: string;
  }>({
    key: null,
    data: null,
    error: "",
  });
  useEffect(() => {
    if (!key || !path) return;
    let live = true;
    api<T>(path)
      .then((data) => live && setState({ key, data, error: "" }))
      .catch(
        (e: Error) => live && setState({ key, data: null, error: e.message }),
      );
    return () => {
      live = false;
    };
  }, [key, path]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const setData = useCallback(
    (data: T) => setState((s) => ({ ...s, data })),
    [],
  );
  const current = path !== null && state.key?.startsWith(`${path}#`);
  return {
    // Keep showing the previous value while a reload of the same path is in flight.
    data: current ? state.data : null,
    error: current ? state.error : "",
    loading: key !== null && state.key !== key,
    reload,
    setData,
  };
}
