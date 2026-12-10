# Reference forms (ESUT Teaching Hospital, Parklane, Enugu)

Paper forms a Nigerian teaching hospital uses today. They are the reference for what Dibia HMS must capture. Read this before changing lab request slips, the clerking screen, ward charts, theatre or the patient card.

## Where the files are

| Copy | Path | In git? |
| --- | --- | --- |
| Blank forms, reduced size | `docs/reference-forms/<area>/` (this folder) | Yes |
| Full-size originals | `C:\Users\iezed\Downloads\HMS\forms\<area>\` on the owner's PC | No |
| Filled forms (real patients: names, hospital numbers, vitals, drugs) | `C:\Users\iezed\Downloads\HMS\forms\filled-private\` | **No. Never commit, upload or quote these.** Use only to understand how staff fill the forms. |

The original phone photos are still in `C:\Users\iezed\Downloads` (also as Drive zips from 8 Dec 2026; same files).

## Index and where each form lives in Dibia

| File | What it is | Dibia screen | Status |
| --- | --- | --- | --- |
| `laboratory/chemical-pathology-request-report-1.jpg`, `-2.jpg` | Dept. of Chemical Pathology request and report form: ~55 tick-box tests with units and the hospital's reference limits | Lab request slip, Chemistry tab (`lib/labForms.js`, `lib/diagnostics.js`) | Tests and limits added as single tests (see below) |
| `laboratory/haematology-request-report-front.jpg` | Dept. of Haematology request/report: RBC, Hb, PCV, MCHC, MCV, retics, platelets, ESR, WBC, differential (incl. blasts, myelocytes, bands, nucleated reds), film report, sickling, genotype | Haematology tab, FBC result layout | Extended |
| `laboratory/microbiology-request-front.jpg` | Microbiology request: clinical summary and diagnosis, materials, tests; urinalysis dipstick, urine microscopy, stool macro/microscopy, occult blood | Microbiology + Urinalysis + Stool | Extended |
| `laboratory/microbiology-report-back.jpg` | Back side (no department printed): Gram stain, HVS wet prep, urine deposit, culture, sensitive/resistant, Widal O and H for S. typhi and paratyphi A, B, C (significant titre 80) | Microbiology results, Widal | Extended |
| `radiology/radiological-examination-request-front.jpg` | Request for Radiological Examination: X-ray no, unit/casualty/GP/paed/SC/antenatal numbers, clinical diagnosis, part of body, examination, previous operation, previous X-ray number, LMP, how the patient comes (walking, chair, trolley, theatre portable), film sizes, checked by | Radiology tab | Extended |
| `radiology/radiological-examination-radiographer-back.jpg` | Back side: radiographer's exposures (view, kV, mAs), times, injection, films 1–5 | Radiology result entry | Added |
| `physiotherapy/physiotherapy-request-front.jpg` | Physiotherapy request (MR 16): diagnosis actual/provisional, relevant history, contraindications/precautions, next appointment, ambulatory/wheelchair/stretcher | New Physiotherapy department | Added |
| `doctor/medical-outpatient-clinical-notes-front.jpg` | Medical out-patient continuation sheet: consultant, hospital no, name (surname first), sex, age, address, DOB, referred by, occupation, temp, BP, pulse, blood group, weight, dated clinical notes | Doctor clerking (`ClinicalVisit.jsx`) | Covered; blood group and weight added to vitals |
| `doctor/procedures-continued-operation-back.jpg` | Procedures (continued): suture materials, details of specimen, histology (material sent), photography, surgeon's signature | Theatre operation note | Added |
| `nursing/partograph-modified-who-blank.jpg` | Modified WHO partograph: FHR, liquor and moulding, cervix with alert and action lines, descent, contractions/10 min, oxytocin, drugs and IV fluids, pulse/BP, temperature, urine protein/acetone/volume | Ward chart, Labour (partograph) | Added |
| `patient-card/patient-card-inside-blank.jpg`, `patient-card-front-with-radiology-request.jpg` | Pink patient card (MR 27): surname, first names, Unit No, GP, Cas, Paed, SC, X-Ray, blood group; "your next appointment" table (day, date, time, to see); "always bring this card" | Patient card (see below) | Partly built |

Filled examples (private folder, not in git): TPR/vitals graph chart (temperature, pulse, respiration, BP at 6/10/2/6/10/2 daily, with weight, stool, urine, SpO₂ rows), vitals log, nursing history and functional health assessment, nursing admission examination (skin colour, state on arrival, head-to-toe, nursing diagnoses), nurses' daily report used as drug round and progress notes, nursing care plan (diagnosis, objectives, nursing orders), and two filled radiology cards (one used to request a 2D echo, done in the ECG room).

## Gap list (what the forms showed was missing)

Done in Dec 2026 unless marked *later*:

1. **Header on every lab form**: unit/GP/casualty number, ward/clinic, consultant, provisional diagnosis, clinical details, nature of specimen, date and time collected, receipt number, lab reference number, doctor's signature, scientist and pathologist sign-off, date reported. Dibia fills these from the visit, the doctor's note, the payment and the staff who act, so nobody types them twice.
2. **Chemical pathology**: each test on the form is orderable on its own with the form's limits.
3. **Haematology**: ESR, retics, film report, sickling, extended differential.
4. **Microbiology**: HVS wet prep, Gram stain, stool occult blood, full Widal O/H grid.
5. **Radiology**: mobility, previous operation, previous X-ray number, radiographer exposures. 2D echo is requested on the radiology card and done in the ECG room.
6. **Physiotherapy**: a department of its own.
7. **Theatre**: suture materials, histology sent, photography.
8. **Nursing**: structured vitals with a TPR/BP/SpO₂ graph, admission assessment, care plan, partograph.
9. **Admin**: charts to see the hospital at a glance.
10. **Patient card** (*later, partly*): see below.

Ethnic group, tribe, nationality and religion appear on the lab forms. Dibia shows them only when the hospital turns on *Record sensitive demographics* (review item 6).

## Patient card and the returning patient

What the card carries: surname in capitals, first names, the hospital's clinic numbers (Unit, GP, Casualty, Paediatrics, SC, X-Ray), blood group, and a table of next appointments (day, date, time, who to see). Staff write appointments on it by hand; patients are told to always bring it.

How it should work in Dibia:

- The card shows the Dibia patient ID (with a QR code), the clinic numbers, blood group and the next appointment. It can be printed at Reception or shown on the patient's phone.
- When the patient comes back, Reception scans or types the number from the card. The patient is found at once. Reception confirms identity by asking for the date of birth without the screen showing it (review item 7).
- If an appointment is due today, Reception opens the visit straight to that clinic and doctor.
- A lost card is not a problem: search by name and phone, then reprint.

To build next: an appointments list per patient (doctor books "see in 2 weeks" when signing the note), the printable card with QR, and Reception's "appointment today" shortcut.
