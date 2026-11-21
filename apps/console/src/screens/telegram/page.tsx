import { DividedList } from '@moc/ui/components/display/divided-list'
import { Page } from '@moc/ui/components/layout/page'
import { Section } from '@moc/ui/components/display/section'
import { Paragraph } from '@moc/ui/components/display/text'
import { ConnectEventsModal } from '@/features/notifications/connect-events-modal'
import { useWorkspace } from '@/lib/workspace-context'
import { MemberDestinationRow } from './member-destination-row'
import { TelegramGroupsSection } from './groups-section'
import { TelegramProvider, useTelegramContext } from './telegram-context'
import { UsersProvider } from '@/features/users/users-provider'
import { NotificationDestinationReviews } from './notification-destination-reviews'
import { ResourceLoadError } from '@/components/feedback/resource-load-error'

export function TelegramPage() {
  const { currentWorkspaceId } = useWorkspace()
  return (
    <UsersProvider key={currentWorkspaceId ?? 'no-workspace'}>
      <TelegramProvider key={currentWorkspaceId ?? 'no-workspace'}>
        <TelegramPageContent />
      </TelegramProvider>
    </UsersProvider>
  )
}

function TelegramPageContent() {
  const { state, actions, meta } = useTelegramContext()

  function renderUser(user: (typeof state.linkedUsers)[number]) {
    return <MemberDestinationRow key={user.id} user={user} onOpenConnect={actions.openMemberConnect} />
  }

  if (!meta.canManage) return <Page><Page.Content width="standard"><Section><Section.Header title="Telegram" /><Section.Body><Paragraph.sm className="text-tertiary">Workspace administrator access is required.</Paragraph.sm></Section.Body></Section></Page.Content></Page>

  return (
    <>
      <Page>
        <Page.Header width="standard"><Page.Heading><Page.Title>Telegram</Page.Title></Page.Heading></Page.Header>
        <Page.Content width="standard" className="flex min-w-0 flex-col gap-8">
          {state.isInitialLoading ? <Page.ContentLoading /> : <>
          <TelegramGroupsSection />
          <NotificationDestinationReviews />
          <Section>
            <Section.Header title="Individual members" description="Choose which events are sent to each linked member in Telegram." />
            <Section.Body>
              {state.membersError ? (
                <ResourceLoadError title="Members couldn't be loaded" error={state.membersError} onRetry={actions.loadMembers} />
              ) : state.linkedUsers.length > 0 ? (
                <DividedList>{state.linkedUsers.map(renderUser)}</DividedList>
              ) : (
                <Paragraph.sm className="py-8 text-center text-tertiary">No linked members found.</Paragraph.sm>
              )}
            </Section.Body>
          </Section>
          </>}
        </Page.Content>
      </Page>
      <ConnectEventsModal target={state.connectTarget} onClose={actions.closeConnect} />
    </>
  )
}
