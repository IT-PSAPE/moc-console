import { Section } from '@moc/ui/components/display/section'
import { DividedList } from '@moc/ui/components/display/divided-list'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import { Paragraph } from '@moc/ui/components/display/text'
import { FormField } from '@moc/ui/components/form/form-field'
import { Input } from '@moc/ui/components/form/input'
import { LoadingSpinner } from '@moc/ui/components/feedback/spinner'
import { SaveStatus } from '@moc/ui/components/feedback/save-status'
import { ResourceLoadError } from '@/components/feedback/resource-load-error'
import { blurOnEnter } from './blur-on-enter'
import { useArchiveAutomations } from './use-archive-automations'

export function ArchiveAutomationsSection() {
    const { state, actions } = useArchiveAutomations()
    const rows = [
        { name: 'completed-request-days', title: 'Archive completed requests after', label: 'Days before archiving completed requests', value: state.requestDaysInput, error: state.requestDaysError, onChange: actions.changeRequestDays, onBlur: actions.saveRequestDays },
        { name: 'returned-booking-days', title: 'Archive returned bookings after', label: 'Days before archiving returned bookings', value: state.bookingDaysInput, error: state.bookingDaysError, onChange: actions.changeBookingDays, onBlur: actions.saveBookingDays },
    ]
    function renderRow(row: (typeof rows)[number]) {
        return (
            <FormField key={row.name} label={row.label} className="sr-only" fieldClassName="gap-0">
                <ListItemCard.Root className="items-center">
                    <ListItemCard.Content>
                        <ListItemCard.Title className="whitespace-normal">{row.title}</ListItemCard.Title>
                    </ListItemCard.Content>
                    <ListItemCard.Trailing className="flex-nowrap">
                        <Input name={row.name} type="number" min={1} value={row.value} onChange={row.onChange} onBlur={row.onBlur} onKeyDown={blurOnEnter} className="w-20" />
                        <Paragraph.sm className="text-tertiary">days</Paragraph.sm>
                    </ListItemCard.Trailing>
                </ListItemCard.Root>
                {row.error ? <FormField.Error className="px-4 pb-3 text-right">{row.error}</FormField.Error> : null}
            </FormField>
        )
    }
    return (
        <Section>
            <Section.Header title="Auto-archive" actions={<SaveStatus status={state.saveStatus} onRetry={actions.retrySave} />} />
            <Section.Body>
                {state.loadError ? <ResourceLoadError title="Couldn't load archive automations" error={state.loadError} onRetry={actions.retryLoad} isRetrying={state.isLoading} /> : state.isLoading ? <LoadingSpinner className="py-8" /> : (
                    <DividedList>{rows.map(renderRow)}</DividedList>
                )}
            </Section.Body>
        </Section>
    )
}
