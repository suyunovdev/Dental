import { Outlet, createBrowserRouter, type RouteObject } from 'react-router';
import AuthLayout from '@/layouts/AuthLayout';
import BlankLayout from '@/layouts/BlankLayout';
import MainLayout from '@/layouts/MainLayout';
import RequireAuth from '@/auth/RequireAuth';
import RequireRole from '@/auth/RequireRole';
import RoleHome from '@/auth/RoleHome';
import FullScreenSpin from '@/components/FullScreenSpin';
import RouteErrorPage from '@/pages/RouteErrorPage';
import type { RouteHandle } from '@/pages/PlaceholderPage';
import { pageRoutes, type PageRoute } from './routes';

const placeholder = () => import('@/pages/PlaceholderPage');

const toRoute = (r: PageRoute): RouteObject => ({
  path: r.path,
  handle: { title: r.title, task: r.task, roles: r.roles } satisfies RouteHandle,
  lazy: async () => ({ Component: (await (r.page ?? placeholder)()).default }),
});

/** Kirish va parol sahifalari menyusiz AuthLayout ichida ochiladi. */
const AUTH_LAYOUT_PATHS = ['/login', '/change-password'];
const authPages = pageRoutes.filter((r) => AUTH_LAYOUT_PATHS.includes(r.path));
const publicPages = pageRoutes.filter(
  (r) => r.roles === null && !AUTH_LAYOUT_PATHS.includes(r.path),
);
const protectedPages = pageRoutes.filter(
  (r) => r.roles !== null && !AUTH_LAYOUT_PATHS.includes(r.path),
);

export const routes: RouteObject[] = [
  {
    element: <Outlet />,
    errorElement: <RouteErrorPage />,
    hydrateFallbackElement: <FullScreenSpin />,
    children: [
      {
        element: <AuthLayout />,
        children: authPages.map((r) =>
          // /change-password faqat kirgan xodimga ochiq
          r.roles === null ? toRoute(r) : { element: <RequireAuth />, children: [toRoute(r)] },
        ),
      },
      {
        element: <BlankLayout />,
        children: publicPages.map(toRoute),
      },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <MainLayout />,
            children: [
              { index: true, element: <RoleHome /> },
              { element: <RequireRole />, children: protectedPages.map(toRoute) },
              {
                path: '*',
                handle: { title: 'Sahifa topilmadi', task: '', roles: [] } satisfies RouteHandle,
                lazy: async () => ({ Component: (await import('@/pages/NotFoundPage')).default }),
              },
            ],
          },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
