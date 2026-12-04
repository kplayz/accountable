import { createBrowserRouter, type RouteObject } from "react-router";
import { Layout } from "@/app/Layout";
import { ContactPage } from "@/pages/ContactPage";
import { ContactsPage } from "@/pages/ContactsPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { DealPage } from "@/pages/DealPage";
import { DealsPage } from "@/pages/DealsPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { OrganizationPage } from "@/pages/OrganizationPage";
import { OrganizationsPage } from "@/pages/OrganizationsPage";
import { PipelinePage } from "@/pages/PipelinePage";

/** The addresses in spec 2.3, each shown beside the sidebar. Exported so tests can mount them. */
export const routes: RouteObject[] = [
  {
    path: "/",
    element: <Layout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: "organizations", element: <OrganizationsPage /> },
      { path: "organizations/:id", element: <OrganizationPage /> },
      { path: "contacts", element: <ContactsPage /> },
      { path: "contacts/:id", element: <ContactPage /> },
      { path: "deals", element: <DealsPage /> },
      { path: "deals/:id", element: <DealPage /> },
      { path: "pipeline", element: <PipelinePage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
