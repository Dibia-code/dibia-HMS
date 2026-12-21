export default {
  "id": "30",
  "name": "Imaging",
  "summary": "Request R31 · contrast study. A critical finding needs closed-loop communication.",
  "outcome": "The responsible clinician has acknowledged the simulated critical result.",
  "steps": [
    {
      "roles": [
        "Scheduler",
        "Radiographer"
      ],
      "distinct": false,
      "title": "Schedule",
      "options": {
        "Match R31, patient and slot": "",
        "Use another patient’s slot record": "Keep the original request identity."
      }
    },
    {
      "roles": [
        "Radiographer"
      ],
      "distinct": false,
      "title": "Screen before study",
      "options": {
        "Assume missing answers mean no risk": "Escalate incomplete screening for clinical review.",
        "Verify pregnancy, contrast allergy and kidney assessment": ""
      }
    },
    {
      "roles": [
        "Radiographer"
      ],
      "distinct": false,
      "title": "Store study",
      "options": {
        "Use restricted image archive": "",
        "Save to public photos": "Keep images private and off personal devices."
      }
    },
    {
      "roles": [
        "Radiologist"
      ],
      "distinct": false,
      "title": "Report",
      "options": {
        "Publish an unsigned draft": "A qualified reviewer signs the report.",
        "Sign report and flag urgent finding": ""
      }
    },
    {
      "roles": [
        "Registrar",
        "Consultant"
      ],
      "distinct": false,
      "title": "Critical result",
      "options": {
        "Acknowledge and record follow-up": "",
        "Dismiss silently": "Keep urgent alerts open until acknowledged."
      }
    }
  ]
}
