export default {
  "id": "36",
  "name": "Incidents and complaints",
  "summary": "A patient reports a dispensing near miss involving the shift lead.",
  "outcome": "Independent review assigned with a follow-up date and confidential response.",
  "steps": [
    {
      "roles": [
        "Front desk",
        "Nurse"
      ],
      "distinct": false,
      "title": "Receive complaint",
      "options": {
        "Record minimal facts in restricted intake": "",
        "Post to staff chat": "Restrict details to the review team."
      }
    },
    {
      "roles": [
        "Safety officer"
      ],
      "distinct": false,
      "title": "Immediate risk",
      "options": {
        "Defer until next meeting": "Safety takes priority over complaint processing.",
        "Escalate active risk now": ""
      }
    },
    {
      "roles": [
        "Independent reviewer"
      ],
      "distinct": false,
      "title": "Conflict check",
      "options": {
        "Assign an independent owner and due date": "",
        "Ask the subject to dismiss the complaint": "Avoid conflicted decisions."
      }
    },
    {
      "roles": [
        "Safety officer"
      ],
      "distinct": false,
      "title": "Close loop",
      "options": {
        "Delete complaint": "Retain the audit history.",
        "Record corrective action and private response": ""
      }
    }
  ]
}
