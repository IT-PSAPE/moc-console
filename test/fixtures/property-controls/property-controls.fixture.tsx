import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@moc/ui/styles.css'
import { MetaRow } from '@moc/ui/components/display/meta-row'
import { Label, Paragraph } from '@moc/ui/components/display/text'
import { Input } from '@moc/ui/components/form/input'
import { Select } from '@moc/ui/components/form/select'
import { Combobox } from '@moc/ui/components/form/combobox'
import { DateTimeFields } from '@moc/ui/components/form/date-time-fields'
import { DateSlotPicker } from '@moc/ui/components/form/date-slot-picker'
import { FormField } from '@moc/ui/components/form/form-field'
import { LinkedRecordRow } from '@moc/ui/components/display/linked-record-row'
import { Button } from '@moc/ui/components/controls/button'
import { OverlayProvider } from '@moc/ui/components/overlays/overlay-provider'
import { Hash } from '@phosphor-icons/react'
const options = Array.from({length: 16}, (_,i) => ({value: `option-${i}`,label:`Timezone ${i}`}))
function renderOption(option: typeof options[number]) { return <Select.Item key={option.value} value={option.value}>{option.label}</Select.Item> }
function renderComboOption(option: typeof options[number]) { return <Combobox.Item key={option.value} value={option}>{option.label}</Combobox.Item> }
function noChange() {}
function Fixture() {
 const [selected, setSelected] = useState<Date | null>(new Date(2026,11,15))
 function externalDate() { setSelected(new Date(2027,2,12)) }
 function rerenderSame() { setSelected(new Date(2026,11,15)) }
 return <OverlayProvider><main className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-5 text-primary">
 <h1 className="label-lg">Shared property controls</h1>
 <section aria-label="Property matrix" className="flex min-w-0 flex-col gap-1">
 <MetaRow icon={<Hash />} label="Static text"><Paragraph.sm>Same leading value edge</Paragraph.sm></MetaRow>
 <MetaRow icon={<Hash />} label="Input"><Input aria-label="Property input" style="ghost" defaultValue="Same leading value edge" /></MetaRow>
 <MetaRow icon={<Hash />} label="Select"><Select.Root items={options} defaultValue="option-0"><Select.Trigger aria-label="Property select" style="ghost"/><Select.Content>{options.map(renderOption)}</Select.Content></Select.Root></MetaRow>
 <MetaRow icon={<Hash />} label="Small select"><Select.Root items={options} defaultValue="option-0"><Select.Trigger aria-label="Small property select" style="ghost" size="sm"/><Select.Content>{options.map(renderOption)}</Select.Content></Select.Root></MetaRow>
 <MetaRow icon={<Hash />} label="Combobox"><Combobox.Root items={options} defaultValue={options[0]}><Combobox.Field aria-label="Property combobox" style="ghost"/><Combobox.Content>{options.map(renderComboOption)}</Combobox.Content></Combobox.Root></MetaRow>
 <MetaRow icon={<Hash />} label="Small combobox"><Combobox.Root items={options} defaultValue={options[0]}><Combobox.Field aria-label="Small property combobox" style="ghost" size="sm"/><Combobox.Content>{options.map(renderComboOption)}</Combobox.Content></Combobox.Root></MetaRow>
 <MetaRow icon={<Hash />} label="Expected return and another caption line"><DateTimeFields ariaLabel="Expected return" value="2026-12-15T09:00" onChange={noChange} style="ghost" fieldLabels="hidden" /></MetaRow>
 <MetaRow icon={<Hash />} label="A wrapped multiline value"><Paragraph.sm>First line and a considerably longer continuation that must wrap inside the available value column at narrow widths.</Paragraph.sm></MetaRow>
 <MetaRow icon={<Hash />} label="Linked record"><LinkedRecordRow label="A long linked request name that wraps onto several lines on a narrow phone" render={<a href="#target"/>} onRemove={noChange}/></MetaRow>
 <MetaRow icon={<Hash />} label="Action"><Button variant="link">View request</Button></MetaRow>
 <MetaRow icon={<Hash />} label="Long title"><Label.sm>{'T'.repeat(120)}</Label.sm></MetaRow>
 <MetaRow icon={<Hash />} label="Long requester"><Paragraph.sm>{'R'.repeat(200)}</Paragraph.sm></MetaRow>
 <MetaRow icon={<Hash />} label="Long raw value">{'https://example.test/' + 'a'.repeat(1400)}</MetaRow>
 </section>
 <Input aria-label="Ghost outside property" style="ghost" defaultValue="Keep normal padding"/>
 <FormField label="Name" required><Input aria-label="Checklist name"/></FormField>
 <FormField label="Category"><Select.Root items={options} defaultValue="option-15"><Select.Trigger aria-label="Equipment category"/><Select.Content>{options.map(renderOption)}</Select.Content></Select.Root></FormField>
 <DateSlotPicker.Root selectedDate={selected} onSelectDate={setSelected} slots={[]} selectedSlotIds={[]} onSelectedSlotIdsChange={noChange}><DateSlotPicker.Calendar/></DateSlotPicker.Root>
 <Button onClick={externalDate}>External selection</Button><Button onClick={rerenderSame}>Same selection</Button>
 </main></OverlayProvider>
}
createRoot(document.getElementById('root')!).render(<Fixture/>)
