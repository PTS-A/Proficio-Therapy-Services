# Credentialing DOCX Report Submission Format Specification

This guide defines the official Word document (`.docx`) format accepted by the **Reports & Analytics** module (**Weekly Status** and **Monthly Review** tabs).

---

## 1. Key System Rules
- **Weekly vs. Monthly Separation**:
  - Uploading a `.docx` under **Weekly Status** updates **only** the Weekly report view.
  - Uploading a `.docx` under **Monthly Review** updates **only** the Monthly report view.
  - Both tabs maintain separate shared datasets visible to all users who have the **Reports & Analytics** tab enabled.
- **Persistence Until Flush or Replacement**:
  - Once imported (via **Import DOCX** or **Import from System**), the report stays published across all sessions and users until an authorized user with **Flush** permission clicks **Flush Reports** or imports a new `.docx`.
- **Mandatory Date Format (`MM-DD-YYYY`)**:
  - All dates in the document **must** be formatted as `MM-DD-YYYY` (e.g., `11-14-2026`, `09-05-2026`).
  - Leave blank (`—` or empty cell) if a milestone date (such as Approval Date or Effective Date) has not occurred yet.

---

## 2. Recommended Document Structure (Entity -> Insurance -> Clinicians)

You can organize your `.docx` using **either** grouped Entity/Insurance headings above tables **or** a consolidated table with `Entity` and `Insurance` columns (or both together for maximum clarity).

### Headings Pattern (Optional if columns are present)
- `Entity: Ages Learning Solutions, LLC`
- `Insurance: Aetna Behavioral Health`

### Required & Supported Table Columns

| Column Header | Required | Format / Example | Description |
| :--- | :---: | :--- | :--- |
| **Entity** | Yes (or via heading) | `Ages Learning Solutions, LLC` | Legal Healthcare Entity (`Ages Learning Solutions, LLC`, `Proficio Speech Therapy Group, Inc.`, `Child's Play Therapy Center`) |
| **Insurance** (or **Payer**) | Yes (or via heading) | `Aetna Behavioral Health` | Insurance Carrier / Network Plan name |
| **Clinician Name** | Yes | `Jane Doe, BCBA` | Full clinician name & credentials |
| **NPI** | Recommended | `1234567890` | 10-digit National Provider Identifier |
| **Discipline** | Recommended | `ABA`, `Speech`, or `OT` | Clinical discipline |
| **Stage** (or **Status**) | Yes | `Approved`, `Payer Review`, `Application Submitted`, `Overdue`, etc. | Current credentialing pipeline stage |
| **Submitted Date** | Recommended | `09-15-2026` | Date packet was submitted to payer (`MM-DD-YYYY`) |
| **Approval Date** | If approved | `10-28-2026` | Date payer approved application (`MM-DD-YYYY`) |
| **Effective Date** | If effective | `11-01-2026` | Billing / In-Network effective date (`MM-DD-YYYY`) |
| **Next Follow-Up** | Recommended | `11-21-2026` | Scheduled follow-up or recredentialing date (`MM-DD-YYYY`) |
| **Days** | Optional | `14` | Days spent in current stage (numeric) |
| **Notes / Comments** | Yes | `Waiting for Aetna committee review; ticket #4412` | Detailed status narrative, payer portal reference numbers, or action items |

---

## 3. Supported Credentialing Stage Values
The parser maps stage text automatically to the 18 standard system stages:
- `Intake`
- `Documents Pending`
- `Documents Complete`
- `CAQH Pending`
- `PAVE Pending`
- `Application Preparation`
- `Application Submitted`
- `Payer Review`
- `Additional Documents Requested`
- `Correction Required`
- `Resubmitted`
- `Approved`
- `Linking Pending`
- `Linked`
- `Effective`
- `Recredentialing Due`
- `Overdue`
- `Closed / Not Contracted`

---

## 4. Example Layout Inside `.docx`

**Entity:** `Ages Learning Solutions, LLC`  
**Insurance:** `Aetna Behavioral Health`

| Entity | Insurance | Clinician Name | NPI | Discipline | Stage | Submitted Date | Approval Date | Effective Date | Next Follow-Up | Notes / Comments |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Ages Learning Solutions, LLC | Aetna Behavioral Health | Jane Doe, BCBA | 1234567890 | ABA | Approved | 09-15-2026 | 10-28-2026 | 11-01-2026 | 11-01-2029 | Approved on Aetna roster; confirmation #AET-9921 saved. |
| Ages Learning Solutions, LLC | Aetna Behavioral Health | John Smith, RBT | 1987654321 | ABA | Payer Review | 10-20-2026 | | | 11-21-2026 | Awaiting Aetna committee review; follow-up scheduled. |

---

## 5. Permissions Required
- **View Reports**: User must have **Reports & Analytics** checked in their account permissions.
- **Import / Upload DOCX or System Data**: User must have **Add / Import New Docs (DOCX & System)** checked under **Reports & Analytics** in User Provisioning.
- **Flush / Clear Reports**: User must have **Flush / Clear Reports** checked under **Reports & Analytics** in User Provisioning.
