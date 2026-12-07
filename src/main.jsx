import React, { Suspense, useState, useEffect } from "react";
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
const isAdminRoute = () => /^#\/?admin/i.test(window.location.hash);

// One page view per page load (admin visits are not counted)
if (!isAdminRoute() && !isDeliveryRoute()) trackPageView();

function Root() {
  const [admin, setAdmin] = useState(isAdminRoute());
  const [delivery, setDelivery] = useState(isDeliveryRoute());
  useEffect(() => {
    const onHash = () => { setAdmin(isAdminRoute()); setDelivery(isDeliveryRoute()); };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  if (delivery) return <Suspense fallback={null}><DeliveryPlanner /></Suspense>;
  return admin ? <Suspense fallback={null}><AdminAnalytics /></Suspense> : <LangProvider><App /></LangProvider>;
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);
