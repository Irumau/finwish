import { Route } from "react-router-dom";
import { AccountApp } from "@finwish/account";
import { WishlistPage } from "./features/wishlist/WishlistPage";

export default function App() {
  return (
    <AccountApp app="wishlist">
      <Route path="/" element={<WishlistPage />} />
    </AccountApp>
  );
}
