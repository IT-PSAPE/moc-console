import { Page } from '@moc/ui/components/layout/page'
import { Section } from '@moc/ui/components/display/section'
import { Overview } from '@/features/overview/overview'

export function OverviewPage() {
    return <Overview.Root>
        <Page>
            <Overview.Header />
            <Page.Container width="standard">
                <Overview.Banner />
            </Page.Container>
            <Page.Content width="standard" className="pt-6">
                <Section>
                    <Section.Header title="Coming up" actions={<Overview.Filter />} />
                    <Overview.Agenda />
                </Section>
            </Page.Content>
        </Page>
    </Overview.Root>
}
