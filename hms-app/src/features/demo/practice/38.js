export default {
  "id": "38",
  "name": "Help desk and training",
  "summary": "A staff member cannot synchronise a saved visit and wants to practise recovery.",
  "outcome": "Support ticket acknowledged and training kept separate.",
  "steps": [
    {
      "roles": [
        "Staff member"
      ],
      "distinct": false,
      "title": "Support request",
      "options": {
        "Send an error code and device alias": "",
        "Attach a patient screenshot": "Remove identifiable data."
      }
    },
    {
      "roles": [
        "Support officer"
      ],
      "distinct": false,
      "title": "Triage",
      "options": {
        "Clear all app data": "Protect unsent work.",
        "Preserve local drafts and check sync status": ""
      }
    },
    {
      "roles": [
        "Trainer"
      ],
      "distinct": false,
      "title": "Practice",
      "options": {
        "Open a fictional training case": "",
        "Train on a live record": "Keep training separate from clinical data."
      }
    }
  ]
}
