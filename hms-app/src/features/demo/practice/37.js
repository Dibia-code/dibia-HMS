export default {
  "id": "37",
  "name": "Specialist forms",
  "summary": "Route four independent referrals to appropriate documentation.",
  "outcome": "Four specialty drafts routed for qualified review. No treatment authorised.",
  "steps": [
    {
      "roles": [
        "Eye clinic assistant"
      ],
      "distinct": false,
      "title": "Eye record",
      "options": {
        "Capture side and acuity separately": "",
        "Merge both eyes": "Laterality must be explicit."
      }
    },
    {
      "roles": [
        "Dental assistant"
      ],
      "distinct": false,
      "title": "Dental record",
      "options": {
        "Assume the numbering convention": "Confirm the tooth chart.",
        "Confirm tooth and notation system": ""
      }
    },
    {
      "roles": [
        "Dialysis nurse"
      ],
      "distinct": false,
      "title": "Dialysis record",
      "options": {
        "Record session ID, times and units": "",
        "Copy last session as current": "Use current measurements."
      }
    },
    {
      "roles": [
        "Oncology registrar"
      ],
      "distinct": false,
      "title": "Cancer record",
      "options": {
        "Authorise treatment from a draft": "Treatment requires independent clinical safeguards.",
        "Link verified protocol and cycle for review": ""
      }
    }
  ]
}
