import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { components } from './schema';

/** Xizmatlar va narxlar API (api.md 4.5, T-19). Tiplar backend Swagger'idan. */
export type ServiceCategory = components['schemas']['CategoryDto'];
export type ServiceItem = components['schemas']['ServiceItemDto'];
export type CategoryDto = components['schemas']['CreateCategoryDto'] &
  Partial<Pick<components['schemas']['UpdateCategoryDto'], 'isActive'>>;
export type ServiceDto = components['schemas']['CreateServiceDto'] &
  Partial<Pick<components['schemas']['UpdateServiceDto'], 'isActive'>>;

export interface ServiceListParams {
  categoryId?: number;
  search?: string;
  includeInactive?: boolean;
}

const http = {
  categories: async () => (await api.get<ServiceCategory[]>('/catalog/categories')).data,
  createCategory: async (dto: CategoryDto) =>
    (await api.post<ServiceCategory>('/catalog/categories', dto)).data,
  updateCategory: async (id: number, dto: Partial<CategoryDto>) =>
    (await api.patch<ServiceCategory>(`/catalog/categories/${id}`, dto)).data,
  services: async (params: ServiceListParams) =>
    (await api.get<ServiceItem[]>('/catalog/services', { params })).data,
  createService: async (dto: ServiceDto) =>
    (await api.post<ServiceItem>('/catalog/services', dto)).data,
  updateService: async (id: number, dto: Partial<ServiceDto>) =>
    (await api.patch<ServiceItem>(`/catalog/services/${id}`, dto)).data,
};

const catalogApi = http;

export const catalogKeys = {
  all: ['catalog'] as const,
  categories: ['catalog', 'categories'] as const,
  services: (params: ServiceListParams) => ['catalog', 'services', params] as const,
};

export function useCategories() {
  return useQuery({ queryKey: catalogKeys.categories, queryFn: catalogApi.categories });
}

export function useServices(params: ServiceListParams) {
  return useQuery({
    queryKey: catalogKeys.services(params),
    queryFn: () => catalogApi.services(params),
  });
}

function useCatalogMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: catalogKeys.all }),
  });
}

export const useCreateCategory = () =>
  useCatalogMutation((dto: CategoryDto) => catalogApi.createCategory(dto));
export const useUpdateCategory = () =>
  useCatalogMutation(({ id, dto }: { id: number; dto: Partial<CategoryDto> }) =>
    catalogApi.updateCategory(id, dto),
  );
export const useCreateService = () =>
  useCatalogMutation((dto: ServiceDto) => catalogApi.createService(dto));
export const useUpdateService = () =>
  useCatalogMutation(({ id, dto }: { id: number; dto: Partial<ServiceDto> }) =>
    catalogApi.updateService(id, dto),
  );
