import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import type {
  CategoryDto,
  ServiceCategory,
  ServiceDto,
  ServiceItem,
  ServiceListParams,
} from './catalog';

/** T-19 tayyor bo'lguncha soxta preyskurant. Xatolar backend shaklida (api.md 2-bo'lim). */
const CATEGORIES: ServiceCategory[] = [
  { id: 1, name: 'Terapiya', sortOrder: 1, isActive: true },
  { id: 2, name: 'Jarrohlik', sortOrder: 2, isActive: true },
  { id: 3, name: 'Ortodontiya', sortOrder: 3, isActive: true },
  { id: 4, name: 'Gigiyena', sortOrder: 4, isActive: true },
  { id: 5, name: 'Protezlash', sortOrder: 5, isActive: false },
];

type Raw = Omit<ServiceItem, 'categoryName'>;
const SERVICES: Raw[] = [
  {
    id: 1,
    categoryId: 1,
    code: 'T-01',
    name: "Ko'rik va maslahat",
    price: 50000,
    durationMin: 15,
    isActive: true,
  },
  {
    id: 2,
    categoryId: 1,
    code: 'T-02',
    name: 'Kariesni davolash (plomba)',
    price: 350000,
    durationMin: 45,
    isActive: true,
  },
  {
    id: 3,
    categoryId: 1,
    code: 'T-03',
    name: 'Pulpitni davolash (1 kanal)',
    price: 450000,
    durationMin: 60,
    isActive: true,
  },
  {
    id: 4,
    categoryId: 1,
    code: 'T-04',
    name: 'Vaqtinchalik plomba',
    price: 80000,
    durationMin: 20,
    isActive: true,
  },
  {
    id: 5,
    categoryId: 2,
    code: 'J-01',
    name: "Tish sug'urish (oddiy)",
    price: 200000,
    durationMin: 30,
    isActive: true,
  },
  {
    id: 6,
    categoryId: 2,
    code: 'J-02',
    name: "Aql tishini sug'urish",
    price: 600000,
    durationMin: 60,
    isActive: true,
  },
  {
    id: 7,
    categoryId: 2,
    code: 'J-03',
    name: "Implant qo'yish",
    price: 4500000,
    durationMin: 90,
    isActive: true,
  },
  {
    id: 8,
    categoryId: 3,
    code: 'O-01',
    name: "Breket tizimi (bir jag')",
    price: 6000000,
    durationMin: 120,
    isActive: true,
  },
  {
    id: 9,
    categoryId: 3,
    code: 'O-02',
    name: 'Breketni tuzatish',
    price: 250000,
    durationMin: 30,
    isActive: true,
  },
  {
    id: 10,
    categoryId: 4,
    code: 'G-01',
    name: 'Professional tozalash',
    price: 300000,
    durationMin: 45,
    isActive: true,
  },
  {
    id: 11,
    categoryId: 4,
    code: 'G-02',
    name: 'Oqartirish',
    price: 1200000,
    durationMin: 90,
    isActive: true,
  },
  {
    id: 12,
    categoryId: 4,
    code: null,
    name: 'Ftorlash',
    price: 100000,
    durationMin: 15,
    isActive: false,
  },
  {
    id: 13,
    categoryId: 5,
    code: 'P-01',
    name: 'Metall-keramika toj',
    price: 1500000,
    durationMin: 60,
    isActive: true,
  },
];

let categories = structuredClone(CATEGORIES);
let services = structuredClone(SERVICES);

export function resetMockCatalog() {
  categories = structuredClone(CATEGORIES);
  services = structuredClone(SERVICES);
}

const delay = () => new Promise((r) => setTimeout(r, 200));

function fail(status: number, code: string, message: string): never {
  const response = {
    data: { statusCode: status, code, message },
    status,
    statusText: code,
    headers: {},
    config: { headers: new AxiosHeaders() },
  } as AxiosResponse;
  throw new AxiosError(message, String(status), undefined, undefined, response);
}

const norm = (s: string) => s.trim().toLowerCase();
const withName = (s: Raw): ServiceItem => ({
  ...s,
  categoryName: categories.find((c) => c.id === s.categoryId)?.name ?? '',
});

