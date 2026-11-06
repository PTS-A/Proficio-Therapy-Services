# Application Enhancement, Bug Fixes & Automation Implementation Plan

## Executive Summary
This implementation plan establishes the architectural blueprint for upgrading the existing **Proficio Therapy Services (CRED SOFT)** application. The system will be enhanced across all 15 operational project parts with zero disruption to existing business logic, authentication, or live database records.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> The following key decisions have been aligned based on project requirements and design analysis:
> 
> - **DOCX Parser Architecture**: Selected `mammoth` client-side browser library for deterministic text, heading, and table extraction without relying on paid AI APIs.
> - **Date Display in Insurance Matrix**: Replaced the legacy Expiry Date column with **Recredentialing Date** across matrix views and trackers while safely preserving underlying historical date properties.
> - **Shared Clinic Locations**: Implemented junction relationship (`clinic_entity_locations`) to allow clinics to associate with multiple legal entities (AGES, Proficio Speech, Child's Play) without data duplication.
> - **Staff Disciplines Standardization**: Explicitly standardizing on `BCBA`, `BT`, `RBT`, `PS`, `SLP`, and `OT`. Confirmed that `ASRPT` is an obsolete visual element that will be removed and purged, not treated as a discipline.
> - **Reports View Preservation**: Keeping the established Reports UI and layout intact while introducing clean multi-select filters, rich comment threads with author attribution, and automated DOCX report population with before/after diff review.

---

## 1. Overview & Core Concept
- **System Goal**: Provide a multi-entity credentialing operations platform for ABA, Speech, and Occupational Therapy across AGES Learning Solutions LLC, Proficio Speech Therapy Group INC, and Child's Play Therapy Services PC.
- **Core Problem Addressed**: Elimination of entity-assignment misallocations (e.g. BCBAs incorrectly defaulting to Child's Play or uploads defaulting to Speech), inconsistent Supabase persistence, upload effective-date confusion, and fragmented filter state.
- **Operational Value**: Full end-to-end synchronization from staff onboarding $\to$ insurance matrix $\to$ automated DOCX report ingestion $\to$ Resend email reminders $\to$ Supabase PostgreSQL.

---

## 2. User Experience & Visual Design
Following the **Universal Frontend Design Constitution** and **SaaS & Dashboard Guidelines**:
- **Visual Identity**: Clean professional clinical healthcare administration palette (Navy `#2B4C9D`, Dark Slate `#0F172A`, Crisp White `#FFFFFF`, Emerald `#16A34A` for approved states, Amber `#D97706` for pending reviews, Rose `#DC2626` for action required).
- **Anti-Slop Discipline**:
  - Zero decorative pill clusters; metadata uses clean text with typographic separators (`·`).
  - No code comments in headings (`// 01_`), no fake telemetry tickers, and no artificial scoring.
  - Interactive filters use clean segmented controls and clear multi-select dropdowns with search.
- **Insurance Matrix Experience**:
  - Horizontal scrollable grid with clinical staff rows, discipline-specific insurance columns (ABA, Speech, OT), and inline cell status chips (`Yes`, `No`, `Pending`).
  - Clickable status cells with quick-comment modals displaying author, timestamp, and audit trail.
  - One-click reminder button opening an email modal with Resend delivery preview.
- **DOCX Ingestion Review Experience**:
  - Two-stage ingestion workflow: DOCX Upload $\to$ Extracted Field & Entity Review Table $\to$ User Confirmation $\to$ Supabase Persistence.

---

## 3. Key Product Decisions & Architectural Strategy

### Architecture & Component Diagram
```
┌────────────────────────────────────────────────────────────────────────┐
│                   React 19 Frontend (SPA on Vite)                      │
├────────────────────────────────────────────────────────────────────────┤
│  Top Navigation Header: Entity Selector · Tabs · Profile · Bell        │
│                                                                        │
│  ┌───────────────────────┐ ┌────────────────────────────────────────┐  │
│  │ Multi-Select Filters  │ │ Ingestion Hub & DOCX Parser (mammoth)  │  │
│  │ Discipline (6)        │ │ Headings · Tables · Dates · Comments   │  │
│  │ Specialisation        │ └────────────────────────────────────────┘  │
│  │ Entities (3)          │ ┌────────────────────────────────────────┐  │
│  │ Clinics · Insurances  │ │ Insurance Matrix & Reminder Dispatch   │  │
│  │ Statuses (Multi)      │ │ Staff Rows · Payer Cols · Resend API   │  │
│  └───────────────────────┘ └────────────────────────────────────────┘  │
│                                                                        │
│  ┌───────────────────────┐ ┌────────────────────────────────────────┐  │
│  │ Reports View          │ │ Staff Directory & Provider Master      │  │
│  │ Multi-select filters  │ │ Entity Validation · NPI Exemption      │  │
│  │ Hierarchical Comments │ │ Shared Clinic Relationships            │  │
│  └───────────────────────┘ └────────────────────────────────────────┘  │
├────────────────────────────────────────────────────────────────────────┤
│           Supabase Client & Database Bridge (lib/supabase.ts)          │
└────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                Supabase PostgreSQL (Remote Cloud DB)                   │
├────────────────────────────────────────────────────────────────────────┤
│  Tables:                                                               │
│  • entities · locations · clinic_entity_locations (Junction)           │
│  • payers · providers · clinical_staff · credentialing_records         │
│  • report_comments · upload_history · automation_executions            │
│  • audit_logs (tamper-resistant with PL/pgSQL immutability trigger)    │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Phased Implementation Roadmap

### Phase 1: Database Schema & Relational Alignment (Supabase)
- **Shared Clinic Locations**: Create migration for `clinic_entity_locations` junction table (`location_id`, `entity_id`, `is_primary`, `created_at`) with foreign keys to `locations` and `entities`. Seed existing location entity mappings.
- **NPI Exemption Fields**: Ensure `providers` and `clinical_staff` tables support `npi_required` (boolean), `npi_exemption_reason` (text), `npi_override_by` (text), and `npi_override_at` (timestamptz).
- **Report Comments Table**: Implement `report_comments` table storing `report_id`, `provider_id`, `payer_id`, `location_id`, `comment_type`, `comment_text`, `author_id`, `author_name`, `author_email`, `created_at`, `updated_at`.
- **Upload History Table**: Implement `upload_history` tracking file name, uploader email, effective date, entity ID, record counts (total, new, updated, skipped), validation warnings, and raw JSON snapshot.

### Phase 2: Global Multi-Select Filter System
- **Filter State Refactoring**: Upgrade `FilterState` across context and components from single-value to array types:
  ```typescript
  interface GlobalMultiFilterState {
    disciplines: ('BCBA' | 'BT' | 'RBT' | 'PS' | 'SLP' | 'OT')[];
    specializations: string[];
    entityIds: string[];
    locationIds: string[];
    payerIds: string[];
    stages: string[];
    statusCategories: string[];
    searchQuery: string;
  }
  ```
- **Discipline Standardisation**: Standardize supported disciplines strictly to `BCBA`, `BT`, `RBT`, `PS`, `SLP`, and `OT`. Eradicate all legacy mentions and UI containers of `ASRPT`.
- **Searchable Multi-Select UI Component**: Implement a reusable multi-select dropdown with checkbox selection, item search, selected count badges, and "Clear All" affordance.

### Phase 3: Staff & Clinician Management Bug Fixes
- **Entity Assignment Root-Cause Fix**:
  - Audit and fix `ProviderMaster.tsx` and `CredentialingContext.tsx` where new BCBAs were coerced to Child's Play (`ent-3`).
  - Enforce explicit user-selected `primaryEntityId` and `entityIds` in the creation payload, removing hardcoded fallback branches.
  - Implement entity validation asserting that selected `entityId` exists in the `entities` table before committing.
- **Instant Synchronization**: Ensure new clinician creation instantly updates `providers`, `clinical_staff`, `credentialing_records`, and context KPI calculations without page reloads.

### Phase 4: Data Upload System & Effective Date Extraction
- **Effective Date Parsing**: Decouple file upload timestamp from record effective date. Parse explicit effective date columns (`Effective Date`, `Effective`, `Start Date`, `Credentialing Date`) across varying formats (`MM/DD/YYYY`, `YYYY-MM-DD`, Excel serial dates).
- **Entity Detection Logic**: Resolve uploaded entity from file contents (matching legal names and DBAs) instead of defaulting to Speech Therapy (`ent-pstg-inc`). Provide manual fallback selector when detection confidence is low.
- **Upload Preview & History**: Build a preview diff modal displaying New Records, Proposed Updates to Existing Records, Duplicates, and Missing Fields before user confirms the import.

### Phase 5: Clinic Locations Enhancement
- **Interface Streamlining**: Remove redundant sub-tabs in `LocationsMaster.tsx` and simplify the layout.
- **Shared Locations UI**: Add multi-entity checkbox selector to the Location Add/Edit modal. Updating an entity association will update the junction table without creating duplicate physical location records.
- **Entity & Clinic Filtering**: Add Entity and Clinics-only filter toggles with synchronized counts.

### Phase 6: Insurance Matrix Revamp & Reminders
- **Discipline-Specific Insurance Partitioning**: Group payers by discipline (`ABA`, `Speech`, `OT`) based on their covered service types and contracts.
- **Staff-by-Payer Matrix Grid**:
  - Rows: Clinical staff members (filtered by discipline and entity).
  - Columns: Active insurance payers for that discipline.
  - Cells: Status badge (`Yes` / `No` / `Pending`) with comment preview tooltip.
- **Cell Actions & Inline Comments**: Allow authorized users to change status, enter/edit comments, and view change logs (who changed it, timestamp).
- **Recredentialing Date Integration**: Replace the legacy Expiry Date field with editable Recredentialing Date in the matrix and staff drawers.
- **Resend Reminder Dispatch**:
  - Cell reminder action identifies clinician, payer, and configured recipient.
  - Dispatches email via server-side `/api/automations/test-send` or `/api/aesas/reminders/send`.
  - Records delivery in `automation_executions` and displays confirmation toast.

### Phase 7: NPI Exemption & Override System
- **Exemption Logic**:
  - Add `npiRequired: boolean` (Yes/No toggle) to provider profile.
  - When `npiRequired === false`: require exemption reason, suppress NPI overdue warnings, and display "Not Required".
  - When `npiRequired === true`: enforce standard 10-digit Luhn algorithm check and normal overdue milestones.
- **Manual Override Audit**: Allow administrators to override overdue status, logging override actor, timestamp, reason, and prior status into `audit_logs`.

### Phase 8: Reports Module Preservation & Comment System
- **Preserve Established Layout**: Keep the current Reports layout, KPIs, executive summary cards, and monthly/weekly tabs.
- **Reports Multi-Select Filters**: Embed dedicated multi-select controls (Discipline, Specialisation, Entity, Clinic, Insurance, Status, Clinician, and Date Range).
- **Hierarchical Comments**: Implement comment drawer/thread supporting General, Insurance-specific, Clinician-specific, and Payer-escalation comments with timestamp and author metadata.

### Phase 9: Open-Source DOCX Extraction & Population
- **Deterministic Extraction Pipeline**:
  - Install `mammoth` browser library.
  - Parse document headings, paragraphs, bullet lists, and tables.
  - Extract discipline, reporting period, preparer, payers, clinician names, clinics, submission dates, effective dates, expected completion dates, and narrative updates.
  - Classify credentialing stages into the 18 standardized statuses (Application Submitted, In Process, Group Linking Pending, etc.).
- **Review & Match Modal**: Present extracted records against existing Supabase database records with similarity matching, allowing user corrections prior to committing.

### Phase 10: Submission Mode & Persistence Hardening
- **Submission Mode Data Flow**: Fix payload mapping between UI, context, and Supabase so changes to Payer Submission Method (`Online Portal`, `Availity`, `Email Direct`, `Paper Mail`) persist permanently to `payers` and `credentialing_records`.
- **Supabase Persistence Verification**: Ensure all mutators in `databaseBridge.ts` and `supabase.ts` await remote operations, log audit events, handle foreign-key constraints, and provide user feedback.

---

## 5. Verification & Testing Protocol
1. **Multi-Select Filters**: Select multiple disciplines (e.g. `BCBA` + `SLP`) and entities simultaneously; verify accurate record intersection.
2. **Staff Creation & Entity Test**: Create a new BCBA under AGES (`ent-1`) and another under Child's Play (`ent-3`); verify correct entity retention across Dashboard, Staff Hub, and Supabase.
3. **DOCX Parsing Test**: Upload sample credentialing DOCX report; verify zero paid API calls, correct extraction of dates, clinicians, payers, and comments into the review modal.
4. **Insurance Matrix Test**: Toggle status to `Pending`, add comment, send reminder email; verify Resend execution log creation and persistent comment history.
5. **NPI Exemption Test**: Set BT NPI Required to `No`; verify exclusion from NPI overdue alerts while preserving other credential deadlines.
6. **Code Quality**: Verify via `compile_applet` and `lint_applet` with 0 TypeScript/build errors.
