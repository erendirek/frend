import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";

import AuthLayout from "./AuthLayout";

describe("AuthLayout", () => {
  it("renders the frend heading and the nested route's content", () => {
    render(
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<p>Login page content</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "frend" })).toBeInTheDocument();
    expect(screen.getByText("Login page content")).toBeInTheDocument();
  });
});
