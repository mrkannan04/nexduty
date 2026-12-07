import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  user: null,
  roles: [],        // Array of all user roles: ["ready2work", "give2work"]
  activeRole: null, // Currently active role context
  isAuthenticated: false,
  isLoading: false,
  error: null,
  isInitialized: false,
};

const saveCachedUser = (user) => {
  try {
    if (user) {
      sessionStorage.setItem("nexduty_user_cache", JSON.stringify(user));
    }
  } catch { }
};

const clearSessionStorageAuth = () => {
  try {
    sessionStorage.removeItem("nexduty_token");
    sessionStorage.removeItem("nexduty_refresh_token");
    sessionStorage.removeItem("nexduty_user_cache");
    sessionStorage.removeItem("nexduty_loc_synced");
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k && (k.startsWith("nexduty_wp_cache_") || k.startsWith("nexduty_ep_cache_"))) {
        sessionStorage.removeItem(k);
      }
    }
  } catch { }
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setCredentials: (state, action) => {
      const { user, accessToken, refreshToken } = action.payload;
      if (accessToken) {
        try {
          sessionStorage.setItem("nexduty_token", accessToken);
        } catch { }
      }
      if (refreshToken) {
        try {
          sessionStorage.setItem("nexduty_refresh_token", refreshToken);
        } catch { }
      }
      if (user) {
        state.user = user;
        state.roles = user.roles || (user.role ? [user.role] : []);
        state.activeRole = user.activeRole || user.role || state.roles[0] || null;
        saveCachedUser(user);
      }
      state.isAuthenticated = true;
      state.error = null;
      state.isInitialized = true;
    },
    logoutUser: (state) => {
      clearSessionStorageAuth();
      state.user = null;
      state.roles = [];
      state.activeRole = null;
      state.isAuthenticated = false;
      state.error = null;
      state.isInitialized = true;
    },
    setInitialized: (state) => {
      state.isInitialized = true;
    },
    setLoading: (state, action) => {
      state.isLoading = action.payload;
    },
    setError: (state, action) => {
      state.error = action.payload;
      state.isLoading = false;
    },
    updateUser: (state, action) => {
      state.user = { ...state.user, ...action.payload };
      if (action.payload.roles) state.roles = action.payload.roles;
      if (action.payload.activeRole) state.activeRole = action.payload.activeRole;
      saveCachedUser(state.user);
    },
    // Switch active role in Redux state (after API call)
    setActiveRole: (state, action) => {
      state.activeRole = action.payload;
      if (state.user) {
        state.user.activeRole = action.payload;
        saveCachedUser(state.user);
      }
    },
    // Add a new role to the roles array
    addRole: (state, action) => {
      if (!state.roles.includes(action.payload)) {
        state.roles.push(action.payload);
      }
      if (state.user) {
        state.user.roles = state.roles;
        saveCachedUser(state.user);
      }
    },
  },
});

export const {
  setCredentials,
  logoutUser,
  setLoading,
  setError,
  updateUser,
  setActiveRole,
  addRole,
  setInitialized,
} = authSlice.actions;

export default authSlice.reducer;

// ── Selectors ──────────────────────────────────────
export const selectCurrentUser = (state) => state.auth.user;
export const selectIsAuthenticated = (state) => state.auth.isAuthenticated;
export const selectIsInitialized = (state) => state.auth.isInitialized;
export const selectIsLoading = (state) => state.auth.isLoading;
export const selectAuthError = (state) => state.auth.error;
export const selectActiveRole = (state) => state.auth.activeRole;
export const selectRoles = (state) => state.auth.roles;
export const selectHasDualRole = (state) => state.auth.roles.length >= 2;
export const selectIsWorker = (state) => state.auth.activeRole === "ready2work";
export const selectIsEmployer = (state) => state.auth.activeRole === "give2work";
