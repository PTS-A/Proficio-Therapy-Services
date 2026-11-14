import React, { useState, useMemo } from 'react';
import { useCredentialing } from '../../context/CredentialingContext';
import { Payer, PayerType, PayerContact, PayerPortal, PayerEligibilityRule } from '../../types';
import { EntityInsuranceConfiguration } from './EntityInsuranceConfiguration';
import { PayerCsvImportModal } from './PayerCsvImportModal';
import { formatDateMMDDYYYY, getTodayMMDDYYYY } from '../../utils/dateFormat';
import { 
  AlertCircle, 
  Building, 
  Clock, 
  Edit3, 
  ExternalLink, 
  FileCheck, 
  Globe, 
  Mail, 
  Phone, 
  Plus, 
  Search, 
  ShieldCheck, 
  Trash2, 
  X,
  Users,
  CheckCircle2,
  Check,
  Table,
  Layers,
  Upload,
  History,
  FileSpreadsheet,
  AlertTriangle,
  Lock,
  ChevronDown,
  ChevronUp,
  Save,
  RotateCcw,
  Unlock
} from 'lucide-react';
import {
  isCatalightPayer,
  isPermittedCatalightSpecialization,
  getCatalightRestrictionMessage,
  ALL_CATALIGHT_SPECIALIZATION_OPTIONS
} from '../../utils/catalightRestriction';
import { CatalightLockModal } from '../insurance/CatalightLockModal';
import { canUserEdit } from '../../utils/rbac';
import { saveDocument, logAuditEvent } from '../../lib/databaseBridge';

interface PayerMasterProps {
  onSelectPayerApplications?: (payerId: string) => void;
}

