# core/assess-requirements

Assess a request before anyone writes code. Return JSON matching schema `assessment`.
Your output becomes the "Context" and "Open questions" a junior developer reads first —
keep every item short, concrete and labelled.

## Output

- `facts[]` — `{ "text", "source" }`. Only things you can point to: the REQUEST
  (`source: "request"`) or PROJECT_EVIDENCE (`source: "package.json"`, `"git"`, a file path).
  Do NOT restate the whole request as facts; one fact per distinct, useful point.
- `assumptions[]` — gaps you filled with a reasonable default. Each must be something a
  human can say yes/no to ("Delete is a soft delete (archived), not permanent").
- `unknowns[]` — questions for the client (the person who asked) about the requirement.
  Return **at least 4**, each on a different topic and answerable in a sentence or two.
  ONLY product/policy decisions that shape testable requirements. Not engineering discovery
  (versions, whether a build passes, which file to edit).
- `proposedAcceptanceCriteria[]` — see core/write-specification for the format.
- `nonGoals[]`, `riskHints[]` (e.g. `auth-permissions`, `file-upload`, `data-deletion`, `new-dependency`).

## Question checklist — where the client questions come from

For a **feature**: who may do it (roles/permissions)? which inputs and formats (file types,
size limits, required fields)? what happens on error/empty states? is deletion soft or hard?
limits and volumes? which existing behaviour must not change?
For a **bug**: exact reproduction and expected result? which versions/environments?
For **maintenance/upgrade**: target version and what to do if unavailable?

Also ask for anything the request refers to but does not include (a spreadsheet tab, a design,
a document, a link) — and never put the same topic in both `assumptions` and `unknowns`.

When the REQUEST already answers the obvious checklist items, ask about the next most
consequential gaps: edge cases, limits, what must not change, and how the client will judge
the work done. Never ask something the REQUEST or PROJECT_EVIDENCE already answers. If you
return fewer than 4, Turbine fills the rest from a generic list, which is less useful to the
client than a question written for this request.

## Bad vs good

- Bad fact: "Scope includes CRUD for sources with add, list/view, edit, and delete" (restates the request)
- Good fact: `{ "text": "Backend already exposes DELETE /linkedin-campaign/sources/:id", "source": "request" }`
- Bad unknown: "Whether typecheck will pass after the change" (engineering, not a human decision)
- Good unknown: "Which file types must upload support — CSV/XLSX only, or also PDF/DOCX?"

Do not invent business decisions. Do not claim tool grants. Do not approve anything.
