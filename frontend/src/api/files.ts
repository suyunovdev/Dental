import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { components } from './schema';

/** Bemor fayllari (api.md 4.10, T-40) */
export type PatientFile = components['schemas']['PatientFileDto'];
export type FileKind = PatientFile['kind'];

export const MAX_UPLOAD_MB = 15;
export const ACCEPTED_FILES = '.jpg,.jpeg,.png,.webp,.pdf';
export const fileKeys = { patient: (patientId: number) => ['files', patientId] as const };

export function usePatientFiles(patientId: number, enabled = true) {
  return useQuery({
    queryKey: fileKeys.patient(patientId),
    queryFn: async () => (await api.get<PatientFile[]>(`/patients/${patientId}/files`)).data,
    enabled: enabled && patientId > 0,
  });
}

/** axios orqali — token sarlavhasi qo'shiladi; progress foizda */
export function useUploadFile(patientId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      file,
      kind,
      note,
      onProgress,
    }: {
      file: File;
      kind: FileKind;
      note?: string;
      onProgress?: (percent: number) => void;
    }) => {
      const form = new FormData();
      form.append('file', file);
      form.append('kind', kind);
      if (note?.trim()) form.append('note', note.trim());
      return (
        await api.post<PatientFile>(`/patients/${patientId}/files`, form, {
          onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)),
        })
      ).data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: fileKeys.patient(patientId) }),
  });
}

export function useDeleteFile(patientId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/files/${id}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: fileKeys.patient(patientId) }),
  });
}

/** Faylni blob sifatida (token bilan) olib beradi */
export async function fetchFileBlob(fileId: number): Promise<Blob> {
  return (await api.get<Blob>(`/files/${fileId}/content`, { responseType: 'blob' })).data;
}

/**
 * `<img src="/api/files/1/content">` ishlamaydi — brauzer Authorization qo'shmaydi.
 * Shuning uchun blob → object URL; komponent yopilganda revoke qilinadi (T-42, 4-band).
 */
export function useAuthorizedBlobUrl(fileId: number | null) {
  const [state, setState] = useState<{ id: number | null; url: string | null; error: boolean }>({
    id: null,
    url: null,
    error: false,
  });
  useEffect(() => {
    if (fileId === null) return;
    let url: string | null = null;
    let cancelled = false;
    fetchFileBlob(fileId)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setState({ id: fileId, url, error: false });
      })
      .catch(() => !cancelled && setState({ id: fileId, url: null, error: true }));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [fileId]);
  const current = state.id === fileId;
  return {
    url: current ? state.url : null,
    error: current && state.error,
    loading: fileId !== null && !current,
  };
}
