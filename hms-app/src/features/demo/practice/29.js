export default {
  "id": "29",
  "name": "Births, deaths and discharge",
  "summary": "Two separate cases. Link mother M02 and newborn B02, then review a separate death record D09.",
  "outcome": "The linked birth, referral and separate death record are ready for authorised review.",
  "steps": [
    {
      "roles": [
        "Midwife",
        "Records officer"
      ],
      "distinct": false,
      "title": "Newborn identity",
      "options": {
        "Link B02 to verified mother M02": "",
        "Match on surname only": "Check both identifiers."
      }
    },
    {
      "roles": [
        "House officer",
        "Registrar"
      ],
      "distinct": false,
      "title": "Discharge paperwork",
      "options": {
        "Omit pending results": "Include follow-up ownership.",
        "Prepare summary and referral": ""
      }
    },
    {
      "roles": [
        "Registrar",
        "Consultant"
      ],
      "distinct": false,
      "title": "Clinical review",
      "options": {
        "Review and sign summary for M02": "",
        "Copy the previous discharge": "Review the current patient."
      }
    },
    {
      "roles": [
        "Authorised doctor"
      ],
      "distinct": false,
      "title": "Separate death D09",
      "options": {
        "Use B02 identifiers": "D09 is a separate record.",
        "Verify confirmation and prepare cause certificate": ""
      }
    },
    {
      "roles": [
        "Records officer"
      ],
      "distinct": false,
      "title": "Print control",
      "options": {
        "Check current authorised template and signatures": "",
        "Print a draft as official": "Only approved signed formats may be issued."
      }
    }
  ]
}
