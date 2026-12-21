export default {
  "id": "28",
  "name": "Mortuary",
  "summary": "Unknown person M17 arrived from emergency. Police hold active.",
  "outcome": "M17 released in the exercise with both signatures and custody recorded.",
  "steps": [
    {
      "roles": [
        "Attendant",
        "Officer"
      ],
      "distinct": false,
      "title": "Receive M17",
      "options": {
        "Log transfer staff, time, tag and belongings": "",
        "Invent a name": "Preserve unknown status."
      }
    },
    {
      "roles": [
        "Attendant",
        "Officer"
      ],
      "distinct": false,
      "title": "Store and move",
      "options": {
        "Overwrite the previous bay": "Preserve movement history.",
        "Scan M17 and log bay change": ""
      }
    },
    {
      "roles": [
        "Records officer"
      ],
      "distinct": false,
      "title": "Documentation",
      "options": {
        "Link death confirmation, certificate and post-mortem result": "",
        "Discard the request": "Keep the request and result together."
      }
    },
    {
      "roles": [
        "Authorised officer"
      ],
      "distinct": false,
      "title": "Police hold",
      "options": {
        "Accept verbal permission": "No release while a police or coroner hold remains.",
        "Record verified written clearance": ""
      }
    },
    {
      "roles": [
        "Cashier",
        "Welfare officer"
      ],
      "distinct": false,
      "title": "Daily charges",
      "options": {
        "Verify settlement or authorised waiver": "",
        "Ignore unpaid balance": "Reconcile all days first."
      }
    },
    {
      "roles": [
        "Officer",
        "Attendant"
      ],
      "distinct": false,
      "title": "Release check",
      "options": {
        "Rely on family relationship": "Written authority and identity must match.",
        "Match collector ID, authority and tag": ""
      }
    },
    {
      "roles": [
        "Officer",
        "Attendant"
      ],
      "distinct": true,
      "title": "Witness release",
      "options": {
        "Independently match tag M17": "",
        "Sign twice": "Two separate staff required."
      }
    }
  ]
}
