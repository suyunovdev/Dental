import { Flex, Spin } from 'antd';
import { createBrowserRouter, type RouteObject } from 'react-router';
import RootLayout from '@/layouts/RootLayout';
import RouteErrorPage from '@/pages/RouteErrorPage';
import type { RouteHandle } from '@/pages/PlaceholderPage';
import { pageRoutes } from './routes';

const placeholder = () => import('@/pages/PlaceholderPage');

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    errorElement: <RouteErrorPage />,
    hydrateFallbackElement: (
      <Flex justify="center" align="center" style={{ minHeight: '100vh' }}>
        <Spin size="large" />
      </Flex>
    ),
    children: [
      {
        index: true,
        lazy: async () => ({ Component: (await import('@/pages/HomePage')).default }),
      },
      ...pageRoutes.map((r): RouteObject => ({
        path: r.path,
        handle: { title: r.title, task: r.task } satisfies RouteHandle,
        lazy: async () => ({ Component: (await (r.page ?? placeholder)()).default }),
      })),
      {
        path: '*',
        lazy: async () => ({ Component: (await import('@/pages/NotFoundPage')).default }),
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
