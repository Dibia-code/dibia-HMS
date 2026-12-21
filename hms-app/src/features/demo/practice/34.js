export default {
  "id": "34",
  "name": "Rota, leave and attendance",
  "summary": "Night duty · two nurses request the same leave date. One qualified relief nurse is available.",
  "outcome": "Coverage verified before leave approval. No payroll changes.",
  "steps": [
    {
      "roles": [
        "Shift coordinator"
      ],
      "distinct": false,
      "title": "Check rota",
      "options": {
        "Check overlap and required skills": "",
        "Assign relief twice": "One person cannot cover simultaneous shifts."
      }
    },
    {
      "roles": [
        "Ward lead"
      ],
      "distinct": false,
      "title": "Leave request",
      "options": {
        "Approve both requests": "Maintain safe coverage.",
        "Approve only the covered shift": ""
      }
    },
    {
      "roles": [
        "Duty nurse"
      ],
      "distinct": false,
      "title": "Attendance",
      "options": {
        "Record personal arrival": "",
        "Sign for absent colleague": "Only record your own attendance."
      }
    }
  ]
}
