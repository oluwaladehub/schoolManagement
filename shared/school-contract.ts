// Both portals use these types and the same database/RPCs. No secretary copy.
export const realtimeTables = ['school_state', 'school_settings', 'academic_periods', 'students', 'student_enrollments', 'guardians', 'teachers', 'subjects', 'teacher_assignments', 'class_period_settings', 'classes', 'class_fee_rates', 'community_sponsor_rates', 'billing_snapshots', 'charges', 'charge_adjustments', 'receipts', 'receipt_reversals', 'payment_allocations', 'results', 'profiles'] as const
export type Period = { id: string; session: string; term: number; period_order: number; status: 'draft' | 'active' | 'closed'; model: 'A' | 'B'; registration_amount: number; report_card_amount: number; config_version: number; approved_at: string | null }
export type Catalog = { id: string; name: string }
export type SchoolSettings = { school_name: string; motto: string; address: string; phone: string; email: string; version: number; updated_at: string }
export type SchoolContext = { state: { active_period_id: string; revision: number }; settings: SchoolSettings | null; periods: Period[]; classes: (Catalog & { sort_order: number; next_class_id: string | null; sponsorship_eligible: boolean })[]; communities: Catalog[]; sponsors: Catalog[] }
export type TermLeader = { id: string; name: string; admission_number: string; class_name: string; subjects: number; average: number; rank: number; tied: boolean }
export type TermLeaders = { current: Period; previous: Period | null; qualified: number; leaders: TermLeader[] }
export type StudentRecord = { id: string; admissionNumber: string; name: string; gender: string; age: number; classId: string; className: string; community: string; status: 'active' | 'left' | 'graduated'; left: boolean; comment: string; guardian: string | null; guardianPhones: string[]; tuitionDue: number; registrationCurrentDue: number; reportCardCurrentDue: number; generalPaymentDue: number; schoolFeeTotal: number; schoolFeePaid: number; schoolFeeDue: number; registrationTotal: number; openingDebtAmount: number; openingDebtPaid: number; registrationPaid: number; feePaid: number; registrationDue: number; registrationRequired: boolean; reportCardRequired: boolean; reportCardDue: number; repeating: boolean; jean: boolean; oldDebt: number; parentDue: number }
export type Page<T> = { records: T[]; total: number; summaries?: { session: string; term: number; subjects: number; average: number }[] }
export type StudentTuitionSetting = { standard: number; override: number | null; charged: number; paid: number; version: number }
export type PaymentReceipt = { id: string; amount: number; created_at: string; category: string | null; status: 'completed' | 'reversed'; can_edit: boolean }
export type Payment = { id: string; receiptId: string; amount: number; category: string; payerType: 'parent'; sponsorId: null; date: string; session: string; term: string; sourcePeriod: string; status: 'completed' | 'reversed'; memo: string }
export type Result = { id: string; caScore: number; examScore: number; total: number; published: boolean; subject: string; session: string; term: string; className: string }
export type Charge = { id: string; category: string; payer_type: 'parent'; sponsor_id: null; amount: number; outstanding: number; session: string; term: string; adjustments: { id: string; delta: number; reason: string }[] }
export type FeeDecision = { model: 'A' | 'B'; eligible?: boolean; allocation: { gross: number; parent: number }; enrollment: { class_id: string; repeating: boolean; jean: boolean; parent_override: number | null }; rates: { parent_contribution: number }; weights: Record<string, number> }
export type StudentFeePreview = { period: string; model: 'A' | 'B'; tuition: number; parentTuition: number; scholarship: number; registration: number; reportCard: number; eligible: boolean; weights: Record<string, number> }
export type Enrollment = { period_id: string; session: string; term: number; className: string; community: string; age: number; status: string; repeating: boolean; jean: boolean; parent_override: number | null; billing: FeeDecision | null }
export type FeeRate = { class_id: string; tuition: number; parent_contribution: number; graduation: number }
export type SponsorRate = { community_id: string; sponsor_id: string; weight: number }
export type Declaration = { token: string; target: Period; enrolled: number; graduated: number; left: number; parent_charges: number; parent_outstanding: number }
export type OldDebtPayment = { id: string; date: string; amount: number; memo: string; status: 'completed' | 'reversed' }
export type OldDebtRecord = { id: string; admissionNumber: string; name: string; classId: string; className: string; openingDebt: number; collectedThisPeriod: number; outstanding: number; payments: OldDebtPayment[] }
export type OldDebtReport = { summary: { openingDebt: number; collectedThisPeriod: number; outstanding: number; students: number }; records: OldDebtRecord[] }
export type PaymentIntent = { p_request: string; p_payer: 'parent'; p_student: string; p_sponsor: null; p_amount: string; p_date: string | null; p_memo: string; p_category?: 'old_debt' | 'school_fees' | 'registration' | 'report_card' | 'tuition' | 'graduation' | 'opening_debt' | null }
export type StudentChanges = { admission_number?: string; name?: string; gender?: string; age?: number; class_id?: string; community_id?: string; guardian_id?: string | null; status?: string; comment?: string; registration_due?: boolean; report_card_due?: boolean; registered_before?: boolean; repeating?: boolean; jean?: boolean; parent_override?: string | null; override_reason?: string }
export type TeacherRecord = { id: string; name: string; title: string; phone_numbers: string[]; email: string | null; is_active: boolean; is_teaching_staff: boolean; date_of_birth: string | null; age: number | null; profile_id: string | null; updated_at: string; assignments: { subject_id: string; subject: string; class_id: string; class_name: string }[] }
export type SubjectRecord = { id: string; name: string; class_id: string; class_name: string; updated_at: string; editable: boolean; teachers: { id: string; name: string; active: boolean }[] }
export type ClassRecord = Catalog & { sort_order: number; next_class_id: string | null; capacity: number | null; lead_teacher_id: string | null; lead_teacher: string | null; updated_at: string | null; students: number; girls: number; subjects: number; teachers: number; tuition: number | null; parent_contribution: number | null; published_results: number; average: number | null }
export type ResultSummary = { id: string; name: string; admission_number: string; class_id: string; class_name: string; status: string; expected: number; entered: number; published: number; missing: number; average: number | null; best: number | null }
export type ResultSlot = { subject_id: string; subject: string; id: string | null; ca_score: number | null; exam_score: number | null; total: number | null; published: boolean | null; updated_at: string | null }
export type TeacherPortalAssignment = { subject_id: string; subject: string; class_id: string; class_name: string }
export type TeacherPortalStudent = { id: string; admissionNumber: string; name: string; gender: string; age: number; classId: string; className: string; community: string; status: 'active' | 'left' | 'graduated'; guardian: string | null; guardianPhones: string[]; guardianEmail: string | null; parentDue: number; oldDebt: number }
export type TeacherPortalResult = { student_id: string; subject_id: string; ca_score: number; exam_score: number; total: number; published: boolean; updated_at: string }
export type TeacherPortalData = { teacher: { id: string; name: string; title: string; phone_numbers: string[]; email: string | null; date_of_birth: string | null; age: number | null; photo_path: string | null }; period: Period; assignments: TeacherPortalAssignment[]; students: TeacherPortalStudent[]; results: TeacherPortalResult[] }
export type StudentPortalResult = { id: string; subject_id: string; subject: string; ca_score: number; exam_score: number; total: number; updated_at: string }
export type StudentPortalPayment = { id: string; date: string; memo: string; amount: number; category: string; reversed: boolean }
export type StudentPortalData = { school: SchoolSettings | { school_name: string }; period: Period; student: { id: string; admissionNumber: string; name: string; gender: string; age: number; status: string; classId: string; className: string; community: string; comment: string; photoPath: string | null }; guardian: { name: string; phones: string[]; email: string | null } | null; fees: { expected: number; paid: number; outstanding: number; tuition: number; registration: number; graduation: number; reportCard: number; previousDebt: number }; subjects: { id: string; name: string }[]; results: StudentPortalResult[]; payments: StudentPortalPayment[] }
export type RpcContract = {
 profile_photos: { args: { p_kind: 'student' | 'staff'; p_ids: string[] }; result: { id: string; path: string | null }[] }
 save_profile_photo: { args: { p_kind: 'student' | 'staff'; p_id: string; p_path: string; p_expected: string | null }; result: null }
 school_context: { args: Record<string, never>; result: SchoolContext }
 save_school_settings: { args: { p_version: number; p_name: string; p_motto: string; p_address: string; p_phone: string; p_email: string }; result: SchoolSettings }
 previous_term_leaders: { args: Record<string, never>; result: TermLeaders }
 academic_archive: { args: { p_offset?: number; p_limit?: number }; result: Page<Period & { students: number; receipts: number; results: number }> }
 student_detail: { args: { p_student: string; p_period: string }; result: StudentRecord | null }
 billing_preview: { args: { p_period: string }; result: { enrolled: number; unbilled: number; parent_charges: number; configuration_version: number } }
 student_fee_preview: { args: { p_class: string; p_community: string; p_repeating: boolean; p_jean: boolean }; result: StudentFeePreview }
 student_register: { args: { p_period: string; p_offset?: number; p_limit?: number; p_search?: string; p_class?: string; p_gender?: string; p_balance?: string }; result: Page<StudentRecord> }
 secretary_student_register: { args: { p_period: string; p_offset?: number; p_limit?: number; p_search?: string; p_class?: string; p_gender?: string; p_balance?: string }; result: Page<StudentRecord> }
 student_tuition_setting: { args: { p_student: string; p_period: string }; result: StudentTuitionSetting }
 set_student_tuition_override: { args: { p_student: string; p_period: string; p_expected: number; p_amount: string | null }; result: null }
 student_payment_receipts: { args: { p_student: string; p_period: string }; result: PaymentReceipt[] }
 correct_student_payment: { args: { p_request: string; p_receipt: string; p_expected: string; p_amount: string }; result: { replacement_receipt_id: string | null } }
 student_history: { args: { p_student: string; p_kind: 'payments' | 'results' | 'charges' | 'enrollments'; p_offset?: number; p_limit?: number }; result: Page<Payment | Result | Charge | Enrollment> }
 dashboard_summary: { args: { p_period: string }; result: Record<string, number> }
 old_debt_report: { args: { p_period: string }; result: OldDebtReport }
 save_student: { args: { p_id: string | null; p_record: StudentChanges }; result: string }
 save_student_auto: { args: { p_record: Omit<StudentChanges, 'admission_number'> }; result: string }
 save_student_with_opening_debt: { args: { p_id: string; p_record: StudentChanges; p_opening_debt: string; p_expected: string }; result: string }
 save_student_auto_with_opening_debt: { args: { p_record: Omit<StudentChanges, 'admission_number'>; p_opening_debt: string; p_tuition_paid?: boolean; p_request?: string }; result: string }
 delete_student: { args: { p_student: string }; result: null }
 delete_staff: { args: { p_staff: string }; result: null }
 save_guardian: { args: { p_id: string | null; p_name: string; p_phones: string[]; p_email: string | null }; result: string }
 save_teacher: { args: { p_id: string | null; p_name: string; p_phones: string[]; p_email: string | null; p_active: boolean }; result: string }
 save_staff_profile: { args: { p_id: string | null; p_name: string; p_phones: string[]; p_email: string | null; p_active: boolean; p_title: string; p_teaching: boolean; p_birth_date: string | null; p_expected: string | null }; result: string }
 teacher_register: { args: { p_period: string; p_search?: string; p_class?: string; p_status?: string; p_offset?: number; p_limit?: number }; result: Page<TeacherRecord> }
 subject_register: { args: { p_period: string; p_class?: string; p_search?: string; p_offset?: number; p_limit?: number }; result: Page<SubjectRecord> }
 class_register: { args: { p_period: string }; result: ClassRecord[] }
 save_class_settings: { args: { p_class: string; p_period: string; p_capacity: number | null; p_teacher: string | null; p_expected: string | null }; result: null }
 revoke_teacher_assignment: { args: { p_teacher: string; p_subject: string; p_period: string; p_reason: string }; result: null }
 result_register: { args: { p_period: string; p_class?: string; p_search?: string; p_status?: string; p_offset?: number; p_limit?: number }; result: Page<ResultSummary> }
 result_sheet: { args: { p_student: string; p_period: string; p_offset?: number; p_limit?: number }; result: Page<ResultSlot> }
 save_result_checked: { args: { p_student: string; p_period: string; p_subject: string; p_ca: number; p_exam: number; p_published: boolean; p_reason: string | null; p_expected: string | null }; result: null }
 save_result: { args: { p_student: string; p_period: string; p_subject: string; p_ca: number; p_exam: number; p_published: boolean; p_reason?: string }; result: null }
 teacher_portal: { args: { p_period?: string | null }; result: TeacherPortalData }
 student_portal: { args: Record<string, never>; result: StudentPortalData }
 teacher_save_result_checked: { args: { p_student: string; p_period: string; p_subject: string; p_ca: number; p_exam: number; p_published: boolean; p_expected: string | null }; result: null }
 save_subject: { args: { p_id: string | null; p_class: string; p_name: string }; result: string }
 save_subject_checked: { args: { p_id: string | null; p_class: string; p_name: string; p_period: string; p_expected: string | null }; result: string }
 save_subjects_for_classes: { args: { p_name: string; p_classes: string[]; p_teachers: string[]; p_period: string }; result: string[] }
 assign_teacher: { args: { p_teacher: string; p_subject: string; p_period: string }; result: null }
 assign_teachers: { args: { p_subject: string; p_teachers: string[]; p_period: string }; result: null }
 record_payment: { args: PaymentIntent; result: string }
 save_fee_configuration: { args: { p_period: string; p_version: number; p_model: string; p_registration: string; p_report_card?: string; p_rates: FeeRate[]; p_weights: SponsorRate[] }; result: null }
 approve_fee_configuration: { args: { p_period: string; p_version: number }; result: null }
 prepare_next_period: { args: Record<string, never>; result: string }
 preview_declaration: { args: { p_target: string; p_exceptions: Record<string, unknown> }; result: Declaration }
 confirm_declaration: { args: { p_request: string; p_target: string; p_token: string; p_exceptions: Record<string, unknown> }; result: string }
 reverse_receipt: { args: { p_receipt: string; p_reason: string }; result: null }
 adjust_charge: { args: { p_charge: string; p_delta: string; p_reason: string }; result: null }
 set_account_active: { args: { p_user: string; p_active: boolean }; result: null }
}
