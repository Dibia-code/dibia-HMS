export default {
  "id": "27",
  "name": "Blood bank",
  "summary": "Unit U014 · donor D07 · patient P04. Follow a sample barcode through issue and bedside checks.",
  "outcome": "D07 → U014 → P04. The reaction was reported for follow-up.",
  "steps": [
    {
      "roles": [
        "Lab Ada",
        "Lab Uche"
      ],
      "distinct": false,
      "title": "Receive donation",
      "options": {
        "Label U014 and record group, expiry and fridge": "",
        "Reuse an old barcode": "One identifier must map to one unit."
      }
    },
    {
      "roles": [
        "Lab Ada",
        "Lab Uche"
      ],
      "distinct": false,
      "title": "Screening and storage",
      "options": {
        "Release reactive or unscreened stock": "Hold unverified, reactive or quarantined units.",
        "Check documented clearance and storage log": ""
      }
    },
    {
      "roles": [
        "Registrar",
        "Consultant"
      ],
      "distinct": false,
      "title": "Request for P04",
      "options": {
        "Confirm patient and component": "",
        "Use an unsigned order": "An authorised request is required."
      }
    },
    {
      "roles": [
        "Lab Ada",
        "Lab Uche"
      ],
      "distinct": false,
      "title": "Crossmatch and reserve",
      "options": {
        "Rely on group alone": "A current lab decision is required. Reject incompatible, expired or reserved units.",
        "Match specimen, expiry and exclusive reservation": ""
      }
    },
    {
      "roles": [
        "Lab Ada",
        "Lab Uche"
      ],
      "distinct": false,
      "title": "Issue U014",
      "options": {
        "Check clearance and patient P04": "",
        "Override an expired unit": "A senior reason cannot clear expired stock."
      }
    },
    {
      "roles": [
        "Lab Ada",
        "Lab Uche"
      ],
      "distinct": true,
      "title": "Countersign issue",
      "options": {
        "Use a shared login": "Each check needs an individual identity.",
        "Independently confirm U014 and P04": ""
      }
    },
    {
      "roles": [
        "Nurse Obi",
        "Nurse Ayo"
      ],
      "distinct": false,
      "title": "Bedside scan",
      "options": {
        "Match U014 with P04 wristband": "",
        "Accept P05": "Patient mismatch."
      }
    },
    {
      "roles": [
        "Nurse Obi",
        "Nurse Ayo"
      ],
      "distinct": true,
      "title": "Countersign bedside",
      "options": {
        "Skip for a busy ward": "A second check is required.",
        "Repeat identity and unit check": ""
      }
    },
    {
      "roles": [
        "Nurse Obi",
        "Nurse Ayo"
      ],
      "distinct": false,
      "title": "Reaction reported",
      "options": {
        "Escalate urgently and retain trace": "",
        "Close without reporting": "Keep the alert open until acknowledged."
      }
    },
    {
      "roles": [
        "Consultant",
        "Registrar"
      ],
      "distinct": false,
      "title": "Acknowledge urgent alert",
      "options": {
        "Delete reaction": "Preserve the donor-to-recipient trace.",
        "Record receipt and initiate review": ""
      }
    }
  ]
}
