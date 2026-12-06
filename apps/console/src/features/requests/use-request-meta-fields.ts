import type { ChangeEvent } from "react"
import { useWorkspace } from "@/lib/workspace-context"
import type { Category, Request, RequestCategoryDefinition, Status } from "@moc/types/requests"
import { getCategoryLabel } from "@moc/types/requests"
import { formatDateOrDateTime, formatDateTime } from "@moc/utils/date-format"
import { useRequests } from "./request-provider"

export type RequestMetaFieldsOptions = {
  request: Request
  editable?: boolean
  onFieldChange?: <K extends keyof Request>(field: K, value: Request[K]) => void
}

type RequestTypeActions = ReturnType<typeof useRequests>["actions"]
type RequestMetaFieldsModel = {
  state: {
    availableCategories: RequestCategoryDefinition[]
    categoryLabel: string
    isEditable: boolean
    isTypeDisabled: boolean
    isLoadingTypes: boolean
    typeError: Error | null
    dueDateLabel: string
    createdAtLabel: string
    updatedAtLabel: string
  }
  actions: {
    changeStatus: (value: Status | null) => void
    changeCategory: (category: RequestCategoryDefinition | null) => void
    changeRequestedBy: (event: ChangeEvent<HTMLInputElement>) => void
    retryTypes: RequestTypeActions["retryCategories"]
    createType: RequestTypeActions["createRequestType"] | undefined
    renameType: RequestTypeActions["renameRequestType"] | undefined
    setTypeActive: RequestTypeActions["setRequestTypeActive"] | undefined
  }
  meta: { currentWorkspaceId: string | null }
}

export function useRequestMetaFields({ request, editable = false, onFieldChange }: RequestMetaFieldsOptions): RequestMetaFieldsModel {
  const { role, currentWorkspaceId } = useWorkspace()
  const {
    state: { requestCategories, isInitialLoadingCategories, categoriesError },
    actions: { createRequestType, renameRequestType, setRequestTypeActive, retryCategories },
  } = useRequests()
  const canManageTypes = role?.can_manage_roles === true
  const isEditable = editable && role?.can_update === true && Boolean(onFieldChange)

  function changeStatus(value: Status | null): void {
    if (value) onFieldChange?.("status", value)
  }

  function changeCategory(category: RequestCategoryDefinition | null): void {
    if (!category || !onFieldChange) return
    onFieldChange("category", category.key as Category)
    onFieldChange("categoryName", category.name)
  }

  function changeRequestedBy(event: ChangeEvent<HTMLInputElement>): void {
    onFieldChange?.("requestedBy", event.target.value)
  }

  return {
    state: {
      availableCategories: requestCategories.filter((category) => category.active || category.key === request.category),
      categoryLabel: getCategoryLabel(request.category, request.categoryName),
      isEditable,
      isTypeDisabled: isInitialLoadingCategories || Boolean(categoriesError),
      isLoadingTypes: isInitialLoadingCategories,
      typeError: categoriesError,
      dueDateLabel: formatDateOrDateTime(request.dueDate),
      createdAtLabel: formatDateTime(request.createdAt),
      updatedAtLabel: formatDateTime(request.updatedAt),
    },
    actions: {
      changeStatus,
      changeCategory,
      changeRequestedBy,
      retryTypes: retryCategories,
      createType: canManageTypes ? createRequestType : undefined,
      renameType: canManageTypes ? renameRequestType : undefined,
      setTypeActive: canManageTypes ? setRequestTypeActive : undefined,
    },
    meta: { currentWorkspaceId },
  }
}
