import { Section } from "@moc/ui/components/display/section";
import { EmptyState } from "@moc/ui/components/feedback/empty-state";
import { ChatText as ChatLines } from '@phosphor-icons/react';
import { Decision } from "@moc/ui/components/display/decision";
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
                pendingChatId={state.pendingChatId}
                onOpenConnect={actions.openGroupConnect}
                onToggleGroup={actions.toggleGroup}
            />
        );
    }

    return (
        <Section>
            <Section.Header title="Telegram groups" description="Choose which events reach each group or topic. Newly registered groups start paused." />

            <Section.Body className="gap-4">
                {state.groupsError ? (
                    <ResourceLoadError icon={<ChatLines />} title="Telegram groups couldn't be loaded" error={state.groupsError} onRetry={actions.loadGroups} />
                ) : (
                    <Decision value={state.groups}>
                        <Decision.Empty>
                            <EmptyState
                                icon={<ChatLines />}
                                title="No groups yet"
                                description="Groups connected in Telegram appear here."
                            />
                        </Decision.Empty>
                        <Decision.Data>
                            {state.groups.map(renderGroup)}
                        </Decision.Data>
                    </Decision>
                )}
            </Section.Body>
        </Section>
    );
}
