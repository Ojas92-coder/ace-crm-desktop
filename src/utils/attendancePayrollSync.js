// Shared live sync between HR & Attendance and Founder Portal Payroll

const STORAGE_KEY = 'ace_hr_payroll_sync_v1'

export function saveAttendancePaidDays(paidDaysByName) {
  try {
    const payload = {
      updatedAt: new Date().toISOString(),
      paidDaysByName,
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
    window.dispatchEvent(new CustomEvent('ace-hr-payroll-updated', { detail: payload }))
  } catch {
    // ignore storage quota errors
  }
}

export function loadAttendancePaidDays() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed?.paidDaysByName ? parsed : null
  } catch {
    return null
  }
}
