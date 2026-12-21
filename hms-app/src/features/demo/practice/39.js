export default {
  "id": "39",
  "name": "Facility data export",
  "summary": "Facility A requests a full portability package. Facility B shares the platform.",
  "outcome": "Fictional manifest reconciled for one facility. No files or patient data exported.",
  "steps": [
    {
      "roles": [
        "Facility administrator"
      ],
      "distinct": false,
      "title": "Request scope",
      "options": {
        "Verify facility A authority and purpose": "",
        "Include facility B": "A facility cannot access another tenant."
      }
    },
    {
      "roles": [
        "Data officer"
      ],
      "distinct": false,
      "title": "Manifest",
      "options": {
        "Include keys or credentials": "Exclude authentication secrets and other facilities.",
        "Include scoped records, attachments and audit history": ""
      }
    },
    {
      "roles": [
        "Independent approver"
      ],
      "distinct": false,
      "title": "Release",
      "options": {
        "Verify recipient, encryption and expiry": "",
        "Use a permanent public link": "Require a restricted transfer and audit."
      }
    },
    {
      "roles": [
        "Data officer"
      ],
      "distinct": false,
      "title": "Reconciliation",
      "options": {
        "Assume download means complete": "Validate integrity before closing.",
        "Verify counts, checksums and restore rehearsal": ""
      }
    }
  ]
}
