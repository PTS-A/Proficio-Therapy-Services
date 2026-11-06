# CRED SOFT — DOCX Status Report Formatting & Intake Manual
**Document Reference:** `DOCX-INTAKE-GUIDE-v2.4`  
**Target Parser Engine:** Client-Side Mammoth Browser Pipeline (Zero Paid AI Dependencies)  
**Applicable Platform:** CRED SOFT Healthcare Credentialing Platform (Proficio Therapy Services / AGES / PSTG / CPTS)

---

## 1. PURPOSE AND SCOPE

This manual defines the structural and typographical formatting requirements for Microsoft Word (`.docx`) credentialing status reports.

CRED SOFT utilizes a high-performance, deterministic parser powered by **Mammoth.js**. This parser extracts clinician credentialing updates, payer contract progression, effective dates, and recredentialing deadlines directly in the browser with **zero data transmission to third-party AI APIs**, preserving full HIPAA compliance.

To guarantee 100% extraction accuracy, status reports must adhere to the table structures, headings, and data conventions outlined below.

---

## 2. GENERAL DOCUMENT RULES

1. **File Format:** Save strictly as a standard Microsoft Word Document (`.docx`). Do not upload legacy `.doc` or password-protected files.
2. **Tabular Structure:** All structured updates must reside within a standard Microsoft Word **Table**. Free-form text outside of tables will be scanned for global metadata (e.g. reporting period, entity name) but will not generate credentialing records.
3. **No Merged Header Cells:** Ensure the table header row has unmerged, discrete cells matching each column.
4. **Header Row Repetition:** A single header row at the top of the table is recommended.
5. **Clean Text:** Avoid embedded macros, active ActiveX controls, or nested sub-tables within cells.

---

## 3. RECOMMENDED TABLE COLUMN HEADERS

The deterministic parser recognizes standard clinical credentialing column synonyms. Use the following standard column headers:

| Field | Standard Header Name | Recognized Header Aliases | Required? |
| :--- | :--- | :--- | :--- |
| **Clinician Name** | `Clinician Name` | `Provider`, `Clinical Staff`, `Employee Name`, `Clinician` | **Yes** |
| **NPI** | `NPI` | `National Provider Identifier`, `NPI Number`, `Individual NPI` | Recommended |
| **Discipline** | `Discipline` | `Service Line`, `Discipline / Role`, `Credential`, `Type` | Recommended |
| **Insurance Payer** | `Insurance Payer` | `Payer`, `Health Plan`, `Network`, `Insurance Provider` | **Yes** |
| **Credentialing Stage** | `Status / Stage` | `Credentialing Status`, `Current Stage`, `Payer Status`, `State` | **Yes** |
| **Effective Date** | `Effective Date` | `Date of Approval`, `Contract Effective Date`, `Active Billing Date` | Optional |
| **Recredentialing Date** | `Recredentialing Date` | `Recred Date`, `Due Date`, `Cycle Expiration`, `Expiration Date` | Optional |
| **Comments / Audit Notes**| `Comments` | `Notes`, `Status Notes`, `Follow-up Notes`, `Action Items` | Optional |

---

## 4. ACCEPTED VALUES & DATA FORMATS

### A. Staff Disciplines
Use standard discipline codes or full professional titles:
- `BCBA` — Board Certified Behavior Analyst
- `BT` — Behavior Technician
- `RBT` — Registered Behavior Technician
- `PS` — Program Supervisor
- `SLP` — Speech-Language Pathologist
- `OT` — Occupational Therapist / OTR/L

*(Note: "ASRPT" is deprecated and should not be used as a discipline).*

### B. Standardized Workflow Stages
The parser automatically normalizes common synonyms to CRED SOFT's 18 standard stages:

