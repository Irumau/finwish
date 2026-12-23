import { Route } from "react-router-dom";
import { AccountApp } from "@finwish/account";
import { HomePage } from "./features/dashboard/HomePage";

export default function App() {
  return (
    <AccountApp app="expenses">
      <Route path="/" element={<HomePage />} />
    </AccountApp>
  );
}
