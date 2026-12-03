import axios, { type AxiosRequestConfig } from 'axios';

type ErrorPayload = {
  success?: false;
  error?: {
    code?: string;
    message?: string;
  };
};

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const client = axios.create({
  baseURL: '',
  withCredentials: true,
  headers: {
    Accept: 'application/json',
  },
});

function toApiError(error: unknown): ApiError {
  if (axios.isAxiosError(error)) {
    const payload = error.response?.data as ErrorPayload | undefined;
    return new ApiError(
      payload?.error?.message ?? `La requête a échoué (${error.response?.status ?? 'réseau'}).`,
      error.response?.status ?? 0,
      payload?.error?.code,
    );
  }

  return new ApiError(
    error instanceof Error ? error.message : 'Une erreur inattendue est survenue.',
    0,
  );
}

export async function apiRequest<T>(path: string, options: AxiosRequestConfig = {}): Promise<T> {
  try {
    const response = await client.request<{ success: true; data: T }>({
      url: path,
      ...options,
    });

    if (response.status === 204) {
      return undefined as T;
    }

    const payload = response.data;
    if (!payload || payload.success !== true) {
      throw new ApiError('La réponse du serveur est invalide.', response.status);
    }

    return payload.data;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    throw toApiError(error);
  }
}

export async function apiDownload(path: string): Promise<Blob> {
  try {
    const response = await client.get<Blob>(path, { responseType: 'blob' });
    return response.data;
  } catch (error) {
    throw toApiError(error);
  }
}

export { client as apiClient };