| Target CRED SOFT Stage | Accepted Keywords & Synonyms |
| :--- | :--- |
| **Approved** | `Approved`, `Effective`, `Contracted`, `Active Billing`, `Credentialed`, `Participating` |
| **Linked** | `Linked`, `Roster Linked`, `Rendering Linked`, `Group TIN Linked` |
| **Linking Pending** | `Linking Pending`, `Pending Link`, `Awaiting Linking` |
| **Payer Review** | `Payer Review`, `Under Review`, `Committee Review`, `In Review`, `Panel Review` |
| **Application Submitted** | `Submitted`, `Application Submitted`, `Sent to Payer`, `Filed` |
| **Resubmitted** | `Resubmitted`, `Re-submitted`, `Second Submission` |
| **Additional Documents Requested** | `Additional Documents`, `ADR`, `Docs Requested`, `RFI`, `More Info Needed` |
| **Correction Required** | `Correction Required`, `Discrepancy`, `Signature Needed`, `Action Required` |
| **CAQH Pending** | `CAQH Pending`, `Reattestation Due`, `CAQH Attestation`, `ProView Review` |
| **PAVE Pending** | `PAVE Pending`, `PAVE Portal`, `Medi-Cal Pending`, `DHCS Review` |
| **Documents Complete** | `Documents Complete`, `File Complete`, `Docs Verified` |
| **Documents Pending** | `Documents Pending`, `Awaiting W9`, `Missing License`, `Docs Needed` |
| **Application Preparation** | `Application Preparation`, `Preparing Packet`, `Intake Processing` |
| **Intake** | `Intake`, `New Intake`, `Onboarding` |
| **Overdue** | `Overdue`, `Past SLA`, `Escalated Overdue`, `TAT Exceeded` |
| **Recredentialing Due** | `Recredentialing Due`, `Recred Due`, `Cycle Renewal`, `Recertification` |
| **Closed / Not Contracted** | `Closed / Not Contracted`, `Denied`, `Rejected`, `Terminated` |

### C. Date Formatting
Dates must represent the **actual event or effective date**, never the date of document upload:
- Standard ISO: `YYYY-MM-DD` (e.g., `2026-11-01`)
- Standard US: `MM/DD/YYYY` (e.g., `11/01/2026`)
- Written: `November 1, 2026`

---

## 5. REALISTIC NON-CONFIDENTIAL DOCUMENT EXAMPLE

Below is an exact example of how a status report document should be structured:

### Document Title:
# Proficio Therapy Services — Weekly Credentialing Status Report
**Reporting Period:** Week 45 • Current Year 2026  
**Legal Entity:** AGES Learning Solutions, Inc. (ABA Service Line)  
**Prepared By:** Specialist Jane Smith  

### Status Update Table:

| Clinician Name | NPI | Discipline | Insurance Payer | Status / Stage | Effective Date | Recredentialing Date | Comments |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Sarah Jenkins, BCBA** | 1982736450 | BCBA | Aetna CA | Approved | 2026-10-15 | 2029-10-15 | Initial commercial panel approval letter received. |
| **David Miller, BCBA** | 1827394012 | BCBA | Blue Shield of CA | Approved | 2026-10-22 | 2029-10-22 | Par status active. Group rendering confirmed. |
| **Elena Rodriguez, RBT** | 1293847561 | RBT | Valley Health Plan | Application Submitted | — | — | Packet uploaded to provider portal with 40-hr certificate. |
| **Marcus Vance, BCBA** | 1728394056 | BCBA | UHC | Additional Documents Requested | — | — | UHC credentialing coordinator requested updated W-9. |
| **Amanda Chang, SLP** | 1485920391 | SLP | Magellan | Payer Review | — | — | Committee review scheduled for November 12. |
| **Kevin Patel, BCBA** | 1938472019 | BCBA | Medi-Cal (Pave) | PAVE Pending | — | — | Application in DHCS queue awaiting final verification. |

---

## 6. IN-APP MANUAL CORRECTION WORKFLOW

When uploading a `.docx` file into **Reports -> Upload & Templates -> Import DOCX**:
1. The parser reads the file client-side using Mammoth.
2. The **Review & Manual Correction Modal** appears before any changes are written to the database.
3. Every cell (Clinician Name, Payer Name, Stage, Effective Date, Recredentialing Date, Comments) is directly editable.
4. You may add extra rows or delete rows if necessary.
5. Clicking **Confirm & Apply Updates to Supabase** commits the verified data safely to the database.
