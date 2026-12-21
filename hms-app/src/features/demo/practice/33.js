export default {
  "id": "33",
  "name": "Government statistics",
  "summary": "Fictional month-end register · two visits and one duplicate. No official forms included.",
  "outcome": "Two distinct visits. A designated officer still needs to validate the current official forms.",
  "steps": [
    {
      "roles": [
        "Records officer"
      ],
      "distinct": false,
      "title": "Monthly reconciliation",
      "options": {
        "Count two unique visits": "",
        "Report three rows": "Remove the duplicate using visit identifiers."
      }
    },
    {
      "roles": [
        "Reporting lead"
      ],
      "distinct": false,
      "title": "NHMIS summary",
      "options": {
        "Send an obsolete template": "Validate against current NHMIS and DHIS2 requirements.",
        "Check reporting period, approved form version and totals": ""
      }
    },
    {
      "roles": [
        "Surveillance officer"
      ],
      "distinct": false,
      "title": "Surveillance alert",
      "options": {
        "Use the authorised time-sensitive reporting pathway": "",
        "Wait for month end": "Urgent surveillance reporting is separate from monthly totals."
      }
    }
  ]
}
