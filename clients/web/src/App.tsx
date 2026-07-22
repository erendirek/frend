import { QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import { createQueryClient } from "./lib/queryClient";
import AuthLayout from "./routes/AuthLayout";
import ChatLayout from "./routes/ChatLayout";
import LoginPage from "./routes/LoginPage";
import MePage from "./routes/MePage";
import ProtectedRoute from "./routes/ProtectedRoute";
import RegisterPage from "./routes/RegisterPage";

function App() {
  const [queryClient] = useState(() => createQueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route
              path="/me"
              element={
                <ProtectedRoute>
                  <MePage />
                </ProtectedRoute>
              }
            />
          </Route>
          <Route
            path="/app/:guildId?/:channelId?"
            element={
              <ProtectedRoute>
                <ChatLayout />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
