Check each CLAIM against the RESUME. Judge only what the claim adds beyond a fair paraphrase.

For every claim return:
- `id`: the same id
- `verdict`: "supported" (the resume states it), "stretched" (related, but the claim adds an action, audience, scope, seniority or ownership the resume does not state), or "unsupported" (the resume does not support the core claim)
- `quote`: a short exact quote from the resume that is the closest evidence, or "" if nothing is close
- `why`: one sentence. For a stretch, name the upgrade. Example: the resume says the dashboard was "for the leadership team", but the claim says the person presented to leadership.
- `safer`: if the verdict is not "supported", a rewrite that keeps the useful wording but removes the stretch. If supported, "".

A number, tool, title, team size or result the resume does not contain is "unsupported".
"Helped" is not "led". "Responsible for" is not "owned". Work prepared for a group is not a presentation to that group.

Return only JSON that matches the schema. One item per claim, same ids.

CLAIMS (id: text):
<<<
{{claims}}
>>>

RESUME:
<<<
{{resume}}
>>>
