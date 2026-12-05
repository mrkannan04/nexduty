import { useEffect } from "react";
import { BrowserRouter } from "react-router";
import { Provider, useSelector } from "react-redux";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { store } from "./redux/store.js";
import AppRoutes from "./routes/AppRoutes.jsx";
import AuthBootstrap from "./components/auth/AuthBootstrap.jsx";
import { selectCurrentUser } from "./redux/slices/authSlice.js";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes
      retry: 1,
    },
  },
});

export default function App() {
  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Toaster richColors position="top-center" expand />
          <AuthBootstrap>
            <AppRoutes />
          </AuthBootstrap>
        </BrowserRouter>
      </QueryClientProvider>
    </Provider>
  );
}