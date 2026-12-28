import {
  ArrowLeftRight, CalendarRange, FileText, FolderKanban, Landmark, LayoutDashboard, ListChecks, Moon, PieChart, Receipt, Repeat, Repeat2, Sparkles, Target, Users, Wallet,
} from 'lucide-react'

export const ICONS = {
  dashboard: LayoutDashboard, tasks: ListChecks, plan: Moon, growth: Sparkles, habits: Repeat, goals: Target,
  ledger: ArrowLeftRight, accounts: Wallet, loans: Landmark, budget: PieChart, recurring: Repeat2, forecast: CalendarRange, reports: FileText,
  projects: FolderKanban, invoices: Receipt, clients: Users,
}
export const MODULE_ICONS = { main: LayoutDashboard, accounting: Wallet, project: FolderKanban }
