import { Link } from 'react-router-dom'
import LegalFooter from '@/components/LegalFooter'

export default function PrivacyPolicy() {
  return (
    <div className="legal-page-wrap">
      <main className="legal-page">
        <Link to="/" className="legal-back">← Back to Dibia</Link>
        <h1>Privacy Policy</h1><p className="legal-updated">Draft for lawyer review · Not yet effective</p>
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
        <p>Dibia HMS provides hospital administration and care coordination tools. This policy describes how information is handled when hospitals and their staff use the service.</p>
        <h2>Information handled</h2>
        <p>Depending on how a hospital uses Dibia, the service may process account and staff details, hospital and branch information, patient identity and contact details, demographic information, visit and care records, billing records, and technical information needed to operate and secure the service.</p>
        <h2>How information is used</h2>
        <p>Information is used to provide the HMS, authenticate users, route work to the appropriate hospital roles, synchronize records, support hospitals, maintain security, and meet applicable obligations. Hospital administrators control staff access and are responsible for ensuring that their use and collection of patient information is authorized.</p>
        <h2>Access and sharing</h2>
        <p>Hospital records are made available to authorized users in the relevant hospital workspace. Dibia may use infrastructure and service providers to host and operate the service. Information is not sold for advertising. Access by Dibia support personnel should be limited to what is needed to provide support or protect the service.</p>
        <h2>Storage, security, and retention</h2>
        <p>Dibia uses access controls and security measures intended to protect information. No online service can guarantee absolute security. Hospitals should use strong credentials, assign only necessary permissions, and protect devices that access patient information. Records are retained as needed to provide the service and meet the hospital’s retention obligations. Ask your hospital administrator about retention and deletion requests.</p>
        <h2>Your choices and requests</h2>
        <p>Staff should contact their hospital administrator about access, correction, or deletion of hospital records. Hospital administrators can contact Dibia through their official support channel for account and service requests. Essential session cookies are used for secure sign-in; optional analytics cookies are not active in this build. Cookie choices can be changed using Cookie Preferences in the footer.</p>
        <h2>Updates and contact</h2>
        <p>This policy may be updated as Dibia HMS changes. The hospital using the service is the first point of contact for questions about its patient records. For service privacy requests, contact Dibia through the official support channel provided to your hospital.</p>
      </main>
      <LegalFooter />
    </div>
  )
}