export const PayerMaster: React.FC<PayerMasterProps> = ({ onSelectPayerApplications }) => {
  const [viewMode, setViewMode] = useState<'directory' | 'entity_config'>('directory');
  const { 
    payers, 
    records, 
    providers, 
    entities, 
    currentUser,
    currentAccount,
    addPayer, 
    updatePayer, 
    deletePayer,
    updateProviderCredentialing,
    catalightLockConfig,
    updateCatalightLockConfig,
    addToast
  } = useCredentialing();

  const [isCatalightLockModalOpen, setIsCatalightLockModalOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<PayerType | 'All'>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Legacy'>('All');
  const [selectedPayerId, setSelectedPayerId] = useState<string>(payers[0]?.id || '');
  
  // Modals state
  const [isEditPayerModalOpen, setIsEditPayerModalOpen] = useState(false);
  const [editingPayer, setEditingPayer] = useState<Payer | null>(null);
  const [isCsvImportOpen, setIsCsvImportOpen] = useState(false);

  // Contact Modal
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<PayerContact | null>(null);
  const [contactForm, setContactForm] = useState({
    name: '',
    role: '',
    title: '',
    email: '',
    phone: '',
    department: '',
    isPrimary: false,
    additionalEmails: '',
    additionalPhones: '',
  });

  // Portal Modal
  const [isPortalModalOpen, setIsPortalModalOpen] = useState(false);
  const [editingPortal, setEditingPortal] = useState<PayerPortal | null>(null);
  const [portalForm, setPortalForm] = useState({
    name: '',
    category: 'Main Portal',
    url: '',
    notes: '',
  });

  // Eligibility Rule Modal
  const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<PayerEligibilityRule | null>(null);
  const [ruleForm, setRuleForm] = useState({
    entityId: 'ent-1',
    discipline: 'ABA',
    state: 'CA',
    isActive: true,
    notes: '',
  });
  const [ruleModalError, setRuleModalError] = useState<string | null>(null);

  // Audit history expansion
  const [showAuditHistory, setShowAuditHistory] = useState(false);

  // Employee roster filter per insurance
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [employeeStatusFilter, setEmployeeStatusFilter] = useState<'all' | 'approved' | 'review' | 'not_enrolled'>('all');
  const [isTogglingEmployee, setIsTogglingEmployee] = useState<string | null>(null);

  // Main Payer Edit Form
  const [payerFormData, setPayerFormData] = useState({
    name: '',
    code: '',
    type: 'Commercial' as PayerType,
    status: 'Active' as 'Active' | 'Inactive' | 'Legacy',
    submissionMethod: 'Online Portal',
    portalUrl: '',
    averageTatDays: 60,
    followUpCadenceDays: 10,
    recredentialingCycleDays: 1095,
    requiresPave: false,
    requiresCaqh: true,
    requiresMedicaidId: false,
    statesServed: ['CA'],
    credentialingInstructions: '',
    notes: '',
  });

  const filteredPayers = useMemo(() => {
    return payers.filter((p) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = p.name.toLowerCase().includes(q);
        const matchType = p.type.toLowerCase().includes(q);
        const matchCode = (p.code || p.id).toLowerCase().includes(q);
        if (!matchName && !matchType && !matchCode) return false;
      }
      if (typeFilter !== 'All' && p.type !== typeFilter) return false;
      if (statusFilter !== 'All') {
        const pStatus = p.status || (p.active ? 'Active' : 'Legacy');
        if (statusFilter === 'Active' && pStatus === 'Legacy') return false;
        if (statusFilter === 'Legacy' && pStatus !== 'Legacy') return false;
      }
      return true;
    });
  }, [payers, searchQuery, typeFilter, statusFilter]);

  const activePayer = payers.find((p) => p.id === selectedPayerId) || filteredPayers[0] || payers[0];

  const handleOpenAdd = () => {
    setEditingPayer(null);
    setPayerFormData({
      name: '',
      code: `PAYER-${Date.now().toString().slice(-4)}`,
      type: 'Commercial',
      status: 'Active',
      submissionMethod: 'Online Portal',
      portalUrl: 'https://www.availity.com',
      averageTatDays: 60,
      followUpCadenceDays: 7,
      recredentialingCycleDays: 1095,
      requiresPave: false,
      requiresCaqh: true,
      requiresMedicaidId: false,
      statesServed: ['CA'],
      credentialingInstructions: '',
      notes: '',
    });
    setIsEditPayerModalOpen(true);
  };

  const handleOpenEdit = (p: Payer) => {
    setEditingPayer(p);
    setPayerFormData({
      name: p.name,
      code: p.code || p.id.toUpperCase().replace('PYR-', 'PAYER-'),
      type: p.type,
      status: p.status || (p.active ? 'Active' : 'Legacy'),
      submissionMethod: p.submissionMethod,
      portalUrl: p.portalUrl || '',
      averageTatDays: p.averageTatDays,
      followUpCadenceDays: p.followUpCadenceDays,
      recredentialingCycleDays: p.recredentialingCycleDays || 1095,
      requiresPave: Boolean(p.requiresPave),
      requiresCaqh: Boolean(p.requiresCaqh),
      requiresMedicaidId: Boolean(p.requiresMedicaidId),
      statesServed: p.statesServed || ['CA'],
      credentialingInstructions: p.credentialingInstructions || '',
      notes: p.notes || '',
    });
    setIsEditPayerModalOpen(true);
  };

  const handleSavePayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payerFormData.name.trim()) return;

    const isCatalight = isCatalightPayer(payerFormData.name);

    if (editingPayer) {
      const catalightNote = getCatalightRestrictionMessage(catalightLockConfig);
      const updated: Partial<Payer> = {
        ...payerFormData,
        active: payerFormData.status === 'Active',
        notes: isCatalight ? catalightNote : payerFormData.notes,
        credentialingInstructions: isCatalight ? catalightNote : payerFormData.credentialingInstructions,
      };

      const auditEntry = {
        id: `audit-${Date.now()}`,
        payerId: editingPayer.id,
        field: 'payer_details_updated',
        oldValue: { name: editingPayer.name, status: editingPayer.status, tat: editingPayer.averageTatDays },
        newValue: { name: payerFormData.name, status: payerFormData.status, tat: payerFormData.averageTatDays },
        changedBy: currentUser?.email || 'admin@ageslearningsolutions.com',
        changedAt: new Date().toISOString(),
      };

      const finalAudit = [...(editingPayer.auditHistory || []), auditEntry];

      await updatePayer(editingPayer.id, { ...updated, auditHistory: finalAudit });

      // Persist to Supabase
      await saveDocument('payers', editingPayer.id, {
        ...editingPayer,
        ...updated,
        auditHistory: finalAudit,
      });

      await logAuditEvent({
        action: 'UPDATE',
        actor_email: currentUser?.email || 'admin@ageslearningsolutions.com',
        table_name: 'payers',
        record_id: editingPayer.id,
        new_values: updated,
      });

      addToast(`Updated ${payerFormData.name} in Supabase and system directory.`, 'success');
    } else {
      const created = addPayer({
        ...payerFormData,
        isApproved: true,
        active: payerFormData.status === 'Active',
        contacts: [],
        portals: [
          {
            id: `portal-${Date.now()}`,
            name: `${payerFormData.name} Portal`,
            category: 'Main Portal',
            url: payerFormData.portalUrl || 'https://www.availity.com',
          },
        ],
        requiredDocuments: ['State Professional License', 'W-9 Form', 'COI', 'CAQH ProView Attestation'],
        requiredDocumentTypes: ['State Professional License', 'W-9 Form', 'COI', 'CAQH ProView Attestation'],
        requiredFields: ['NPI', 'CAQH ID', 'Tax ID'],
        eligibilityRules: [],
        auditHistory: [
          {
            id: `audit-${Date.now()}`,
            payerId: `pyr-${Date.now()}`,
            field: 'payer_created',
            oldValue: null,
            newValue: 'Payer created manually by administrator',
            changedBy: currentUser?.email || 'admin@ageslearningsolutions.com',
            changedAt: new Date().toISOString(),
          },
        ],
      });
      setSelectedPayerId(created.id);
      addToast(`Created new insurance payer ${created.name} in Supabase.`, 'success');
    }

    setIsEditPayerModalOpen(false);
  };

  // Contacts handlers
  const handleOpenAddContact = () => {
    setEditingContact(null);
    setContactForm({
      name: '',
      role: 'Provider Relations Representative',
      title: 'Credentialing Specialist',
      email: '',
      phone: '',
      department: 'Enrollment & Contracting',
      isPrimary: (activePayer?.contacts || []).length === 0,
      additionalEmails: '',
      additionalPhones: '',
    });
    setIsContactModalOpen(true);
  };

  const handleOpenEditContact = (c: PayerContact) => {
    setEditingContact(c);
    setContactForm({
      name: c.name,
      role: c.role,
      title: c.title || '',
      email: c.email,
      phone: c.phone,
      department: c.department || c.portalOrDept || '',
      isPrimary: Boolean(c.isPrimary),
      additionalEmails: (c.additionalEmails || []).join(', '),
      additionalPhones: (c.additionalPhones || []).join(', '),
    });
    setIsContactModalOpen(true);
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePayer || !contactForm.name.trim()) return;

    const addlEmails = contactForm.additionalEmails
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    const addlPhones = contactForm.additionalPhones
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    let updatedContacts = [...(activePayer.contacts || [])];

    if (editingContact) {
      updatedContacts = updatedContacts.map((c) => {
        if (c.id === editingContact.id) {
          return {
            ...c,
            name: contactForm.name.trim(),
            role: contactForm.role.trim(),
            title: contactForm.title.trim(),
            email: contactForm.email.trim(),
            phone: contactForm.phone.trim(),
            department: contactForm.department.trim(),
            isPrimary: contactForm.isPrimary,
            additionalEmails: addlEmails,
            additionalPhones: addlPhones,
          };
        }
        if (contactForm.isPrimary) {
          return { ...c, isPrimary: false };
        }
        return c;
      });
    } else {
      const newContact: PayerContact = {
        id: `cnt-${Date.now()}`,
        name: contactForm.name.trim(),
        role: contactForm.role.trim(),
        title: contactForm.title.trim(),
        email: contactForm.email.trim(),
        phone: contactForm.phone.trim(),
        department: contactForm.department.trim(),
        isPrimary: contactForm.isPrimary,
        additionalEmails: addlEmails,
        additionalPhones: addlPhones,
      };

      if (contactForm.isPrimary) {
        updatedContacts = updatedContacts.map((c) => ({ ...c, isPrimary: false }));
      }
      updatedContacts.push(newContact);
    }

    const updatedPayer = { ...activePayer, contacts: updatedContacts };
    await updatePayer(activePayer.id, { contacts: updatedContacts });
    await saveDocument('payers', activePayer.id, updatedPayer);
    addToast(`Saved contact for ${activePayer.name}.`, 'success');
    setIsContactModalOpen(false);
  };

  const handleDeleteContact = async (contactId: string) => {
    if (!activePayer) return;
    if (!confirm('Are you sure you want to remove this contact person?')) return;

    const updatedContacts = (activePayer.contacts || []).filter((c) => c.id !== contactId);
    const updatedPayer = { ...activePayer, contacts: updatedContacts };
    await updatePayer(activePayer.id, { contacts: updatedContacts });
    await saveDocument('payers', activePayer.id, updatedPayer);
    addToast('Contact person removed.', 'info');
  };

  // Portal handlers
  const handleOpenAddPortal = () => {
    setEditingPortal(null);
    setPortalForm({
      name: `${activePayer?.name || ''} Portal`,
      category: 'Main Portal',
      url: 'https://',
      notes: '',
    });
    setIsPortalModalOpen(true);
  };

  const handleOpenEditPortal = (portal: PayerPortal) => {
    setEditingPortal(portal);
    setPortalForm({
      name: portal.name,
      category: portal.category,
      url: portal.url,
      notes: portal.notes || '',
    });
    setIsPortalModalOpen(true);
  };

  const handleSavePortal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePayer || !portalForm.url.trim()) return;

    let updatedPortals = [...(activePayer.portals || [])];

    if (editingPortal) {
      updatedPortals = updatedPortals.map((p) => {
        if (p.id === editingPortal.id) {
          return {
            ...p,
            name: portalForm.name.trim(),
            category: portalForm.category,
            url: portalForm.url.trim(),
            notes: portalForm.notes.trim(),
          };
        }
        return p;
      });
    } else {
      updatedPortals.push({
        id: `portal-${Date.now()}`,
        name: portalForm.name.trim() || `${activePayer.name} ${portalForm.category}`,
        category: portalForm.category,
        url: portalForm.url.trim(),
        notes: portalForm.notes.trim(),
      });
    }

    const updatedPayer = { ...activePayer, portals: updatedPortals };
    await updatePayer(activePayer.id, { portals: updatedPortals });
    await saveDocument('payers', activePayer.id, updatedPayer);
    addToast(`Saved portal URL for ${activePayer.name}.`, 'success');
    setIsPortalModalOpen(false);
  };

  const handleDeletePortal = async (portalId: string) => {
    if (!activePayer) return;
    if (!confirm('Are you sure you want to remove this portal URL?')) return;

    const updatedPortals = (activePayer.portals || []).filter((p) => p.id !== portalId);
    const updatedPayer = { ...activePayer, portals: updatedPortals };
    await updatePayer(activePayer.id, { portals: updatedPortals });
    await saveDocument('payers', activePayer.id, updatedPayer);
    addToast('Portal website removed.', 'info');
  };

  // Eligibility Rules Handlers
  const handleOpenAddRule = () => {
    setEditingRule(null);
    setRuleModalError(null);
    setRuleForm({
      entityId: entities[0]?.id || 'ent-1',
      discipline: 'ABA',
      state: 'CA',
      isActive: true,
      notes: '',
    });
    setIsRuleModalOpen(true);
  };

  const handleOpenEditRule = (rule: PayerEligibilityRule) => {
    setEditingRule(rule);
    setRuleModalError(null);
    setRuleForm({
      entityId: rule.entityId,
      discipline: rule.discipline,
      state: rule.state,
      isActive: rule.isActive,
      notes: rule.notes || '',
    });
    setIsRuleModalOpen(true);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePayer) return;

    // Editable Catalight Specialization Restriction
    if (isCatalightPayer(activePayer.name) && catalightLockConfig.lockEnabled) {
      const ruleAllowed =
        (ruleForm.discipline === 'ABA' &&
          catalightLockConfig.allowedSpecializations.some((s) => ['PS', 'BT', 'RBT', 'BCBA', 'ABA'].includes(s))) ||
        (ruleForm.discipline === 'Speech' &&
          catalightLockConfig.allowedSpecializations.some((s) => ['SLP', 'SLPA'].includes(s))) ||
        (ruleForm.discipline === 'OT' &&
          catalightLockConfig.allowedSpecializations.some((s) => ['OT', 'OTR/L', 'COTA'].includes(s)));
      if (!ruleAllowed) {
        setRuleModalError(getCatalightRestrictionMessage(catalightLockConfig));
        return;
      }
    }

    const targetEntity = entities.find((ent) => ent.id === ruleForm.entityId);
    const entityName = targetEntity?.dba || targetEntity?.legalName || 'Entity';

    let updatedRules = [...(activePayer.eligibilityRules || [])];

    if (editingRule) {
      updatedRules = updatedRules.map((r) => {
        if (r.id === editingRule.id) {
          return {
            ...r,
            entityId: ruleForm.entityId,
            entityName,
            discipline: ruleForm.discipline,
            state: ruleForm.state,
            isActive: ruleForm.isActive,
            notes: ruleForm.notes.trim(),
            updatedAt: new Date().toISOString(),
          };
        }
        return r;
      });
    } else {
      updatedRules.push({
        id: `rule-${Date.now()}`,
        entityId: ruleForm.entityId,
        entityName,
        discipline: ruleForm.discipline,
        state: ruleForm.state,
        isActive: ruleForm.isActive,
        notes: ruleForm.notes.trim(),
        createdAt: new Date().toISOString(),
      });
    }

    const updatedEntityIds = Array.from(new Set(updatedRules.map((r) => r.entityId)));
    const updatedStates = Array.from(new Set([...(activePayer.statesServed || []), ruleForm.state]));
    const updatedDisciplines = Array.from(new Set([...(activePayer.supportedDisciplines || []), ruleForm.discipline]));

    const updatedPayer = {
      ...activePayer,
      eligibilityRules: updatedRules,
      entityIds: updatedEntityIds,
      statesServed: updatedStates,
      supportedDisciplines: updatedDisciplines,
    };

    await updatePayer(activePayer.id, updatedPayer);
    await saveDocument('payers', activePayer.id, updatedPayer);
    addToast(`Saved eligibility rule for ${activePayer.name}.`, 'success');
    setIsRuleModalOpen(false);
  };

  const handleToggleRuleActive = async (ruleId: string) => {
    if (!activePayer) return;
    const updatedRules = (activePayer.eligibilityRules || []).map((r) => {
      if (r.id === ruleId) return { ...r, isActive: !r.isActive };
      return r;
    });

    const updatedPayer = { ...activePayer, eligibilityRules: updatedRules };
    await updatePayer(activePayer.id, { eligibilityRules: updatedRules });
    await saveDocument('payers', activePayer.id, updatedPayer);
    addToast('Toggled eligibility rule status.', 'info');
  };

  const handleDeleteRule = async (ruleId: string) => {
    if (!activePayer) return;
    if (!confirm('Are you sure you want to delete this eligibility rule?')) return;

    const updatedRules = (activePayer.eligibilityRules || []).filter((r) => r.id !== ruleId);
    const updatedEntityIds = Array.from(new Set(updatedRules.map((r) => r.entityId)));

    const updatedPayer = {
      ...activePayer,
      eligibilityRules: updatedRules,
      entityIds: updatedEntityIds,
    };

    await updatePayer(activePayer.id, updatedPayer);
    await saveDocument('payers', activePayer.id, updatedPayer);
    addToast('Eligibility rule removed.', 'info');
  };

  const isCatalight = activePayer ? isCatalightPayer(activePayer.name) : false;

  return (
    <div className="space-y-4 pb-12">
      {/* Top Header Card */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setViewMode('directory')}
            className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              viewMode === 'directory'
                ? 'bg-[#2B4C9D] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200'
            }`}
          >
            <Building className="w-4 h-4" />
            <span>Insurance Payers Directory ({payers.length})</span>
          </button>

          <button
            onClick={() => setViewMode('entity_config')}
            className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              viewMode === 'entity_config'
                ? 'bg-[#2B4C9D] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Entity Insurance Configuration</span>
          </button>
        </div>

        {viewMode === 'directory' && (
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setIsCsvImportOpen(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3.5 py-2 rounded-xl text-xs flex items-center space-x-1.5 shadow-xs cursor-pointer transition-colors"
            >
              <Upload className="w-4 h-4" />
              <span>Import Approved Insurance CSV</span>
            </button>

            <button
              onClick={handleOpenAdd}
              className="bg-[#2B4C9D] hover:bg-blue-800 text-white font-bold px-3.5 py-2 rounded-xl text-xs flex items-center space-x-1.5 shadow-xs cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Payer</span>
            </button>
          </div>
        )}
      </div>

      {viewMode === 'entity_config' ? (
        <EntityInsuranceConfiguration />
      ) : (
        <>
          {/* Main 2-Column Directory & Editor Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Column: Payer List & Search/Filter Controls */}
            <div className="lg:col-span-5 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search payer name, code, or portal..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]"
                  />
                </div>

                {/* Status Toggle: All, Active, Legacy */}
                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Status:
                  </span>
                  <div className="flex space-x-1 bg-slate-100 p-0.5 rounded-lg text-xs font-semibold">
                    {(['All', 'Active', 'Legacy'] as const).map((st) => (
                      <button
                        key={st}
                        onClick={() => setStatusFilter(st)}
                        className={`px-2.5 py-0.5 rounded-md transition-colors cursor-pointer text-[11px] ${
                          statusFilter === st
                            ? 'bg-white text-slate-900 shadow-2xs font-bold'
                            : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Type Filter Buttons */}
                <div className="flex space-x-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold overflow-x-auto pb-1">
                  {(['All', 'Commercial', 'Regional', 'Medicaid', 'Regional / Medicaid', 'Network', 'Government', 'State program'] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setTypeFilter(t as any)}
                      className={`px-2.5 py-1 rounded-lg transition-all whitespace-nowrap text-[11px] cursor-pointer ${
                        typeFilter === t
                          ? 'bg-white text-slate-900 shadow-xs font-bold'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Scrollable Payer Cards List */}
              <div className="divide-y divide-slate-100 max-h-[720px] overflow-y-auto pr-1">
                {filteredPayers.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 text-xs">
                    No insurance payers matched the filter.
                  </div>
                ) : (
                  filteredPayers.map((p) => {
                    const isSelected = activePayer?.id === p.id;
                    const isPayerCatalight = isCatalightPayer(p.name);
                    const payerApps = records.filter((r) => r.payerId === p.id);
                    const isLegacy = p.status === 'Legacy' || p.isApproved === false;

                    return (
                      <div
                        key={p.id}
                        onClick={() => setSelectedPayerId(p.id)}
                        className={`py-3 px-3 rounded-xl transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-sky-50/80 border border-sky-300 shadow-xs'
                            : 'hover:bg-slate-50 border border-transparent'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="font-bold text-xs text-slate-900 flex items-center space-x-1.5">
                            <span>{p.name}</span>
                            {isPayerCatalight && (
                              <span
                                className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${
                                  catalightLockConfig.lockEnabled
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                {catalightLockConfig.lockEnabled
                                  ? `${catalightLockConfig.allowedSpecializations.join('/')} Only`
                                  : 'Unlocked'}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center space-x-1">
                            {isLegacy ? (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-200 text-slate-700">
                                Legacy
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Active
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">
                              {p.type}
                            </span>
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
                          <span>TAT: <strong>{p.averageTatDays} days</strong></span>
                          <span>Method: <strong>{p.submissionMethod}</strong></span>
                        </div>

                        <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
                          <span>{payerApps.length} active applications</span>
                          <span>States: {(p.statesServed || []).join(', ')}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Column: Comprehensive Detail & Editing Hub */}
            <div className="lg:col-span-7 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-6">
              {activePayer ? (
                <>
                  {/* Header Card */}
                  <div className="flex items-start justify-between pb-4 border-b border-slate-100">
                    <div className="flex items-center space-x-3">
                      <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-[#2B4C9D] to-indigo-700 flex items-center justify-center text-white font-bold text-lg shadow-md shadow-blue-900/20">
                        {activePayer.name.substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center space-x-2">
                          <h3 className="text-base font-black text-slate-900">{activePayer.name}</h3>
                          {activePayer.status === 'Legacy' || activePayer.isApproved === false ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">
                              Legacy / Inactive
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Approved Network
                            </span>
                          )}
                          {isCatalight && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                catalightLockConfig.lockEnabled
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              }`}
                            >
                              {catalightLockConfig.lockEnabled
                                ? `Lock: ${catalightLockConfig.allowedSpecializations.join('/')}`
                                : 'Lock: Unlocked'}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 flex items-center space-x-2 mt-0.5">
                          <span className="font-semibold text-sky-700">{activePayer.type}</span>
                          <span>&bull;</span>
                          <span className="font-mono text-slate-600">ID: {activePayer.id}</span>
                          <span>&bull;</span>
                          <span>States: {(activePayer.statesServed || []).join(', ')}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => handleOpenEdit(activePayer)}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors cursor-pointer flex items-center space-x-1"
                        title="Edit Payer Basic Information"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit Payer</span>
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`Are you sure you want to completely remove ${activePayer.name} from the system and Supabase?`)) {
                            const res = deletePayer(activePayer.id);
                            if (res.success) {
                              addToast(`${activePayer.name} permanently deleted from system and Supabase.`, 'success');
                              const nextPayer = payers.find((p) => p.id !== activePayer.id);
                              if (nextPayer) setSelectedPayerId(nextPayer.id);
                            } else {
                              addToast(res.error || 'Failed to remove payer.', 'error');
                            }
                          }
                        }}
                        className="p-1.5 rounded-xl text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Delete Payer Permanently"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Editable Catalight Specialization Lock Card */}
                  {isCatalight && (
                    <div
                      className={`p-3.5 rounded-xl text-xs border space-y-3 ${
                        catalightLockConfig.lockEnabled
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start space-x-2.5">
                          {catalightLockConfig.lockEnabled ? (
                            <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          ) : (
                            <Unlock className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <div className="font-bold">
                              {catalightLockConfig.lockEnabled
                                ? 'Catalight Specialization Restriction Lock Active'
                                : 'Catalight Specialization Restriction Unlocked'}
                            </div>
                            <p className="mt-0.5 opacity-90">
                              {getCatalightRestrictionMessage(catalightLockConfig)}
                            </p>
                          </div>
                        </div>
                        {canUserEdit(currentAccount) && (
                          <div className="flex items-center space-x-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                const nextLock = !catalightLockConfig.lockEnabled;
                                await updateCatalightLockConfig({ lockEnabled: nextLock });
                                addToast(
                                  nextLock
                                    ? 'Catalight specialization lock enabled and saved to Supabase.'
                                    : 'Catalight specialization lock unlocked and saved to Supabase.',
                                  'success'
                                );
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold text-white cursor-pointer flex items-center space-x-1 ${
                                catalightLockConfig.lockEnabled
                                  ? 'bg-amber-600 hover:bg-amber-700'
                                  : 'bg-emerald-600 hover:bg-emerald-700'
                              }`}
                            >
                              {catalightLockConfig.lockEnabled ? (
                                <Unlock className="w-3 h-3" />
                              ) : (
                                <Lock className="w-3 h-3" />
                              )}
                              <span>{catalightLockConfig.lockEnabled ? 'Unlock' : 'Lock'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsCatalightLockModalOpen(true)}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              Edit Lock
                            </button>
                          </div>
                        )}
                      </div>

                      {canUserEdit(currentAccount) && catalightLockConfig.lockEnabled && (
                        <div className="pt-2 border-t border-amber-200/70 flex flex-wrap items-center gap-1.5">
                          <span className="text-[10.5px] font-bold text-amber-800 mr-1">Permitted:</span>
                          {ALL_CATALIGHT_SPECIALIZATION_OPTIONS.map((spec) => {
                            const active = catalightLockConfig.allowedSpecializations.includes(spec);
                            return (
                              <button
                                key={spec}
                                type="button"
                                onClick={async () => {
                                  const next = active
                                    ? catalightLockConfig.allowedSpecializations.filter((s) => s !== spec)
                                    : [...catalightLockConfig.allowedSpecializations, spec];
                                  if (next.length === 0) {
                                    addToast('Select at least one specialization or click Unlock.', 'error');
                                    return;
                                  }
                                  await updateCatalightLockConfig({ allowedSpecializations: next });
                                  addToast(`Updated Catalight permitted specializations in Supabase (${next.join(', ')}).`, 'success');
                                }}
                                className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold border transition-all cursor-pointer ${
                                  active
                                    ? 'bg-[#2B4C9D] text-white border-[#2B4C9D]'
                                    : 'bg-white/80 text-slate-600 border-amber-200 hover:bg-white'
                                }`}
                              >
                                {spec}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Service SLA & Configuration Metrics */}
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                      <div className="text-slate-500 flex items-center justify-between">
                        <span>Target TAT</span>
                        <Clock className="w-3.5 h-3.5 text-sky-600" />
                      </div>
                      <div className="font-bold text-slate-900 mt-1">{activePayer.averageTatDays} Business Days</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">Cadence: Every {activePayer.followUpCadenceDays}d</div>
                    </div>

                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                      <div className="text-slate-500 flex items-center justify-between">
                        <span>Recredentialing Cycle</span>
                        <History className="w-3.5 h-3.5 text-indigo-600" />
                      </div>
                      <div className="font-bold text-slate-900 mt-1">{activePayer.recredentialingCycleDays || 1095} Days</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">~3 Years Cycle Cadence</div>
                    </div>

                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                      <div className="text-slate-500 flex items-center justify-between">
                        <span>Prerequisites</span>
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      </div>
                      <div className="font-bold text-slate-900 mt-1">
                        {activePayer.requiresPave ? 'PAVE & CAQH' : activePayer.requiresCaqh ? 'CAQH ProView' : 'Direct App'}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {activePayer.requiresMedicaidId ? 'State Medicaid ID Required' : 'Standard Commercial'}
                      </div>
                    </div>
                  </div>

                  {/* Portal Websites Manager Section */}
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <div className="flex items-center space-x-2">
                        <Globe className="w-4 h-4 text-sky-600" />
                        <span className="font-bold text-slate-900">
                          Configured Portal Websites ({activePayer.portals?.length || (activePayer.portalUrl ? 1 : 0)})
                        </span>
                      </div>
                      <button
                        onClick={handleOpenAddPortal}
                        className="px-2.5 py-1 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg text-slate-700 font-bold text-[11px] cursor-pointer flex items-center space-x-1"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Portal Link</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      {(activePayer.portals || []).length > 0 ? (
                        activePayer.portals!.map((portal) => (
                          <div
                            key={portal.id}
                            className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between hover:border-slate-300 transition-colors"
                          >
                            <div className="min-w-0 pr-3">
                              <div className="flex items-center space-x-2">
                                <span className="font-bold text-slate-800">{portal.name}</span>
                                <span className="px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded text-[9.5px] font-semibold">
                                  {portal.category}
                                </span>
                              </div>
                              <span className="text-[11px] text-slate-400 font-mono block truncate mt-0.5">
                                {portal.url}
                              </span>
                            </div>

                            <div className="flex items-center space-x-2 shrink-0">
                              <a
                                href={portal.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1 bg-sky-50 text-sky-700 hover:bg-sky-100 rounded-lg text-[11px] font-bold flex items-center space-x-1"
                              >
                                <span>Open Portal</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                              <button
                                onClick={() => handleOpenEditPortal(portal)}
                                className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded"
                                title="Edit Portal"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeletePortal(portal.id)}
                                className="p-1 text-rose-400 hover:text-rose-700 hover:bg-rose-50 rounded"
                                title="Delete Portal"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
                      ) : activePayer.portalUrl ? (
                        <div className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between">
                          <div className="min-w-0 pr-3">
                            <span className="font-bold text-slate-800">Primary Provider Portal</span>
                            <span className="text-[11px] text-slate-400 font-mono block truncate mt-0.5">
                              {activePayer.portalUrl}
                            </span>
                          </div>
                          <a
                            href={activePayer.portalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 bg-sky-50 text-sky-700 hover:bg-sky-100 rounded-lg text-[11px] font-bold flex items-center space-x-1"
                          >
                            <span>Open Portal</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      ) : (
                        <div className="text-slate-400 text-[11px] italic">No portal links configured.</div>
                      )}
                    </div>
                  </div>

                  {/* Multiple Contact People Section */}
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <div className="flex items-center space-x-2">
                        <Users className="w-4 h-4 text-indigo-600" />
                        <span className="font-bold text-slate-900">
                          Provider Relations &amp; Credentialing Contacts ({activePayer.contacts?.length || 0})
                        </span>
                      </div>
                      <button
                        onClick={handleOpenAddContact}
                        className="px-2.5 py-1 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg text-slate-700 font-bold text-[11px] cursor-pointer flex items-center space-x-1"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Contact Person</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      {(activePayer.contacts || []).length > 0 ? (
                        activePayer.contacts.map((contact) => (
                          <div
                            key={contact.id}
                            className="p-3 bg-white rounded-xl border border-slate-200 flex items-start justify-between hover:border-slate-300 transition-colors"
                          >
                            <div className="space-y-1 min-w-0 pr-3">
                              <div className="flex items-center space-x-2">
                                <span className="font-bold text-slate-900 text-xs">{contact.name}</span>
                                {contact.isPrimary && (
                                  <span className="px-1.5 py-0.2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[9.5px] font-bold">
                                    Primary Contact
                                  </span>
                                )}
                              </div>

                              <div className="text-[11px] text-slate-500 font-medium">
                                {contact.role} {contact.department ? `&bull; ${contact.department}` : ''}
                              </div>

                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600 pt-1">
                                <div className="flex items-center space-x-1">
                                  <Mail className="w-3 h-3 text-slate-400" />
                                  <a href={`mailto:${contact.email}`} className="text-[#2B4C9D] hover:underline">
                                    {contact.email}
                                  </a>
                                  {(contact.additionalEmails || []).map((em, idx) => (
                                    <span key={idx} className="text-slate-400">, {em}</span>
                                  ))}
                                </div>
                                <div className="flex items-center space-x-1">
                                  <Phone className="w-3 h-3 text-slate-400" />
                                  <span>{contact.phone}</span>
                                  {(contact.additionalPhones || []).map((ph, idx) => (
                                    <span key={idx} className="text-slate-400">, {ph}</span>
                                  ))}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center space-x-1 shrink-0">
                              <button
                                onClick={() => handleOpenEditContact(contact)}
                                className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded cursor-pointer"
                                title="Edit Contact"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteContact(contact.id)}
                                className="p-1 text-rose-400 hover:text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                                title="Delete Contact"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="text-slate-400 text-[11px] italic">No contact persons configured.</div>
                      )}
                    </div>
                  </div>

                  {/* UNIVERSAL ENTITY & DISCIPLINE ELIGIBILITY MANAGER */}
                  <div className="bg-white p-4 rounded-xl border border-slate-200 text-xs space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <div>
                        <div className="flex items-center space-x-2">
                          <Layers className="w-4 h-4 text-[#2B4C9D]" />
                          <h4 className="font-bold text-slate-900 text-xs">
                            Universal Entity &amp; Discipline Eligibility Manager
                          </h4>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Configure which entities, disciplines, and states are authorized for this insurance network.
                        </p>
                      </div>

                      <button
                        onClick={handleOpenAddRule}
                        className="px-2.5 py-1.5 bg-[#2B4C9D] hover:bg-blue-800 text-white rounded-lg font-bold text-[11px] cursor-pointer flex items-center space-x-1 shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Eligibility Rule</span>
                      </button>
                    </div>

                    {/* Eligibility Rules Interactive Table */}
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left text-[11px] border-collapse">
                        <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600 uppercase text-[9.5px]">
                          <tr>
                            <th className="py-2.5 px-3">Legal Entity</th>
                            <th className="py-2.5 px-3">Discipline</th>
                            <th className="py-2.5 px-3">State</th>
                            <th className="py-2.5 px-3 text-center">Status</th>
                            <th className="py-2.5 px-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(activePayer.eligibilityRules || []).length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-6 text-center text-slate-400">
                                No specific eligibility rules recorded. Payer is currently using system-wide defaults.
                              </td>
                            </tr>
                          ) : (
                            activePayer.eligibilityRules!.map((rule) => {
                              const entity = entities.find((e) => e.id === rule.entityId);
                              const entName = entity ? entity.dba || entity.legalName : rule.entityName || rule.entityId;

                              return (
                                <tr key={rule.id} className="hover:bg-slate-50/70 transition-colors">
                                  <td className="py-2.5 px-3 font-semibold text-slate-900">
                                    {entName}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">
                                    {rule.discipline}
                                  </td>
                                  <td className="py-2.5 px-3 font-bold text-slate-700">
                                    {rule.state}
                                  </td>
                                  <td className="py-2.5 px-3 text-center">
                                    <button
                                      type="button"
                                      onClick={() => handleToggleRuleActive(rule.id)}
                                      className={`px-2 py-0.5 rounded-full font-bold text-[10px] transition-colors cursor-pointer ${
                                        rule.isActive
                                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                          : 'bg-slate-100 text-slate-500 border border-slate-200 hover:bg-slate-200'
                                      }`}
                                    >
                                      {rule.isActive ? 'Active' : 'Disabled'}
                                    </button>
                                  </td>
                                  <td className="py-2.5 px-3 text-right">
                                    <div className="flex items-center justify-end space-x-1.5">
                                      <button
                                        type="button"
                                        onClick={() => handleOpenEditRule(rule)}
                                        className="p-1 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100 cursor-pointer"
                                        title="Edit Rule"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteRule(rule.id)}
                                        className="p-1 text-rose-400 hover:text-rose-700 rounded hover:bg-rose-50 cursor-pointer"
                                        title="Delete Rule"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Notes & Credentialing Instructions */}
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">Credentialing Instructions &amp; Network Notes</span>
                      <button
                        onClick={() => handleOpenEdit(activePayer)}
                        className="text-[#2B4C9D] hover:underline text-[11px] font-semibold"
                      >
                        Edit Instructions
                      </button>
                    </div>
                    <div className="p-3 bg-white rounded-lg border border-slate-200 text-slate-700 whitespace-pre-wrap leading-relaxed text-[11px]">
                      {activePayer.credentialingInstructions || activePayer.notes || 'No custom credentialing instructions specified.'}
                    </div>
                  </div>

                  {/* Audit History Collapsible Viewer */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden bg-white text-xs">
                    <button
                      type="button"
                      onClick={() => setShowAuditHistory(!showAuditHistory)}
                      className="w-full p-3.5 flex items-center justify-between bg-slate-50 hover:bg-slate-100/70 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center space-x-2">
                        <History className="w-4 h-4 text-slate-500" />
                        <span className="font-bold text-slate-900">
                          Edit History &amp; Supabase Audit Log ({activePayer.auditHistory?.length || 0} events)
                        </span>
                      </div>
                      {showAuditHistory ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>

                    {showAuditHistory && (
                      <div className="p-3 border-t border-slate-200 divide-y divide-slate-100 max-h-[220px] overflow-y-auto">
                        {(activePayer.auditHistory || []).length === 0 ? (
                          <div className="py-4 text-center text-slate-400 text-xs italic">
                            No edit events recorded yet.
                          </div>
                        ) : (
                          activePayer.auditHistory!.map((log, i) => (
                            <div key={i} className="py-2 text-[11px] flex items-center justify-between">
                              <div>
                                <span className="font-bold text-slate-800">{log.field}</span> &bull;{' '}
                                <span className="text-slate-500">{typeof log.newValue === 'object' ? JSON.stringify(log.newValue) : String(log.newValue)}</span>
                              </div>
                              <div className="text-right text-[10px] text-slate-400 shrink-0 pl-3">
                                <div>{log.changedBy}</div>
                                <div>{formatDateMMDDYYYY(log.changedAt, '—')}</div>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  {/* Clinical Staff Roster Credentialing Status for this Payer */}
                  <div className="pt-2 border-t border-slate-200 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-xs text-slate-900 flex items-center space-x-2">
                          <Users className="w-4 h-4 text-[#2B4C9D]" />
                          <span>Clinical Staff Credentialing Status for {activePayer.name}</span>
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Roster of clinical staff and their active approval status with this insurance network.
                        </p>
                      </div>

                      {/* Status filter tabs */}
                      <div className="flex items-center space-x-1 bg-slate-100 p-0.5 rounded-lg text-[11px] font-semibold">
                        <button
                          onClick={() => setEmployeeStatusFilter('all')}
                          className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                            employeeStatusFilter === 'all' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          All ({providers.length})
                        </button>
                        <button
                          onClick={() => setEmployeeStatusFilter('approved')}
                          className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                            employeeStatusFilter === 'approved' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Approved
                        </button>
                        <button
                          onClick={() => setEmployeeStatusFilter('review')}
                          className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                            employeeStatusFilter === 'review' ? 'bg-white text-sky-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          In Review
                        </button>
                        <button
                          onClick={() => setEmployeeStatusFilter('not_enrolled')}
                          className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                            employeeStatusFilter === 'not_enrolled' ? 'bg-white text-slate-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Not Enrolled
                        </button>
                      </div>
                    </div>

                    {/* Search input for staff */}
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                      <input
                        type="text"
                        placeholder="Filter staff by name or discipline..."
                        value={employeeSearch}
                        onChange={(e) => setEmployeeSearch(e.target.value)}
                        className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#2B4C9D]"
                      />
                    </div>

                    {/* Staff Roster List */}
                    <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 max-h-[360px] overflow-y-auto">
                      {providers
                        .filter((p) => {
                          if (employeeSearch.trim()) {
                            const q = employeeSearch.toLowerCase();
                            const match = `${p.firstName} ${p.lastName}`.toLowerCase().includes(q) ||
                              (p.disciplines && p.disciplines.some((d: string) => d.toLowerCase().includes(q)));
                            if (!match) return false;
                          }
                          
                          const isCred = ((p as any)?.credentialedPayerIds || []).includes(activePayer.id);
                          const rec = records.find((r) => r.providerId === p.id && r.payerId === activePayer.id);
                          const isApproved = isCred || (rec && ['Approved', 'Linked', 'Effective'].includes(rec.stage));
                          const isInReview = rec && ['Application Submitted', 'Resubmitted', 'Payer Review'].includes(rec.stage);

                          if (employeeStatusFilter === 'approved' && !isApproved) return false;
                          if (employeeStatusFilter === 'review' && !isInReview) return false;
                          if (employeeStatusFilter === 'not_enrolled' && (isApproved || isInReview)) return false;

                          return true;
                        })
                        .map((prov) => {
                          const isCred = ((prov as any)?.credentialedPayerIds || []).includes(activePayer.id);
                          const rec = records.find((r) => r.providerId === prov.id && r.payerId === activePayer.id);
                          const isApproved = isCred || (rec && ['Approved', 'Linked', 'Effective'].includes(rec.stage));
                          const isInReview = rec && ['Application Submitted', 'Resubmitted', 'Payer Review'].includes(rec.stage);
                          const entity = entities.find((e) => e.id === prov.primaryEntityId);

                          // Catalight rule: check against dynamic Supabase lock config (PS, BT, RBT, BCBA by default)
                          const isEligibleForCatalight = !isCatalight || isPermittedCatalightSpecialization({
                            specialization: (prov as any).specialization,
                            disciplines: prov.disciplines,
                            providerType: prov.providerType,
                            credentials: prov.credentials,
                          }, catalightLockConfig);

                          return (
                            <div key={prov.id} className="p-2.5 flex items-center justify-between hover:bg-slate-50 transition-colors">
                              <div className="flex items-center space-x-2.5 min-w-0 pr-2">
                                <div className="w-7 h-7 rounded-full bg-slate-100 text-[#2B4C9D] font-bold flex items-center justify-center text-[11px] shrink-0">
                                  {(prov.firstName || '').charAt(0)}{(prov.lastName || '').charAt(0)}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center space-x-1.5">
                                    <span className="font-semibold text-xs text-slate-900 truncate">
                                      {prov.firstName} {prov.lastName}
                                    </span>
                                    {entity && (
                                      <span className="text-[10px] px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded font-medium truncate">
                                        {entity.dba || entity.legalName}
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[10.5px] text-slate-400 block truncate">
                                    {prov.disciplines?.[0] || (prov as any).discipline || 'Clinician'} &bull; NPI: {prov.npi}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center space-x-2 shrink-0">
                                {isApproved ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    <CheckCircle2 className="w-3 h-3 mr-1" />
                                    <span>Approved</span>
                                  </span>
                                ) : isInReview ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                                    <Clock className="w-3 h-3 mr-1" />
                                    <span>In Review</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                                    <span>Not Enrolled</span>
                                  </span>
                                )}

                                {/* Action toggle button with editable Catalight guard */}
                                {isCatalight && !isEligibleForCatalight ? (
                                  <button
                                    type="button"
                                    title={`${getCatalightRestrictionMessage(catalightLockConfig)}${canUserEdit(currentAccount) ? ' Click to edit lock.' : ''}`}
                                    onClick={() => {
                                      if (canUserEdit(currentAccount)) {
                                        setIsCatalightLockModalOpen(true);
                                      } else {
                                        addToast(getCatalightRestrictionMessage(catalightLockConfig), 'error');
                                      }
                                    }}
                                    className={`px-2 py-1 text-[11px] font-semibold rounded-lg bg-slate-100 text-slate-500 border border-slate-200 flex items-center space-x-1 ${
                                      canUserEdit(currentAccount) ? 'hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200 cursor-pointer' : 'cursor-not-allowed'
                                    }`}
                                  >
                                    <Lock className="w-3 h-3" />
                                    <span>Restricted</span>
                                  </button>
                                ) : (
                                  <button
                                    disabled={isTogglingEmployee === prov.id}
                                    onClick={async () => {
                                      setIsTogglingEmployee(prov.id);
                                      try {
                                        const currentList = (prov as any)?.credentialedPayerIds || [];
                                        let updatedList: string[];
                                        if (isApproved) {
                                          updatedList = currentList.filter((id: string) => id !== activePayer.id);
                                        } else {
                                          updatedList = Array.from(new Set([...currentList, activePayer.id]));
                                        }
                                        await updateProviderCredentialing(prov.id, {
                                          credentialedPayerIds: updatedList,
                                          payerEnrollments: {
                                            ...((prov as any)?.payerEnrollments || {}),
                                            [activePayer.id]: {
                                              status: isApproved ? 'Not Enrolled' : 'Credentialed',
                                              effectiveDate: isApproved ? '' : getTodayMMDDYYYY(),
                                            },
                                          },
                                        });
                                        addToast(
                                          isApproved 
                                            ? `Removed ${prov.firstName} ${prov.lastName} from approved status.`
                                            : `Marked ${prov.firstName} ${prov.lastName} as Approved for ${activePayer.name}!`,
                                          'success'
                                        );
                                      } catch (err: any) {
                                        addToast(err.message || 'Failed to update approval status', 'error');
                                      } finally {
                                        setIsTogglingEmployee(null);
                                      }
                                    }}
                                    className={`px-2 py-1 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer ${
                                      isApproved
                                        ? 'text-rose-600 hover:bg-rose-50'
                                        : 'text-[#2B4C9D] bg-blue-50 hover:bg-blue-100'
                                    }`}
                                  >
                                    {isTogglingEmployee === prov.id 
                                      ? 'Updating...' 
                                      : isApproved 
                                      ? 'Revoke' 
                                      : 'Mark Approved'}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-center py-12 text-slate-400 text-xs">
                  Select an insurance payer to view and edit details.
                </div>
              )}
            </div>
          </div>

          {/* Add / Edit Payer Details Modal */}
          {isEditPayerModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
              <div className="bg-white p-6 rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <h3 className="text-sm font-bold text-slate-900">
                    {editingPayer ? `Edit Payer: ${editingPayer.name}` : 'Add New Insurance Payer'}
                  </h3>
                  <button onClick={() => setIsEditPayerModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleSavePayer} className="space-y-3.5 text-xs mt-4">
                  <div>
                    <label className="font-semibold text-slate-700">Insurance Payer Name</label>
                    <input
                      type="text"
                      value={payerFormData.name}
                      onChange={(e) => setPayerFormData({ ...payerFormData, name: e.target.value })}
                      placeholder="e.g. Blue Shield of California"
                      className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700">Payer Type</label>
                      <select
                        value={payerFormData.type}
                        onChange={(e) => setPayerFormData({ ...payerFormData, type: e.target.value as PayerType })}
                        className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white"
                      >
                        <option value="Commercial">Commercial</option>
                        <option value="Regional">Regional</option>
                        <option value="Regional / Medicaid">Regional / Medicaid</option>
                        <option value="Medicaid">Medicaid</option>
                        <option value="Medicaid / Commercial">Medicaid / Commercial</option>
                        <option value="Network">Network</option>
                        <option value="Government">Government</option>
                        <option value="State program">State program</option>
                        <option value="Tricare / Military">Tricare / Military</option>
                        <option value="Medicare Advantage">Medicare Advantage</option>
                      </select>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700">Status</label>
                      <select
                        value={payerFormData.status}
                        onChange={(e) => setPayerFormData({ ...payerFormData, status: e.target.value as any })}
                        className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white"
                      >
                        <option value="Active">Active (Approved)</option>
                        <option value="Inactive">Inactive</option>
                        <option value="Legacy">Legacy (Preserved / Restricted)</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700">Target TAT (Days)</label>
                      <input
                        type="number"
                        value={payerFormData.averageTatDays}
                        onChange={(e) => setPayerFormData({ ...payerFormData, averageTatDays: parseInt(e.target.value) || 60 })}
                        className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        required
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700">Follow-up Cadence (Days)</label>
                      <input
                        type="number"
                        value={payerFormData.followUpCadenceDays}
                        onChange={(e) => setPayerFormData({ ...payerFormData, followUpCadenceDays: parseInt(e.target.value) || 7 })}
                        className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700">Recredentialing Cycle (Days)</label>
                      <input
                        type="number"
                        value={payerFormData.recredentialingCycleDays}
                        onChange={(e) => setPayerFormData({ ...payerFormData, recredentialingCycleDays: parseInt(e.target.value) || 1095 })}
                        className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        required
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700">Submission Method</label>
                      <input
                        type="text"
                        value={payerFormData.submissionMethod}
                        onChange={(e) => setPayerFormData({ ...payerFormData, submissionMethod: e.target.value })}
                        placeholder="e.g. Online Portal"
                        className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">Primary Portal URL</label>
                    <input
                      type="text"
                      value={payerFormData.portalUrl}
                      onChange={(e) => setPayerFormData({ ...payerFormData, portalUrl: e.target.value })}
                      placeholder="https://www.availity.com"
                      className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">States Served (comma-separated)</label>
                    <input
                      type="text"
                      value={payerFormData.statesServed.join(', ')}
                      onChange={(e) => setPayerFormData({
                        ...payerFormData,
                        statesServed: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                      })}
                      placeholder="CA, UT"
                      className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <span className="font-bold text-slate-700 block">Prerequisites &amp; Enrollment Gateways:</span>
                    <label className="flex items-center space-x-2 text-slate-700">
                      <input
                        type="checkbox"
                        checked={payerFormData.requiresCaqh}
                        onChange={(e) => setPayerFormData({ ...payerFormData, requiresCaqh: e.target.checked })}
                        className="rounded text-[#2B4C9D]"
                      />
                      <span>Requires CAQH ProView Attestation</span>
                    </label>

                    <label className="flex items-center space-x-2 text-slate-700">
                      <input
                        type="checkbox"
                        checked={payerFormData.requiresPave}
                        onChange={(e) => setPayerFormData({ ...payerFormData, requiresPave: e.target.checked })}
                        className="rounded text-[#2B4C9D]"
                      />
                      <span>Requires Medi-Cal PAVE Enrollment</span>
                    </label>

                    <label className="flex items-center space-x-2 text-slate-700">
                      <input
                        type="checkbox"
                        checked={payerFormData.requiresMedicaidId}
                        onChange={(e) => setPayerFormData({ ...payerFormData, requiresMedicaidId: e.target.checked })}
                        className="rounded text-[#2B4C9D]"
                      />
                      <span>Requires State Medicaid ID (PRISM / PAVE)</span>
                    </label>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">Credentialing Instructions</label>
                    <textarea
                      rows={3}
                      value={payerFormData.credentialingInstructions}
                      onChange={(e) => setPayerFormData({ ...payerFormData, credentialingInstructions: e.target.value })}
                      placeholder="Enter specific application guidelines, portal submission instructions, etc."
                      className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>

                  <div className="flex justify-end space-x-2 pt-4 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setIsEditPayerModalOpen(false)}
                      className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 text-xs font-bold text-white bg-[#2B4C9D] hover:bg-blue-800 rounded-lg shadow-xs cursor-pointer"
                    >
                      Save Payer
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Add / Edit Contact Modal */}
          {isContactModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
              <div className="bg-white p-6 rounded-2xl max-w-md w-full shadow-2xl border border-slate-200">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <h3 className="text-sm font-bold text-slate-900">
                    {editingContact ? 'Edit Contact Person' : 'Add Contact Person'}
                  </h3>
                  <button onClick={() => setIsContactModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleSaveContact} className="space-y-3 text-xs mt-4">
                  <div>
                    <label className="font-semibold text-slate-700">Contact Name *</label>
                    <input
                      type="text"
                      value={contactForm.name}
                      onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                      placeholder="e.g. Sarah Jenkins"
                      className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700">Role / Title</label>
                      <input
                        type="text"
                        value={contactForm.role}
                        onChange={(e) => setContactForm({ ...contactForm, role: e.target.value })}
                        placeholder="Network Representative"
                        className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700">Department</label>
                      <input
                        type="text"
                        value={contactForm.department}
                        onChange={(e) => setContactForm({ ...contactForm, department: e.target.value })}
                        placeholder="Credentialing Team"
                        className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">Primary Email *</label>
                    <input
                      type="email"
                      value={contactForm.email}
                      onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                      placeholder="providerrelations@payer.com"
                      className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      required
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">Additional Emails (comma-separated)</label>
                    <input
                      type="text"
                      value={contactForm.additionalEmails}
                      onChange={(e) => setContactForm({ ...contactForm, additionalEmails: e.target.value })}
                      placeholder="escalations@payer.com, support@payer.com"
                      className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">Primary Phone *</label>
                    <input
                      type="text"
                      value={contactForm.phone}
                      onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                      placeholder="(800) 555-0199"
                      className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      required
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">Additional Phones (comma-separated)</label>
                    <input
                      type="text"
                      value={contactForm.additionalPhones}
                      onChange={(e) => setContactForm({ ...contactForm, additionalPhones: e.target.value })}
                      placeholder="(888) 555-0100, (800) 555-0102"
                      className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>

                  <label className="flex items-center space-x-2 text-slate-700 pt-1">
                    <input
                      type="checkbox"
                      checked={contactForm.isPrimary}
                      onChange={(e) => setContactForm({ ...contactForm, isPrimary: e.target.checked })}
                      className="rounded text-[#2B4C9D]"
                    />
                    <span className="font-semibold">Mark as Primary Contact for this Payer</span>
                  </label>

                  <div className="flex justify-end space-x-2 pt-4 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setIsContactModalOpen(false)}
                      className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 text-xs font-bold text-white bg-[#2B4C9D] hover:bg-blue-800 rounded-lg shadow-xs cursor-pointer"
                    >
                      Save Contact
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Add / Edit Portal Modal */}
          {isPortalModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
              <div className="bg-white p-6 rounded-2xl max-w-md w-full shadow-2xl border border-slate-200">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <h3 className="text-sm font-bold text-slate-900">
                    {editingPortal ? 'Edit Portal Website' : 'Add Portal Website'}
                  </h3>
                  <button onClick={() => setIsPortalModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleSavePortal} className="space-y-3 text-xs mt-4">
                  <div>
                    <label className="font-semibold text-slate-700">Portal Category</label>
                    <select
                      value={portalForm.category}
                      onChange={(e) => setPortalForm({ ...portalForm, category: e.target.value })}
                      className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white"
                    >
                      <option value="Main Portal">Main Portal</option>
                      <option value="Provider Portal">Provider Portal</option>
                      <option value="Credentialing Portal">Credentialing Portal</option>
                      <option value="Claims Portal">Claims Portal</option>
                      <option value="Prior Authorization Portal">Prior Authorization Portal</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">Display Label</label>
                    <input
                      type="text"
                      value={portalForm.name}
                      onChange={(e) => setPortalForm({ ...portalForm, name: e.target.value })}
                      placeholder="e.g. Availity Provider Portal"
                      className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      required
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">Portal URL *</label>
                    <input
                      type="url"
                      value={portalForm.url}
                      onChange={(e) => setPortalForm({ ...portalForm, url: e.target.value })}
                      placeholder="https://provider.blueshieldca.com"
                      className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      required
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">Notes (Optional)</label>
                    <input
                      type="text"
                      value={portalForm.notes}
                      onChange={(e) => setPortalForm({ ...portalForm, notes: e.target.value })}
                      placeholder="e.g. MFA required, use admin master token"
                      className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>

                  <div className="flex justify-end space-x-2 pt-4 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setIsPortalModalOpen(false)}
                      className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 text-xs font-bold text-white bg-[#2B4C9D] hover:bg-blue-800 rounded-lg shadow-xs cursor-pointer"
                    >
                      Save Portal
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Add / Edit Eligibility Rule Modal */}
          {isRuleModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
              <div className="bg-white p-6 rounded-2xl max-w-md w-full shadow-2xl border border-slate-200">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <h3 className="text-sm font-bold text-slate-900">
                    {editingRule ? 'Edit Eligibility Rule' : 'Add Entity & Discipline Rule'}
                  </h3>
                  <button onClick={() => setIsRuleModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {ruleModalError && (
                  <div className="mt-3 p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-start space-x-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{ruleModalError}</span>
                  </div>
                )}

                <form onSubmit={handleSaveRule} className="space-y-3.5 text-xs mt-4">
                  <div>
                    <label className="font-semibold text-slate-700">Legal Entity</label>
                    <select
                      value={ruleForm.entityId}
                      onChange={(e) => setRuleForm({ ...ruleForm, entityId: e.target.value })}
                      className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white"
                    >
                      {entities.map((ent) => (
                        <option key={ent.id} value={ent.id}>
                          {ent.dba || ent.legalName} ({ent.id})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700">Discipline</label>
                      <select
                        value={ruleForm.discipline}
                        onChange={(e) => {
                          setRuleModalError(null);
                          setRuleForm({ ...ruleForm, discipline: e.target.value });
                        }}
                        className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white"
                      >
                        <option value="ABA">ABA (Behavioral Health)</option>
                        <option value="Speech">Speech (Speech Therapy)</option>
                        <option value="OT">OT (Occupational Therapy)</option>
                      </select>
                      {isCatalight && (
                        <span className="text-[10px] text-amber-600 block mt-1">
                          Catalight allowed only for ABA / PS / BT / BCBA
                        </span>
                      )}
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700">State Jurisdiction</label>
                      <select
                        value={ruleForm.state}
                        onChange={(e) => setRuleForm({ ...ruleForm, state: e.target.value })}
                        className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white"
                      >
                        <option value="CA">California (CA)</option>
                        <option value="UT">Utah (UT)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">Rule Notes (Optional)</label>
                    <input
                      type="text"
                      value={ruleForm.notes}
                      onChange={(e) => setRuleForm({ ...ruleForm, notes: e.target.value })}
                      placeholder="e.g. In-network contract effective since 2024"
                      className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>

                  <label className="flex items-center space-x-2 text-slate-700 pt-1">
                    <input
                      type="checkbox"
                      checked={ruleForm.isActive}
                      onChange={(e) => setRuleForm({ ...ruleForm, isActive: e.target.checked })}
                      className="rounded text-[#2B4C9D]"
                    />
                    <span className="font-semibold">Rule is Active and Enabled</span>
                  </label>

                  <div className="flex justify-end space-x-2 pt-4 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setIsRuleModalOpen(false)}
                      className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 text-xs font-bold text-white bg-[#2B4C9D] hover:bg-blue-800 rounded-lg shadow-xs cursor-pointer"
                    >
                      Save Rule
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* CSV Import Modal */}
          <PayerCsvImportModal
            isOpen={isCsvImportOpen}
            onClose={() => setIsCsvImportOpen(false)}
            onImportComplete={() => {
              addToast('Approved Insurance CSV imported successfully into Supabase.', 'success');
            }}
          />

          {/* Catalight Lock Config Modal */}
          <CatalightLockModal
            isOpen={isCatalightLockModalOpen}
            onClose={() => setIsCatalightLockModalOpen(false)}
          />
        </>
      )}
    </div>
  );
};
