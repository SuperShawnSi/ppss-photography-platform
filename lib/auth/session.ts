export type AppSession = {
  user: {
    id: string;
  };
};

export function ensureAuthenticated<T extends AppSession | null>(session: T): Exclude<T, null> {
  if (!session) {
    throw new Error("UNAUTHORIZED");
  }

  return session as Exclude<T, null>;
}
