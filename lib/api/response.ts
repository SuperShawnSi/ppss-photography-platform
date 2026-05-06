export type ApiSuccess<T> = {
  status: number;
  data: T;
};

export type ApiFailure = {
  status: number;
  error: string;
};

export function ok<T>(data: T, status = 200): ApiSuccess<T> {
  return { status, data };
}

export function fail(status: number, error: string): ApiFailure {
  return { status, error };
}
