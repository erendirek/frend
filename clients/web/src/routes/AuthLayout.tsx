import { Link, Outlet } from "react-router-dom";

// Shared shell for the unauthenticated/account screens (login, register,
// profile). The chat UI (ChatLayout) is deliberately not nested under this —
// it renders its own full-screen header, so wrapping it here would produce a
// double header.
export default function AuthLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-surface-app text-text-primary">
      <header className="border-b border-border-subtle px-4 py-3">
        <h1 className="text-lg font-semibold tracking-tight">
          <Link to="/">frend</Link>
        </h1>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
