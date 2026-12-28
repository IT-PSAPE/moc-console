import { MagnifyingGlass as Search } from '@moc/ui/icons'
import { DividedList } from '@moc/ui/components/display/divided-list'
import { Section } from '@moc/ui/components/display/section'
import { Alert } from '@moc/ui/components/feedback/alert'
import { FormField } from '@moc/ui/components/form/form-field'
import { Input } from '@moc/ui/components/form/input'
import { Button } from '@moc/ui/components/controls/button'
import { SelectField } from '@moc/ui/components/form/select-field'
import { Paragraph } from '@moc/ui/components/display/text'
import { Page } from '@moc/ui/components/layout/page'
import { RetryNotification } from '@moc/ui/components/feedback/retry-notification'
import { ConfirmationDialog } from '@moc/ui/components/overlays/confirmation-dialog'
import { ResourceLoadError } from '@/components/feedback/resource-load-error'
import { useMembersScreen } from './use-members-screen'
import { UsersList } from './users-list'
import { InvitationRow } from './invitation-row'

export function MembersContent() {
  const { state, actions, meta } = useMembersScreen()

  function renderInvitation(invitation: (typeof meta.invitations)[number]) {
    return <InvitationRow key={invitation.id} email={invitation.email} roleName={invitation.roleName} formattedExpiry={invitation.formattedExpiry} busyAction={invitation.busyAction} disabled={invitation.disabled} error={invitation.error} onResend={invitation.onResend} onRevoke={invitation.onRevoke} />
  }

  return (
    <>
      <Page>
        <Page.Header width="standard">
          <Page.Heading><Page.Title>Members</Page.Title></Page.Heading>
          <Page.Controls><Input aria-label="Search members" name="member-search" autoComplete="off" icon={<Search />} placeholder="Search members…" value={state.search} onChange={actions.changeSearch} /></Page.Controls>
        </Page.Header>
        <Page.Content width="standard" className="flex min-w-0 flex-col gap-8">
              {meta.isInitialLoading ? <Page.CollectionLoading label="Loading members" /> : <>
              <Section>
                <Section.Header title="Directory" />
                <Section.Body>
                  {state.loadError && (meta.totalUsers > 0 ? <RetryNotification title="Couldn't load members" description={state.loadError.message} onRetry={actions.retryLoad} isRetrying={meta.isLoading} /> : <ResourceLoadError title="Couldn't load members" error={state.loadError} onRetry={actions.retryLoad} />)}
                  {meta.totalUsers > 0 || !state.loadError ? <UsersList users={meta.users} isFiltered={meta.isFiltered} roles={meta.roles} canManage={meta.canManage} onRoleChange={actions.updateRole} /> : null}
                </Section.Body>
              </Section>
              {meta.canManage && <Section>
                <Section.Header title="Invitations" />
                <Section.Body className="gap-4">
                  <form onSubmit={actions.submitInvitation} className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-end gap-x-2 gap-y-4">
                      <FormField label="Email address" htmlFor="member-invite-email" required fieldClassName="min-w-56 flex-1">
                        <Input id="member-invite-email" aria-label="Email address to invite" name="invite-email" autoComplete="email" type="email" placeholder="person@example.com" disabled={state.isBusy} value={state.email} onChange={actions.changeEmail} required />
                      </FormField>
                      <FormField label="Role" fieldClassName="w-40 landscape:w-full">
                        <SelectField name="invite-role" label="Role for invitation" className="capitalize" items={meta.roleItems} disabled={state.isBusy} value={state.inviteRoleId} onValueChange={actions.changeInviteRole} />
                      </FormField>
                      <Button type="submit" className="landscape:w-full" disabled={state.isBusy}>{state.isInviting ? "Sending…" : "Invite"}</Button>
                    </div>
                    {state.invitationError && <Alert {...state.invitationError} variant="error" />}
                  </form>
                  {meta.invitations.length > 0
                    ? <DividedList>{meta.invitations.map(renderInvitation)}</DividedList>
                    : <Paragraph.sm className="text-tertiary">No pending invitations.</Paragraph.sm>}
                </Section.Body>
              </Section>}
              </>}
        </Page.Content>
      </Page>
      <ConfirmationDialog open={state.revokeTarget !== null} title="Revoke invitation?" description={`${state.revokeTarget?.email ?? 'This person'} will no longer be able to join with this invitation.`} confirmLabel="Revoke" onConfirm={actions.confirmRevoke} onOpenChange={actions.changeRevokeOpen} />
      <ConfirmationDialog open={state.pendingRoleChange !== null} title="Change your own role?" description={`You will become ${state.pendingRoleChange?.roleName ?? 'a different role'} and lose some of your current permissions.`} confirmLabel="Change role" onConfirm={actions.confirmRoleChange} onOpenChange={actions.changeRoleConfirmOpen} />
    </>
  )

}
