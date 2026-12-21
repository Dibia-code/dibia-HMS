export default {
  "id": "31",
  "name": "Intensive care and special charts",
  "summary": "ICU bed 04 · 850 mL intake and 650 mL output. Two separate maternity charts await routing.",
  "outcome": "Net balance +200 mL. Separate age-appropriate charts selected for clinical review.",
  "steps": [
    {
      "roles": [
        "ICU nurse",
        "Registrar"
      ],
      "distinct": false,
      "title": "Fluid balance",
      "options": {
        "Record +200 mL and source readings": "",
        "Record −200 mL": "Compute intake minus output for the same interval."
      }
    },
    {
      "roles": [
        "ICU nurse",
        "Registrar"
      ],
      "distinct": false,
      "title": "Shift handover",
      "options": {
        "Fill missing values with zeros": "Missing observations are not zero.",
        "Flag an unmeasured interval": ""
      }
    },
    {
      "roles": [
        "Midwife",
        "Registrar"
      ],
      "distinct": false,
      "title": "Antenatal chart",
      "options": {
        "Use the maternity chart": "",
        "Use adult NEWS2 automatically": "Pregnancy needs an approved maternity protocol."
      }
    },
    {
      "roles": [
        "Neonatal nurse",
        "Registrar"
      ],
      "distinct": false,
      "title": "Newborn chart",
      "options": {
        "Chart on the mother’s record": "Keep newborn observations distinct.",
        "Select the newborn record and protocol": ""
      }
    }
  ]
}
