import { Link } from 'react-router-dom'
import LegalFooter from '@/components/LegalFooter'

export default function PrivacyPolicy() {
  return <div className="legal-page-wrap"><main className="legal-page">
    <Link to="/login" className="legal-back">← Back to sign in</Link><h1>Privacy Policy</h1><p className="legal-updated">Draft for lawyer review · Not yet effective</p>
        <h2>Who is responsible</h2>
        <p>i.ebbing Ltd operates Dibia HMS. Your hospital decides why and how to use your care record. We process that record on its instructions. We are responsible for our own service administration, account security and support records.</p>
        <p>Under the Nigeria Data Protection Act 2023, each use needs a lawful basis. Hospitals must also establish a condition for handling sensitive health information, such as providing care under professional confidentiality. We rely on contracts, legal duties and legitimate interests in protecting accounts where applicable. If we rely on consent, you can withdraw it without affecting earlier lawful processing.</p>
        <h2>Where records go</h2>
        <p>Supabase hosts the live database in Oregon, USA (us-west-2) and provides authentication and storage. Render hosts the application server. Vercel delivers the websites. Devices may keep local copies for offline use. Cross-border transfers require an applicable legal basis and safeguards. Ask your hospital for details of the safeguards used for your information.</p>
        <h2>Your rights and how to contact us</h2>
        <p>Ask your hospital’s records desk to access or correct your information. You may also request erasure, restriction, portability or human review of significant automated decisions, or object to processing, subject to legal limits. You can complain to the Nigeria Data Protection Commission at <a href="https://ndpc.gov.ng/">ndpc.gov.ng</a>.</p>
        <p>For an account request or suspected breach, ask your facility administrator to open a Dibia support request addressed to i.ebbing Ltd with the subject “Privacy”. Include a way to reach you. Keep medical details and passwords out of support messages.</p>
        <h2>Retention and incident response</h2>
        <p>Care records follow the hospital’s legal retention schedule. Keep security and support records only as long as needed to investigate incidents, resolve disputes and meet legal duties. At the end of retention, return, delete or anonymise records unless a legal hold applies. Backup copies expire on their rotation schedule.</p>
        <p>As processor, we notify the hospital promptly on learning of a breach. If a breach is likely to put people’s rights or freedoms at risk, the controller must notify the Nigeria Data Protection Commission within 72 hours of awareness. For likely high risk, notify affected people immediately in plain language, subject to statutory exceptions.</p>
        <p><strong>For counsel before publication</strong> Confirm the direct privacy contact, lawful bases, transfer safeguards, provider contracts, retention periods and backup schedule.</p>
    <p>Dibia HMS Console is used by Dibia network administrators to manage hospital registrations, subscriptions, modules, and support requests.</p>
    <h2>Information handled</h2><p>The console processes administrator account details, hospital and branch details, subscription and module status, support conversations, and security logs needed to operate the service.</p>
    <h2>How information is used</h2><p>Information is used to review hospital registrations, administer access and subscriptions, respond to support requests, maintain security, and operate the Dibia HMS network. Hospital patient records are not intended to be entered into console messages or support tickets.</p>
    <h2>Access and sharing</h2><p>Console information is available to authorized Dibia administrators. Dibia may use infrastructure providers to host and operate the console. Information is not sold for advertising.</p>
    <h2>Security and retention</h2><p>Access controls and security measures are used to protect console information, but no online service can guarantee absolute security. Information is retained as needed for administration, support, security, and applicable obligations.</p>
    <h2>Cookies and requests</h2><p>Essential session cookies keep administrator sign-in secure. Optional analytics cookies are not active in this build. Change your choice using Cookie Preferences in the footer. For privacy requests, contact Dibia through its official support channel.</p>
    <h2>Updates</h2><p>This policy may be updated as the console changes. The current version is available on this page.</p>
  </main><LegalFooter /></div>
}
