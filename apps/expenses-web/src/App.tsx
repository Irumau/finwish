import { Route } from "react-router-dom";
import { AccountApp } from "@finwish/account";
import { BudgetPage } from "./features/budget/BudgetPage";
import { HomePage } from "./features/dashboard/HomePage";
import { RecordsPage } from "./features/records/RecordsPage";
import { RecurringPage } from "./features/records/RecurringPage";

export default function App() {
  return (
    <AccountApp app="expenses">
      <Route path="/" element={<HomePage />} />
      <Route path="/presupuesto" element={<BudgetPage />} />
      <Route path="/registros" element={<RecordsPage />} />
      <Route path="/registros/repetidos" element={<RecurringPage />} />
    </AccountApp>
  );
}
