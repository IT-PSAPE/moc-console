import { Section } from "@moc/ui/components/display/section";
import { EmptyState } from "@moc/ui/components/feedback/empty-state";
import { ChatText as ChatLines } from '@moc/ui/icons';
import { Decision } from "@moc/ui/components/display/decision";
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog";
import type { TelegramGroup } from "@/data/fetch-telegram-groups";
import { useTelegramContext } from "./telegram-context";
import { TelegramGroupCard } from "./telegram-group-card";
import { ResourceLoadError } from "@/components/feedback/resource-load-error";

export function TelegramGroupsSection() {
    const { state, actions } = useTelegramContext();

    function renderGroup(group: TelegramGroup) {
        return (
            <TelegramGroupCard
                key={group.chatId}
                group={group}
                isPending={state.pendingChatIds.includes(group.chatId)}
                onOpenConnect={actions.openGroupConnect}
                onToggleGroup={actions.toggleGroup}
            />
        );
    }

    return (
        <Section>
            <Section.Header title="Telegram groups" />

            <Section.Body className="gap-4">
                {state.groupsError ? (
                    <ResourceLoadError icon={<ChatLines />} title="Telegram groups couldn't be loaded" error={state.groupsError} onRetry={actions.loadGroups} />
                ) : (
                    <Decision value={state.groups}>
                        <Decision.Empty>
                            <EmptyState
                                icon={<ChatLines />}
                                title="No groups yet"
                            />
                        </Decision.Empty>
                        <Decision.Data>
                            {state.groups.map(renderGroup)}
                        </Decision.Data>
                    </Decision>
                )}
            </Section.Body>
            <ConfirmationDialog open={state.disableTarget !== null} title={`Disable notifications for ${state.disableTarget?.title ?? 'this group'}?`} description={state.disableTarget?.description ?? ''} confirmLabel="Disable" onConfirm={actions.confirmDisable} onOpenChange={actions.changeDisableOpen} />
        </Section>
    );
}
