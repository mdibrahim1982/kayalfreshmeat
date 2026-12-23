import React, { Suspense, useState, useEffect, useRef } from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./styles.css";
import { LangProvider } from "./i18n.jsx";
import { trackPageView } from "./analytics.js";

// Admin dashboard lives at  <site>/#admin  (loaded only when needed, so the shop stays light)
const AdminAnalytics = React.lazy(() => import("./AdminAnalytics.jsx"));
// Delivery planner (admin): <site>/#delivery
const DeliveryPlanner = React.lazy(() => import("./DeliveryPlanner.jsx"));
const isDeliveryRoute = () => /^#\/?delivery/i.test(window.location.hash);
const Policies = React.lazy(() => import("./Policies.jsx"));
const isPolicyRoute = () => /^#policy/i.test(window.location.hash);
const PayPage = React.lazy(() => import("./PayPage.jsx"));
const isPayRoute = () => /^#pay=/i.test(window.location.hash);
const isAdminRoute = () => /^#\/?admin/i.test(window.location.hash);

// One page view per page load (admin visits are not counted)
if (!isAdminRoute() && !isDeliveryRoute() && !isPayRoute()) trackPageView();

function Root() {
  const [admin, setAdmin] = useState(isAdminRoute());
  const [delivery, setDelivery] = useState(isDeliveryRoute());
  const [policy, setPolicy] = useState(isPolicyRoute());
  const [pay, setPay] = useState(isPayRoute());
  const [shopSeen, setShopSeen] = useState(!isPolicyRoute());   // the shop is mounted once it has been visible
  const savedY = useRef(0);
  useEffect(() => {
    const onHash = () => {
      const toPolicy = isPolicyRoute();
      // remember where the customer was in the shop so they come back to the same spot
      if (toPolicy && !policyRef.current) savedY.current = window.scrollY;
      policyRef.current = toPolicy;
      setAdmin(isAdminRoute()); setDelivery(isDeliveryRoute()); setPolicy(toPolicy); setPay(isPayRoute());
      if (!toPolicy) setShopSeen(true);
    };
    const policyRef = { current: isPolicyRoute() };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  // coming back from a policy page: scroll the shop back to where it was
  useEffect(() => { if (!policy && shopSeen && savedY.current) { const y = savedY.current; savedY.current = 0; requestAnimationFrame(() => window.scrollTo(0, y)); } }, [policy, shopSeen]);
  if (pay) return <Suspense fallback={null}><PayPage /></Suspense>;
  if (delivery) return <Suspense fallback={null}><DeliveryPlanner /></Suspense>;
  if (admin) return <Suspense fallback={null}><AdminAnalytics /></Suspense>;
  // The shop stays mounted (just hidden) while a policy page is open, so the cart and the form are not lost.
  return (
    <LangProvider>
      {shopSeen && <div style={policy ? { display: "none" } : undefined}><App /></div>}
      {policy && <Suspense fallback={null}><Policies /></Suspense>}
    </LangProvider>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);
