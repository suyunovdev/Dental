# Dental — frontend

React 19 + TypeScript + Vite, Ant Design 6, React Router, TanStack Query, axios, dayjs.
Tuzilma va qoidalar: [arxitektura.md, 5-bo'lim](../docs/arxitektura.md#5-frontend-tuzilmasi-va-sahifalar).

## Ishga tushirish

Node.js 24 kerak (`node -v` → `v24.x`).

```bash
cd frontend
cp .env.example .env.local   # ixtiyoriy, standart qiymatlar shu
npm ci
npm run dev                  # http://localhost:5173
```

`/api` so'rovlari Vite proksi orqali `http://localhost:3000` dagi backendga boradi. Backend boshqa portda bo'lsa:

```bash
API_PROXY_TARGET=http://localhost:3100 npm run dev
```

| Skript              | Nima qiladi                                                                                         |
| ------------------- | --------------------------------------------------------------------------------------------------- |
| `npm run dev`       | lokal server                                                                                        |
| `npm run build`     | `dist/` ga yig'adi (oldin typecheck)                                                                |
| `npm run lint`      | ESLint                                                                                              |
| `npm run typecheck` | TypeScript tekshiruvi                                                                               |
| `npm test`          | Vitest testlari                                                                                     |
| `npm run format`    | Prettier bilan formatlash                                                                           |
| `npm run gen:api`   | backend Swagger'idan `src/api/schema.d.ts` ni yangilaydi (backend 3000 portda ishlab turishi kerak) |

## Sahifa qanday qo'shiladi

1. `src/pages/<modul>/<Nom>Page.tsx` yarating va `export default` qiling.
2. `src/app/routes.ts` dagi `pageRoutes` ro'yxatida o'z yo'lingizni toping (5.1-jadval) va `page` qo'shing:

```ts
{
  path: '/patients',
  title: 'Bemorlar',
  roles: [],
  task: 'T-22',
  page: () => import('@/pages/patients/PatientsPage'),
},
```

`page` bo'lmagan yo'l "tez orada" sahifasini ochadi. Sahifa lazy yuklanadi: foydalanuvchi ochmaguncha uning kodi yuklanmaydi. `router.tsx` ga tegish shart emas.

## Query hook (ma'lumot o'qish)

So'rovlar `src/api/<modul>.ts` da yoziladi. Tiplar `schema.d.ts` dan olinadi, qo'lda yozilmaydi. Namuna: [`src/api/health.ts`](src/api/health.ts).

```ts
import { useQuery } from '@tanstack/react-query';
import { api } from './client';
import type { components } from './schema';

type Patient = components['schemas']['PatientDto'];

export function usePatients(params: { search?: string; page: number }) {
  return useQuery({
    queryKey: ['patients', params],
    queryFn: async () => (await api.get<Patient[]>('/patients', { params })).data,
  });
}
```

`useEffect` ichida `fetch` yozilmaydi. Server ma'lumoti faqat TanStack Query orqali.

## Mutation hook (ma'lumot o'zgartirish)

```ts
import { useMutation, useQueryClient } from '@tanstack/react-query';

export function useCreatePatient() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (dto: CreatePatientDto) => (await api.post<Patient>('/patients', dto)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['patients'] }),
  });
}
```

Mutatsiyadan keyin tegishli kalit `invalidateQueries` qilinadi, ro'yxat o'zi yangilanadi.

## Xato qanday ko'rsatiladi

Backend xatosi `{ statusCode, code, message }` shaklida keladi ([api.md, 2-bo'lim](../docs/api.md#2-xato-formati)). Foydalanuvchiga doim `getErrorMessage()` orqali ko'rsating: u backend `message` ini, server javob bermasa "Server bilan bog'lanib bo'lmadi" matnini qaytaradi.

```tsx
import { App } from 'antd';
import { getErrorMessage } from '@/api/client';

const { message } = App.useApp();
const create = useCreatePatient();

create.mutate(values, {
  onSuccess: () => message.success("Bemor qo'shildi"),
  onError: (error) => message.error(getErrorMessage(error)),
});
```

Sahifadagi 4 holat: yuklanmoqda (`Skeleton`), bo'sh (`EmptyState`), xato (`ErrorState` + "Qayta urinish"), ma'lumot. Kichik namuna: `src/components/HealthBadge.tsx` (chap menyu pastidagi server holati).

## Rollar va menyu

- Yo'l kimga ochiqligi faqat `src/app/routes.ts` dagi `roles` da turadi (5.1-jadval). Menyu (`src/app/menu.ts`) va yo'l himoyasi (`RequireRole`) shundan oladi, ikki joyda takrorlanmaydi.
- Ruxsat yo'q yo'lga URL orqali kirilsa — 403 sahifa.
- Yangi menyu bandi kerak bo'lsa: yo'l `routes.ts` da, ikonka va tartib `menu.ts` dagi `MENU` ro'yxatida.

## Sana va vaqt

`dayjs` ni doim `@/lib/dayjs` dan import qiling: u yerda Toshkent vaqt zonasi va o'zbekcha lokal sozlangan.

```ts
import dayjs from '@/lib/dayjs';

dayjs.tz(appointment.startAt).format('DD.MM.YYYY HH:mm');
```
