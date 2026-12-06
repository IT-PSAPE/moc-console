import { MocApiError } from "@moc/sdk/error";

export class EntityCreationRecoveryError extends Error {
  readonly feedback = { blocking: true }

  constructor(message: string, cause: unknown) {
    super(message, { cause });
    this.name = "EntityCreationRecoveryError";
  }
}

export async function reconcileEntityCreation<T>(create: () => Promise<T>, read: () => Promise<T | null | undefined>): Promise<T> {
  try {
    return await create();
  } catch (error) {
    if (error instanceof MocApiError && error.code === "creation_removed") {
      throw new EntityCreationRecoveryError(error.message, error);
    }
    const canReconcile = !(error instanceof MocApiError) || error.status >= 500 || error.status === 408 || error.status === 409;
    if (canReconcile) {
      let saved: T | null | undefined;
      try {
        saved = await read();
      } catch {
        throw new EntityCreationRecoveryError("The creation result could not be confirmed. Retry this same form to check whether it was saved.", error);
      }
      if (saved != null) return saved;
    }
    throw error;
  }
}
