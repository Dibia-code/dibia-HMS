export default {
  "id": "32",
  "name": "NHIA claims",
  "summary": "Claim C28 · fictitious tariff ₦9,000. A previous batch was rejected.",
  "outcome": "Corrected claim linked to its first submission. No insurer contacted.",
  "steps": [
    {
      "roles": [
        "Claims clerk"
      ],
      "distinct": false,
      "title": "Enrolment",
      "options": {
        "Verify membership on the service date": "",
        "Assume active cover": "Eligibility requires evidence."
      }
    },
    {
      "roles": [
        "Claims clerk"
      ],
      "distinct": false,
      "title": "Authorisation",
      "options": {
        "Use a cash price": "Check the applicable contracted tariff.",
        "Link service code, tariff version and approval": ""
      }
    },
    {
      "roles": [
        "Claims supervisor"
      ],
      "distinct": false,
      "title": "Rejected batch",
      "options": {
        "Retain rejection and correct reason code": "",
        "Delete original claim": "Keep submission lineage."
      }
    },
    {
      "roles": [
        "Claims clerk"
      ],
      "distinct": false,
      "title": "Resubmit",
      "options": {
        "Duplicate paid claim": "Check payment and duplicate status.",
        "Link correction C28 to rejected batch": ""
      }
    }
  ]
}
