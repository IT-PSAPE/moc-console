import { MocApiError } from "@moc/sdk/error";

export async function reconcileEntityCreation<T>(create: () => Promise<T>, read: () => Promise<T | null | undefined>): Promise<T> {
  try {
    return await create();
  } catch (error) {
    const canReconcile = !(error instanceof MocApiError) || error.status >= 500 || error.status === 408
      || (error.status === 409 && error.code !== "creation_removed");
    if (canReconcile) {
      const saved = await read().catch(() => null);
      if (saved != null) return saved;
    }
    throw error;
  }
}
