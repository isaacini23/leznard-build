// Sidebar metadata for the demo workspaces. Icons are presentation-only.
import {
  LayoutDashboard, Building2, HardHat, Key, Receipt, Wrench, Layers, ContactRound,
  Warehouse, Truck, Package, FileText, Landmark, BarChart3, Settings,
  Building, CheckSquare, UserPlus, Users
} from 'lucide-react';

export const MODULE_DEFINITIONS = {
  // Common Core
  dashboard: { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, section: 'Overview' },

  // Shared company directory
  contacts: { id: 'contacts', label: 'Contacts', icon: ContactRound, section: 'People & Relationships' },

  // Real Estate Specific
  properties: { id: 'properties', label: 'Properties & Units', icon: Building2, section: 'Property Operations' },
  tenancies: { id: 'tenancies', label: 'Tenants & Tenancies', icon: Key, section: 'Property Operations' },
  rent_mgmt: { id: 'rent_mgmt', label: 'Rent Management', icon: Receipt, section: 'Property Operations' },
  maintenance: { id: 'maintenance', label: 'Maintenance', icon: Wrench, section: 'Property Operations' },

  // Construction & Civil Specific
  projects: { id: 'projects', label: 'Projects & Alignments', icon: HardHat, section: 'Engineering & Sites' },
  boq_wbs: { id: 'boq_wbs', label: 'WBS, BOQ & Valuations', icon: Layers, section: 'Engineering & Sites' },
  materials_stores: { id: 'materials_stores', label: 'Materials & Stores', icon: Warehouse, section: 'Engineering & Sites' },
  subcontractors: { id: 'subcontractors', label: 'Subcontractors', icon: Truck, section: 'Engineering & Sites' },

  // General Trading Specific
  inventory_trade: { id: 'inventory_trade', label: 'Inventory & Catalog', icon: Package, section: 'Commerce & Stock' },

  // Financial & Accounting Suite
  invoices_bills: { id: 'invoices_bills', label: 'Sales & Purchases', icon: FileText, section: 'Financials' },
  banking: { id: 'banking', label: 'Banking & Reconciliation', icon: Landmark, section: 'Financials' },
  accounting: { id: 'accounting', label: 'Accounting & Reports', icon: BarChart3, section: 'Financials' },

  // Administration
  settings: { id: 'settings', label: 'Settings & Permissions', icon: Settings, section: 'Administration' }
};

export const PRACTICE_NAV = [
  { id: 'practice_overview', label: 'Practice Overview', icon: LayoutDashboard, section: 'Practice Command' },
  { id: 'practice_clients', label: 'Client Directory', icon: Building, section: 'Practice Command' },
  { id: 'practice_queue', label: 'Review & Reconciliation Queue', icon: CheckSquare, section: 'Practice Command' },
  { id: 'practice_invitations', label: 'Invitations & Access', icon: UserPlus, section: 'Practice Governance' },
  { id: 'practice_staff', label: 'Practice Team & Assignments', icon: Users, section: 'Practice Governance' },
  { id: 'practice_settings', label: 'Practice Settings', icon: Settings, section: 'Practice Governance' }
];
