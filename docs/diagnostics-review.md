# Diagnostics review

The review build is available in the fictional `hosp_demo` tenant. It integrates with the Doctor workspace, its Ward view, Reception visits, the central Cashier and management Reports from `cfeee14`. The active Doctors/Ward Round review branch was absent from the visible remote refs and PR list when this work started.

## Clinical handoff

Doctor Consultation and Ward use the same order form and the existing assigned-visit check. The order stores `hospitalId`, `branchId`, `patientId`, `visitId`, and the ordering `clinicianId`. It preserves `encounterId` and `admissionId` when available and stores `admittedAt` from the visit. This review checkpoint represents Ward placement on the visit. The separate review branch needs to be checked for its actual encounter and admission identifiers before integration.

Walk-in and external requests select an existing open Reception visit and capture the source and request context. The order's clinician ID is empty for these requests. A service snapshot preserves the original name, price and work instructions when the catalogue changes.

Diagnostics owns routing, collection and accession, rejection and recollection, referral, technical completion, drafts, review, sign-off, release and amendments. Imaging records arrival and study completion before findings and impression. Consultations and Ward read the last released version by visit ID. During an amendment the current released version remains visible until a new signed version is released. Order history records the actor, action and time. Critical-result notification entries are a manual communication record with recipient, channel, linked version and optional acknowledgement.

## Money and facility configuration

The catalogue uses integer kobo. Creating the order and adding its linked charge to the existing visit ledger share an IndexedDB transaction. A retry with the same order ID returns the existing request. The existing ledger exposes naira to Cashier, which continues to own payment, HMO, part-payment and receipts. Clinical progress has no payment prerequisite. Recollection and referral preserve the original charge. Cancellation adds an offsetting item and leaves reconciliation of any patient credit to Cashier. Reports aggregate charges by service and attribute clinician-linked charges to the ordering doctor. Cash receipts use their own ledger.

Services default to the shared desk. Administrators can set service locations, aliases, turnaround targets, referral providers, prices, components and instructions. Staff can route an active order and filter the worklist by location. Location-level access and department-level collection need backend permission and payment rules.

## Interoperability and deployment boundaries

A FHIR R4 integration can expose the request as ServiceRequest, structured components as Observations, and versioned release as DiagnosticReport with `basedOn`, `result`, patient and encounter references. DICOM study links should use a verified Study Instance UID and access-controlled retrieval from the facility PACS. These are integration mappings for review.

- [HL7 FHIR R4 ServiceRequest](https://hl7.org/fhir/R4/servicerequest.html)
- [HL7 FHIR R4 Observation](https://hl7.org/fhir/R4/observation.html)
- [HL7 FHIR R4 DiagnosticReport](https://hl7.org/fhir/R4/diagnosticreport.html)
- [DICOM standard](https://www.dicomstandard.org/current)
- [Nigeria Data Protection Commission](https://ndpc.gov.ng/)

The Nigeria Data Protection Act 2023 is the applicable privacy baseline for deployment review. A live implementation needs facility-approved workflow, lawful handling of health data, appropriate access and retention controls, and verified professional sign-off requirements. The fictional administrator acts as reviewer in this build. Facility reference ranges, thresholds and clinical safety checks require authorised governance before use.

Diagnostics records in this review are local to the fictional browser profile. IndexedDB revision checks prevent stale diagnostic updates in that profile. Authenticated backend persistence, cross-workstation conflict reconciliation, messaging, separate department payment collection, controlled attachment storage, scheduling, richer role and location policies, analyser interfaces and PACS connectivity remain open. Physical label and report printing require hardware verification. Blood banking and transfusion are outside this review.

## Parklane form review

Text extraction across the ten Drive images identified clinical or provisional diagnosis on cardiology, chemical pathology and haematology examples, a specimen field on chemical pathology and haematology forms, and a culture reference in microbiology. Physiotherapy and some other photographs did not yield dependable fields from text extraction. The digital request now captures optional provisional diagnosis and, for specimen services, the requested specimen or collection site. The workbench displays both alongside the clinical context and keeps the requested specimen distinct from the specimen identifier assigned at collection. Original forms and identifiable information remain in Drive.
