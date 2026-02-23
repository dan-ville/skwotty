export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public data?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export class BaseClient {
  protected async request<T>(
    url: string,
    options?: RequestInit,
  ): Promise<T> {
    const res = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options?.headers,
      },
    });

    if (!res.ok) {
      let data: unknown;
      try {
        data = await res.json();
      } catch {
        // no json body
      }
      const message =
        (data && typeof data === "object" && "error" in data
          ? (data as { error: string }).error
          : null) ?? `Request failed with status ${res.status}`;
      throw new ApiError(message, res.status, data);
    }

    if (res.status === 204) return undefined as T;
    return res.json() as Promise<T>;
  }

  protected get<T>(url: string): Promise<T> {
    return this.request<T>(url);
  }

  protected post<T>(url: string, body?: unknown): Promise<T> {
    return this.request<T>(url, {
      method: "POST",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  protected put<T>(url: string, body?: unknown): Promise<T> {
    return this.request<T>(url, {
      method: "PUT",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  protected patch<T>(url: string, body?: unknown): Promise<T> {
    return this.request<T>(url, {
      method: "PATCH",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  protected delete<T = void>(url: string): Promise<T> {
    return this.request<T>(url, { method: "DELETE" });
  }
}
