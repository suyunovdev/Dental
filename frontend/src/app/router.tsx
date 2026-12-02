import { Outlet, createBrowserRouter, type RouteObject } from 'react-router';
import AuthLayout from '@/layouts/AuthLayout';
import RootLayout from '@/layouts/RootLayout';
import RequireAuth from '@/auth/RequireAuth';
import FullScreenSpin from '@/components/FullScreenSpin';
import RouteErrorPage from '@/pages/RouteErrorPage';
import type { RouteHandle } from '@/pages/PlaceholderPage';
import { pageRoutes, type PageRoute } from './routes';

const placeholder = () => import('@/pages/PlaceholderPage');

const toRoute = (r: PageRoute): RouteObject => ({
  path: r.path,
  handle: { title: r.title, task: r.task } satisfies RouteHandle,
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
        element: <RequireAuth />,
        children: [
          {
            element: <RootLayout />,
            children: [
              {
                index: true,
                lazy: async () => ({ Component: (await import('@/pages/HomePage')).default }),
              },
              ...protectedPages.map(toRoute),
            ],
          },
        ],
      },
      {
        element: <RootLayout />,
        children: [
          ...publicPages.map(toRoute),
          {
            path: '*',
            lazy: async () => ({ Component: (await import('@/pages/NotFoundPage')).default }),
          },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