export async function categoriesList(): Promise<ServiceCategory[]> {
  await delay();
  return [...categories].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
}
export { categoriesList as categories };

export async function createCategory(dto: CategoryDto): Promise<ServiceCategory> {
  await delay();
  if (categories.some((c) => norm(c.name) === norm(dto.name))) {
    fail(409, 'CONFLICT', 'Bunday toifa bor');
  }
  const category: ServiceCategory = {
    id: Math.max(0, ...categories.map((c) => c.id)) + 1,
    name: dto.name.trim(),
    sortOrder: dto.sortOrder ?? Math.max(0, ...categories.map((c) => c.sortOrder)) + 1,
    isActive: dto.isActive ?? true,
  };
  categories = [...categories, category];
  return category;
}

export async function updateCategory(
  id: number,
  dto: Partial<CategoryDto>,
): Promise<ServiceCategory> {
  await delay();
  const current = categories.find((c) => c.id === id) ?? fail(404, 'NOT_FOUND', 'Toifa topilmadi');
  if (dto.name && categories.some((c) => c.id !== id && norm(c.name) === norm(dto.name!))) {
    fail(409, 'CONFLICT', 'Bunday toifa bor');
  }
  const updated = { ...current, ...dto, name: dto.name?.trim() ?? current.name };
  categories = categories.map((c) => (c.id === id ? updated : c));
  return updated;
}

export async function servicesList(params: ServiceListParams): Promise<ServiceItem[]> {
  await delay();
  const q = params.search ? norm(params.search) : '';
  return services
    .filter(
      (s) =>
        (params.categoryId === undefined || s.categoryId === params.categoryId) &&
        // nofaol toifadagi xizmatlar ham nofaol hisoblanadi (T-19 dan shuni kutamiz)
        (params.includeInactive ||
          (s.isActive && categories.find((c) => c.id === s.categoryId)?.isActive !== false)) &&
        (!q || norm(s.name).includes(q) || (s.code ?? '').toLowerCase().includes(q)),
    )
    .map(withName);
}
export { servicesList as services };

function checkService(dto: Partial<ServiceDto>, id?: number) {
  if (dto.price !== undefined && (!Number.isInteger(dto.price) || dto.price < 0)) {
    fail(400, 'VALIDATION_ERROR', "Narx butun va manfiy bo'lmagan son bo'lsin");
  }
  if (dto.durationMin !== undefined && (dto.durationMin < 10 || dto.durationMin > 240)) {
    fail(400, 'VALIDATION_ERROR', "Davomiylik 10–240 daqiqa bo'lsin");
  }
  if (dto.code && services.some((s) => s.id !== id && s.code && norm(s.code) === norm(dto.code!))) {
    fail(409, 'CONFLICT', 'Bu kod band');
  }
}

export async function createService(dto: ServiceDto): Promise<ServiceItem> {
  await delay();
  checkService(dto);
  if (services.some((s) => s.categoryId === dto.categoryId && norm(s.name) === norm(dto.name))) {
    fail(409, 'CONFLICT', 'Bu toifada shunday nomli xizmat bor');
  }
  const item: Raw = {
    id: Math.max(0, ...services.map((s) => s.id)) + 1,
    categoryId: dto.categoryId,
    code: dto.code?.trim() || null,
    name: dto.name.trim(),
    price: dto.price,
    durationMin: dto.durationMin ?? 30,
    isActive: dto.isActive ?? true,
  };
  services = [...services, item];
  return withName(item);
}

export async function updateService(id: number, dto: Partial<ServiceDto>): Promise<ServiceItem> {
  await delay();
  const current = services.find((s) => s.id === id) ?? fail(404, 'NOT_FOUND', 'Xizmat topilmadi');
  checkService(dto, id);
  const next = {
    ...current,
    ...dto,
    code: dto.code === undefined ? current.code : dto.code?.trim() || null,
  };
  if (
    services.some(
      (s) => s.id !== id && s.categoryId === next.categoryId && norm(s.name) === norm(next.name),
    )
  ) {
    fail(409, 'CONFLICT', 'Bu toifada shunday nomli xizmat bor');
  }
  services = services.map((s) => (s.id === id ? next : s));
  return withName(next);
}
