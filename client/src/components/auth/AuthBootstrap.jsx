import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { getMe } from "../../api/auth.js";
import { setCredentials, logoutUser, selectIsInitialized } from "../../redux/slices/authSlice.js";

export default function AuthBootstrap({ children }) {
  const dispatch = useDispatch();
  const isInitialized = useSelector(selectIsInitialized);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const restoreSession = async () => {
      let hydratedFromCache = false;
      try {
        let hasTabToken = false;
        let cachedUser = null;
        try {
          hasTabToken = Boolean(
            sessionStorage.getItem("nexduty_token") ||
              sessionStorage.getItem("nexduty_refresh_token")
          );
          const rawCached = sessionStorage.getItem("nexduty_user_cache");
          if (rawCached) cachedUser = JSON.parse(rawCached);
        } catch {}

        if (!hasTabToken) {
          if (isMounted) dispatch(logoutUser());
          return;
        }

        // Hydrate UI immediately on refresh using cached session user while validating in background
        if (cachedUser && (cachedUser._id || cachedUser.id) && isMounted) {
          dispatch(setCredentials({ user: cachedUser }));
          hydratedFromCache = true;
          setIsLoading(false);
        }

        const response = await getMe();
        if (!isMounted) return;

        const user = response?.data?.data?.user;
        if (user) {
          dispatch(setCredentials({ user }));
          if (typeof user.prefersDarkMode === "boolean") {
            try {
              localStorage.setItem("nexduty_dark_mode", user.prefersDarkMode ? "1" : "0");
              document.documentElement.classList.toggle("dark", user.prefersDarkMode);
            } catch {}
          }
        } else {
          dispatch(logoutUser());
        }
      } catch {
        if (isMounted && !hydratedFromCache) {
          dispatch(logoutUser());
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    if (!isInitialized) {
      restoreSession();
    } else {
      setIsLoading(false);
    }

    return () => {
      isMounted = false;
    };
  }, [dispatch, isInitialized]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />
          <p className="text-sm text-slate-600">Restoring your session…</p>
        </div>
      </div>
    );
  }

  return children;
}
