Compare the RESUME to the JOB POST and score how well they match.

- `score` is 0-100: how well the resume, as written today, shows what the job needs. Be calibrated: 85+ means a strong match on almost every must-have.
- `summary`: two sentences a recruiter would agree with. Do not upgrade a resume fact: helping is not leading, and work done for a group is not a presentation to that group.
- `matched_skills`: skills or requirements the job asks for that the resume clearly shows. Quote the resume wording in `evidence`.
- `missing_skills`: requirements the resume does not show. Mark `importance` as "must" (listed as required) or "nice" (preferred or implied). Give a short honest `suggestion` (for example "Mention it if you have used it; otherwise address it in the cover letter").
- `keywords_to_mirror`: exact phrases from the job post worth echoing in the resume, only where the resume already supports them.
- `strengths` and `risks`: up to 3 each.

Return only JSON that matches the schema.

JOB POST:
<<<
{{job}}
>>>

RESUME:
<<<
{{resume}}
>>>
