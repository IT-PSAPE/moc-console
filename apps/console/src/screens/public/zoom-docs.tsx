import { Title, Paragraph } from "@moc/ui/components/display/text"
import { Card } from "@moc/ui/components/display/card"
import { Link } from "react-router-dom"
import { routes } from "@/screens/console-routes"
import { PublicLayout } from "./layout"
import { PublicDocumentSection as Section } from "./public-document-section"
import { PublicDocumentSubsection as SubSection } from "./public-document-subsection"
import { PublicDocumentStep as Step } from "./public-document-step"
import { PublicDocumentScopeRow as ScopeRow } from "./public-document-scope-row"
import { PublicDocumentTroubleshoot as Troubleshoot } from "./public-document-troubleshoot"

export function ZoomDocsScreen() {
  return (
    <PublicLayout>
      <Title.h1 className="mb-2 title-h5">Zoom integration guide</Title.h1>
      <Paragraph.sm className="text-tertiary mb-8">
        How to add, use, and remove the MOC Console Zoom app. Applies to all MOC Console workspaces.
      </Paragraph.sm>

      <Paragraph.md className="mb-6">
        MOC Console lets your production team schedule, sync, and manage Zoom meetings alongside YouTube
        live streams in one console. This guide covers installing the Zoom app, day-to-day use, and removing
        the app when you no longer need it.
      </Paragraph.md>

      <Section title="Before you start">
        <ul className="list-disc pl-6 space-y-2">
          <li><Paragraph.md>You need a MOC Console account and permission to manage the workspace's broadcast integrations.</Paragraph.md></li>
          <li><Paragraph.md>You need a Zoom account. If your organization uses Zoom with SSO, you'll authenticate via SSO during installation.</Paragraph.md></li>
          <li><Paragraph.md>Only one Zoom account can be connected per MOC Console workspace. To change which Zoom account is connected, disconnect the current one first.</Paragraph.md></li>
        </ul>
      </Section>

      <Section title="Adding the app (connecting Zoom)">
        <Step number={1} title="Open Settings">
          <Paragraph.md>Sign in to MOC Console and navigate to <em>Settings → Streaming connections</em>.</Paragraph.md>
        </Step>
        <Step number={2} title="Click Connect Zoom">
          <Paragraph.md>In the <strong>Zoom</strong> connection card, click <strong>Connect Zoom</strong>. You'll be redirected to Zoom's authorization page.</Paragraph.md>
        </Step>
        <Step number={3} title="Review and approve the requested scopes">
          <Paragraph.md className="mb-3">Zoom will display the scopes MOC Console is requesting. Approve to continue. The requested scopes and why we need each one:</Paragraph.md>
          <Card>
            <ScopeRow scope="user:read:user" reason="Identify the Zoom host (user ID, email, display name) after you authorize the app." />
            <ScopeRow scope="meeting:read:list_meetings" reason="List your scheduled meetings after connection and when you refresh the Streams screen." />
            <ScopeRow scope="meeting:read:meeting" reason="Read each scheduled meeting's details during sync and verify meetings missing from the list." />
            <ScopeRow scope="meeting:write:meeting" reason="Create a new meeting when you schedule it in MOC Console." />
            <ScopeRow scope="meeting:update:meeting" reason="Update an existing meeting when you edit it in MOC Console." />
            <ScopeRow scope="meeting:delete:meeting" reason="Delete a meeting when you remove it from the MOC Console schedule." />
          </Card>
        </Step>
        <Step number={4} title="You're connected">
          <Paragraph.md>Zoom redirects you to <em>Settings → Streaming connections</em>, where the Zoom card shows your connected account.</Paragraph.md>
        </Step>
      </Section>

      <Section title="Using the app">
        <SubSection title="Creating a meeting">
          <Paragraph.md className="mb-3">
            From the Streams screen, click the <strong>+</strong> button and choose <em>Zoom Meeting</em>. Fill in the
            topic, description, start time, duration, timezone, and recurrence. Toggle host settings (waiting room,
            mute on entry, continuous chat) as needed and click <strong>Create</strong>. The meeting is created on
            Zoom via the API and appears immediately in your workspace.
          </Paragraph.md>
        </SubSection>
        <SubSection title="Syncing meetings">
          <Paragraph.md>
            The Streams screen initially shows meetings saved in your workspace. To reconcile current and upcoming
            meetings with changes made elsewhere (Zoom client, web portal, or other tools), click <strong>Refresh</strong>
            in the Streams toolbar. Past one-time meetings remain available when you enable <strong>Show past one-time meetings</strong>.
          </Paragraph.md>
        </SubSection>
        <SubSection title="Editing a meeting">
          <Paragraph.md>
            Click a meeting to open its detail drawer, then click the pencil icon. Update any field and save. Changes
            are pushed to Zoom and reflected across your workspace. Click the expand icon in the drawer to open the
            full detail page.
          </Paragraph.md>
        </SubSection>
        <SubSection title="Sharing the join link">
          <Paragraph.md>
            Open a meeting's detail view to copy the join link and passcode, or open the meeting directly in Zoom via
            the external-link icon. The join link and passcode are stored securely and only visible to authenticated
            members of your workspace.
          </Paragraph.md>
        </SubSection>
        <SubSection title="Deleting a meeting">
          <Paragraph.md>
            Open the meeting's detail drawer or full detail page and click the trash icon, then confirm. The meeting
            is deleted from Zoom and removed from your workspace. This cannot be undone.
          </Paragraph.md>
        </SubSection>
      </Section>

      <Section title="Removing the app (disconnecting Zoom)">
        <Paragraph.md className="mb-4">There are two ways to revoke MOC Console's access to your Zoom account. The resulting meeting-metadata retention differs as described below.</Paragraph.md>

        <SubSection title="Option 1: Disconnect from MOC Console">
          <Step number={1} title="Open Settings">
            <Paragraph.md>Navigate to <em>Settings → Streaming connections</em>.</Paragraph.md>
          </Step>
          <Step number={2} title="Click Disconnect">
            <Paragraph.md>In the Zoom connection card, click <strong>Disconnect</strong> and confirm.</Paragraph.md>
          </Step>
          <Step number={3} title="What happens">
            <Paragraph.md>MOC Console revokes the OAuth token with Zoom and deletes the stored access and refresh tokens, connection data, synced Zoom meeting metadata, and pending meeting notifications. Zoom is not contacted again unless you reconnect.</Paragraph.md>
          </Step>
        </SubSection>

        <SubSection title="Option 2: Remove from the Zoom Marketplace">
          <Step number={1} title="Sign in to the Zoom Marketplace">
            <Paragraph.md>Go to <a href="https://marketplace.zoom.us" target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">marketplace.zoom.us</a> and sign in with the Zoom account connected to MOC Console.</Paragraph.md>
          </Step>
          <Step number={2} title="Open Added Apps / Manage">
            <Paragraph.md>Click your avatar → <em>Manage</em> → <em>Added Apps</em>, or browse directly to the <em>Settings → Integrations</em> area.</Paragraph.md>
          </Step>
          <Step number={3} title="Find MOC Console and click Remove">
            <Paragraph.md>Locate MOC Console in your added apps and click <strong>Remove</strong>. Confirm when prompted.</Paragraph.md>
          </Step>
          <Step number={4} title="What happens">
            <Paragraph.md>When Zoom sends its Marketplace removal notification, MOC Console deletes the stored OAuth tokens, connection data, and Zoom meeting metadata associated with the removed account. Reconnect Zoom if you choose to use it again.</Paragraph.md>
          </Step>
        </SubSection>
      </Section>

      <Section title="Data handling summary">
        <ul className="list-disc pl-6 space-y-2">
          <li><Paragraph.md><strong>Stored:</strong> Zoom user profile (ID, email, display name), meeting metadata (topic, description, schedule, host settings, join URL, passcode), and OAuth tokens.</Paragraph.md></li>
          <li><Paragraph.md><strong>Not stored or accessed:</strong> recordings, transcripts, cloud recording files, chat messages, participant lists, account or admin-level data.</Paragraph.md></li>
          <li><Paragraph.md><strong>At rest:</strong> Zoom data is stored in Neon PostgreSQL. The MOC API controls access based on your account and workspace permissions.</Paragraph.md></li>
          <li><Paragraph.md><strong>In transit:</strong> your browser connects to MOC Console over HTTPS, and the MOC API handles access to service data.</Paragraph.md></li>
          <li><Paragraph.md><strong>Retention:</strong> An in-app disconnect or verified Marketplace removal deletes OAuth tokens, connection data, synced Zoom meeting metadata, and pending meeting notifications. Account data is deleted within 30 days of account deletion.</Paragraph.md></li>
        </ul>
        <Paragraph.md className="mt-4">
          Full details are in the <Link to={`/${routes.privacy}`} className="text-brand hover:underline">Privacy Policy</Link>.
        </Paragraph.md>
      </Section>

      <Section title="Troubleshooting">
        <Troubleshoot
          problem="OAuth redirect fails with a scope error"
          fix="Make sure you're signing in with a Zoom account that has permission to schedule meetings. If you use Zoom SSO, complete the SSO login in the same browser window before retrying."
        />
        <Troubleshoot
          problem="Meetings created in Zoom's web portal don't appear"
          fix="Click Refresh in the Streams toolbar to trigger a manual sync. If they still don't appear, disconnect and reconnect Zoom."
        />
        <Troubleshoot
          problem="“Zoom is not connected for this workspace” error"
          fix="Your token may have been revoked externally (for example, from the Zoom Marketplace). Reconnect Zoom from Settings → Streaming connections."
        />
        <Troubleshoot
          problem="Deleting a meeting fails"
          fix="Meetings that have already started or completed cannot be deleted via the API. You can archive or hide them on MOC Console without affecting Zoom."
        />
      </Section>

      <Section title="Need more help?">
        <Paragraph.md>
          Visit the <Link to={`/${routes.support}`} className="text-brand hover:underline">Support page</Link> or
          email <a href="mailto:psape.dev@gmail.com" className="text-brand hover:underline">psape.dev@gmail.com</a>.
        </Paragraph.md>
      </Section>
    </PublicLayout>
  )
}
