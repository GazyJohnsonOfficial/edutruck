# Permission matrix (defaults seeded by migration 0002)

Source: `EDUTRACK permission model and portal.docx`. The matrix below is what
`app.seed_school_roles()` grants per school. Schools can clone and adjust roles;
code checks permission keys, never role names.

Legend: F = full manage · V = view · O = own/assigned scope · R = request ·
A = approve · D = designated staff only · – = none

| Area | Director | Administrator | Teacher | Headteacher | Accountant | HR | Store | Parent |
|---|---|---|---|---|---|---|---|---|
| School settings and roles | V | F | – | – | – | – | – | – |
| User accounts | V | F | – | – | – | – | – | – |
| Student records | V | F | O | V | V | – | – | O (verified) |
| Guardian link + verify | – | F | – | – | – | – | – | – |
| Admissions | A | F | – | V | – | – | – | – |
| Attendance | V | V | O | V | – | – | – | O |
| Assessment/grading setup | V | – | O | A | – | – | – | – |
| Marks entry | – | – | O | – | – | – | – | – |
| Marks review/approve | V | – | – | A | – | – | – | – |
| Mark corrections | V | – | R | A | – | – | – | – |
| Report cards/rankings | V | – | O | A | – | – | – | O |
| Fee structures/bills | A | – | – | – | F | – | – | O |
| Payments/receipts | V | – | – | – | F | – | – | O |
| Discounts/adjustments | A | – | – | – | R | – | – | – |
| Refunds/reversals | A | – | – | – | R | – | – | – |
| Daily reconciliation | A | – | – | – | F | – | – | – |
| Expenses/purchases | A | R | R | R | F | R | R | – |
| Budgets | A | – | – | – | F | – | – | – |
| Payroll | A | – | – | – | – | F | – | – |
| Staff records | V | – | – | – | – | F | – | – |
| Leave/self-service | O | O | O | O | O | F | O | – |
| Welfare/health/safeguarding | D | D | D | D | – | – | – | – |
| Gate release | D | D | – | D | – | – | – | – |
| Store operations | V | – | – | – | V | – | F | O |
| Dashboards | V | O | O | V | O | O | O | – |
| Audit log | V | – | – | – | – | – | – | – |

Defaults worth stating:

- The Headteacher approves marks but cannot edit them; changes go through a
  correction request so the original value and reason are preserved.
- The Director sees everything and changes little — oversight, not data entry.
- Parents have no roles; a verified `student_guardians` row grants read access
  to that child's published results, bills and notices, plus the right to pay.
