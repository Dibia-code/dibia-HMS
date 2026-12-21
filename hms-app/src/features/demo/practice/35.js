export default {
  "id": "35",
  "name": "Equipment and supplies",
  "summary": "Theatre oxygen reserve low. A steriliser failed inspection and linen is pending.",
  "outcome": "Supply escalation and maintenance handover recorded in this exercise.",
  "steps": [
    {
      "roles": [
        "Theatre assistant"
      ],
      "distinct": false,
      "title": "Oxygen reserve",
      "options": {
        "Flag shortage and request replenishment": "",
        "Report an empty cylinder as full": "Check usable stock."
      }
    },
    {
      "roles": [
        "Engineer"
      ],
      "distinct": false,
      "title": "Maintenance",
      "options": {
        "Mark as available": "Only release after documented inspection.",
        "Isolate failed device and log repair": ""
      }
    },
    {
      "roles": [
        "Sterile services"
      ],
      "distinct": false,
      "title": "Batch control",
      "options": {
        "Hold unverified load": "",
        "Issue without cycle evidence": "Maintain batch trace and clearance."
      }
    },
    {
      "roles": [
        "Laundry lead"
      ],
      "distinct": false,
      "title": "Linen movement",
      "options": {
        "Combine returns": "Track clean and soiled linen separately.",
        "Separate clean and soiled batches": ""
      }
    }
  ]
}
